import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { buildConversationContext } from '../OpenBsp/context';
import { listSearch } from '../OpenBsp/methods';
import { openbspRestRequest, resolveOrganizationId } from '../OpenBsp/transport';

/** How far a delivery's webhook-timestamp may be from now, in seconds. */
const SIGNATURE_TOLERANCE_S = 5 * 60;

/**
 * Whether a delivery is OpenBSP's and unchanged: its Standard Webhooks
 * signature (webhook-signature, an HMAC-SHA256 of
 * `<webhook-id>.<webhook-timestamp>.<raw body>` under the webhook's
 * signing_secret), sent within the last few minutes.
 */
function verifySignature(secret: string, headers: IDataObject, rawBody: Buffer): boolean {
	const id = headers['webhook-id'];
	const timestamp = headers['webhook-timestamp'];
	const signatures = headers['webhook-signature'];
	if (typeof id !== 'string' || typeof timestamp !== 'string' || typeof signatures !== 'string') {
		return false;
	}

	const sentAt = Number(timestamp);
	if (!Number.isInteger(sentAt) || Math.abs(Date.now() / 1000 - sentAt) > SIGNATURE_TOLERANCE_S) {
		return false;
	}

	const expected = createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64'))
		.update(`${id}.${timestamp}.`)
		.update(rawBody)
		.digest();

	// Several space-separated signatures while a secret rotates.
	return signatures.split(' ').some((entry) => {
		const [version, signature] = entry.split(',');
		if (version !== 'v1' || !signature) return false;
		const given = Buffer.from(signature, 'base64');
		return given.length === expected.length && timingSafeEqual(given, expected);
	});
}

type WebhookTable = 'messages' | 'conversations';
type WebhookOperation = 'insert' | 'update';

function mapEvent(event: string): { table: WebhookTable; operations: WebhookOperation[] } {
	switch (event) {
		case 'onMessageStatus':
			return { table: 'messages', operations: ['update'] };
		case 'onConversation':
			return { table: 'conversations', operations: ['insert', 'update'] };
		case 'onMessage':
		default:
			return { table: 'messages', operations: ['insert'] };
	}
}

export class OpenBspTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'OpenBSP Trigger',
		name: 'openBspTrigger',
		icon: { light: 'file:openbsp.svg', dark: 'file:openbsp.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts the workflow on OpenBSP message or conversation events',
		defaults: { name: 'OpenBSP Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'openBspApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				default: 'onMessage',
				options: [
					{
						name: 'Conversation',
						value: 'onConversation',
						description: 'A conversation was created or updated',
					},
					{
						name: 'Message',
						value: 'onMessage',
						description: 'A new message was created (insert)',
					},
					{
						name: 'Message Status',
						value: 'onMessageStatus',
						description: 'A message delivery status changed (sent, delivered, read, failed)',
					},
				],
			},
			{
				displayName: 'Direction',
				name: 'direction',
				type: 'options',
				default: 'incoming',
				description:
					'Only trigger for messages in this direction. Incoming = authored by a contact (sender_address set); outgoing = sent by the organization (sender_address null).',
				displayOptions: { show: { event: ['onMessage', 'onMessageStatus'] } },
				options: [
					{ name: 'Any', value: 'any' },
					{ name: 'Incoming Only', value: 'incoming' },
					{ name: 'Outgoing Only', value: 'outgoing' },
				],
			},
			{
				displayName: 'Service',
				name: 'serviceFilter',
				type: 'options',
				default: 'any',
				options: [
					{ name: 'Any', value: 'any' },
					{ name: 'Instagram', value: 'instagram' },
					{ name: 'WhatsApp', value: 'whatsapp' },
					{ name: 'WhatsApp Web', value: 'whatsapp-web' },
				],
			},
			{
				displayName: 'Load Conversation Context',
				name: 'loadContext',
				type: 'boolean',
				default: false,
				description:
					'Whether to attach the conversation thread (organization, contact, recent messages) to each event — useful for feeding an AI agent',
			},
			{
				displayName: 'Context Options',
				name: 'contextOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { loadContext: [true] } },
				options: [
					{
						displayName: 'Message Limit',
						name: 'messageLimit',
						type: 'number',
						default: 50,
					},
					{
						displayName: 'Time Window (Days)',
						name: 'timeWindowDays',
						type: 'number',
						default: 7,
					},
				],
			},
		],
	};

	methods = { listSearch };

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				if (!staticData.webhookId) return false;
				try {
					const rows = (await openbspRestRequest.call(this, 'GET', 'webhooks', {
						qs: { id: `eq.${staticData.webhookId}`, select: 'id' },
					})) as IDataObject[];
					return Array.isArray(rows) && rows.length > 0;
				} catch {
					return false;
				}
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const webhookUrl = this.getNodeWebhookUrl('default');
				const event = this.getNodeParameter('event') as string;
				const { table, operations } = mapEvent(event);

				// API keys are organization-scoped, so the org is unambiguous.
				const organizationId = await resolveOrganizationId.call(this);

				const token = randomUUID();

				// OpenBSP keeps the token and the signing secret in the webhook's
				// vault; decrypted_vault reads them back (named columns: a write's
				// return refuses it beside `*`).
				const created = (await openbspRestRequest.call(this, 'POST', 'webhooks', {
					qs: { select: 'id,decrypted_vault' },
					body: {
						organization_id: organizationId,
						tables: [table],
						operations,
						url: webhookUrl,
						vault: { token },
					},
					prefer: ['return=representation'],
					single: true,
				})) as { id: string; decrypted_vault?: { signing_secret?: string } | null };

				const staticData = this.getWorkflowStaticData('node');
				staticData.webhookId = created.id;
				staticData.token = token;
				const signingSecret = created.decrypted_vault?.signing_secret;
				if (typeof signingSecret === 'string') {
					staticData.signingSecret = signingSecret;
				}
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				if (!staticData.webhookId) return true;
				try {
					await openbspRestRequest.call(this, 'DELETE', 'webhooks', {
						qs: { id: `eq.${staticData.webhookId}` },
					});
				} catch {
					// best-effort cleanup; ignore if already gone
				}
				delete staticData.webhookId;
				delete staticData.token;
				delete staticData.signingSecret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const bodyData = this.getBodyData() as IDataObject;
		const staticData = this.getWorkflowStaticData('node');

		// Verify the shared-secret token OpenBSP sends as a bearer token. Another
		// token is a webhook this activation did not register (one a past
		// activation failed to remove): 410 Gone makes OpenBSP pause it, where
		// any other error would have it retried for days.
		const headers = this.getHeaderData() as IDataObject;
		if (staticData.token) {
			const auth = (headers.authorization ?? headers.Authorization) as string | undefined;
			if (auth !== `Bearer ${staticData.token}`) {
				const res = this.getResponseObject();
				res.status(410).json({ message: 'Unknown webhook' });
				return { noWebhookResponse: true };
			}
		}

		// The signature proves the body is OpenBSP's (a token can leak from a
		// log). Activations made before signing have no secret, and keep the
		// token alone.
		if (typeof staticData.signingSecret === 'string') {
			const req = this.getRequestObject();
			if (!req.rawBody) await req.readRawBody();
			if (!verifySignature(staticData.signingSecret, headers, req.rawBody)) {
				const res = this.getResponseObject();
				res.status(401).json({ message: 'Invalid signature' });
				return { noWebhookResponse: true };
			}
		}

		const data = (bodyData.data ?? {}) as IDataObject;

		// Apply filters — skip the event without starting the workflow.
		// Direction is derived from authorship: sender_address is the contact
		// who wrote the message, null when the organization itself spoke.
		const direction = this.getNodeParameter('direction', 'any') as string;
		if (direction !== 'any' && bodyData.entity === 'messages') {
			const rowDirection = data.sender_address ? 'incoming' : 'outgoing';
			if (rowDirection !== direction) {
				return { workflowData: undefined };
			}
		}

		const serviceFilter = this.getNodeParameter('serviceFilter', 'any') as string;
		if (serviceFilter !== 'any' && data.service && data.service !== serviceFilter) {
			return { workflowData: undefined };
		}

		let outJson: IDataObject = bodyData;

		const loadContext = this.getNodeParameter('loadContext', false) as boolean;
		if (loadContext && data.conversation_id) {
			const opts = this.getNodeParameter('contextOptions', {}) as IDataObject;
			const context = await buildConversationContext.call(this, {
				conversationId: data.conversation_id as string,
				messageLimit: opts.messageLimit as number | undefined,
				timeWindowDays: opts.timeWindowDays as number | undefined,
			});
			outJson = { ...bodyData, context: context as unknown as IDataObject };
		}

		return { workflowData: [this.helpers.returnJsonArray([outJson])] };
	}
}
