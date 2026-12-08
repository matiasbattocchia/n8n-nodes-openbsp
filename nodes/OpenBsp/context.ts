import type { IDataObject } from 'n8n-workflow';
import { type ContactAddress, holdsAddress, phoneFromTerm } from './contacts';
import { type OpenBspContext, openbspRestRequest } from './transport';

/**
 * Assemble a conversation "context" the way the OpenBSP agent-client edge
 * function does: the organization, the conversation, the contact, and the last
 * N messages within a time window, in chronological order. Webhooks deliver a
 * single row, so this enriches it by querying the rest of the thread.
 *
 * Defaults mirror agent-client (50 messages / 7 days).
 */

export const DEFAULT_MESSAGE_LIMIT = 50;
export const DEFAULT_TIME_WINDOW_DAYS = 7;

export interface ContextOptions {
	conversationId?: string;
	organizationAddress?: string;
	conversationAddress?: string;
	service?: string;
	messageLimit?: number;
	timeWindowDays?: number;
}

export interface ConversationContext {
	organization: IDataObject | null;
	conversation: IDataObject;
	contact: IDataObject | null;
	contact_address: IDataObject | null;
	messages: IDataObject[];
}

const CONVERSATION_SELECT = '*,organizations(*)';

export async function buildConversationContext(
	this: OpenBspContext,
	opts: ContextOptions,
): Promise<ConversationContext> {
	let conversation: IDataObject | undefined;

	if (opts.conversationId) {
		conversation = (await openbspRestRequest.call(this, 'GET', 'conversations', {
			qs: { id: `eq.${opts.conversationId}`, select: CONVERSATION_SELECT },
			single: true,
		})) as IDataObject;
	} else {
		if (!opts.organizationAddress || !opts.conversationAddress) {
			throw new Error(
				'Provide either a Conversation ID, or both an Account and a Contact address, to build context.',
			);
		}
		const rows = (await openbspRestRequest.call(this, 'GET', 'conversations', {
			qs: {
				organization_address: `eq.${opts.organizationAddress}`,
				address: `eq.${opts.conversationAddress}`,
				service: `eq.${opts.service ?? 'whatsapp'}`,
				select: CONVERSATION_SELECT,
				limit: 1,
			},
		})) as IDataObject[];
		conversation = rows[0];
	}

	if (!conversation) {
		throw new Error('Conversation not found.');
	}

	const conversationId = conversation.id as string;
	const limit = opts.messageLimit ?? DEFAULT_MESSAGE_LIMIT;
	const windowDays = opts.timeWindowDays ?? DEFAULT_TIME_WINDOW_DAYS;
	const sinceIso = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();
	const nowIso = new Date().toISOString();

	const messages = (await openbspRestRequest.call(this, 'GET', 'messages', {
		qs: {
			conversation_id: `eq.${conversationId}`,
			// gte window start AND lte now (exclude future scheduled messages)
			and: `(timestamp.gte.${sinceIso},timestamp.lte.${nowIso})`,
			order: 'timestamp.desc',
			limit,
		},
	})) as IDataObject[];

	// Queried descending to apply the limit; return chronological.
	messages.reverse();

	const { organizations, ...rest } = conversation as IDataObject & {
		organizations?: IDataObject;
	};

	// The contact address and the contact ride their own queries: the
	// conversation's address is a soft reference (no FK), and a contact finds
	// its addresses by what they say.
	let contactAddress: IDataObject | null = null;
	let contact: IDataObject | null = null;
	if (conversation.address) {
		const rows = (await openbspRestRequest.call(this, 'GET', 'contacts_addresses', {
			qs: {
				organization_id: `eq.${conversation.organization_id}`,
				organization_address: `eq.${conversation.organization_address}`,
				service: `eq.${conversation.service}`,
				address: `eq.${conversation.address}`,
				select: '*',
				limit: 1,
			},
		})) as IDataObject[];
		contactAddress = rows[0] ?? null;
		contact = await findContact.call(this, conversation, contactAddress?.extra as IDataObject);
	}

	return {
		organization: (organizations as IDataObject | undefined) ?? null,
		conversation: rest,
		contact,
		contact_address: contactAddress,
		messages,
	};
}

/**
 * The organization's contact holding the conversation's address: the
 * service's ID, the number on WhatsApp (the address, or the phone number the
 * address book files beside a user ID), or the handle the address book files.
 * An address can be in two contacts; the first by name is taken.
 */
async function findContact(
	this: OpenBspContext,
	conversation: IDataObject,
	extra: IDataObject | null | undefined,
): Promise<IDataObject | null> {
	const service = conversation.service as string;
	const address = conversation.address as string;
	const held: ContactAddress[] = [{ service, address }];

	// A number as contacts keep it: an Argentine mobile filed without its 9
	// gets it.
	if (service === 'whatsapp' || service === 'whatsapp-web') {
		for (const number of new Set([address, extra?.phone_number as string | undefined])) {
			const phone = number && /^\d+$/.test(number) ? phoneFromTerm(number) : undefined;
			if (phone) held.push({ phone });
		}
	}

	const username = extra?.username as string | undefined;
	if (username) held.push({ service, username: username.replace(/^@/, '').toLowerCase() });

	const rows = (await openbspRestRequest.call(this, 'GET', 'contacts', {
		qs: {
			organization_id: `eq.${conversation.organization_id}`,
			or: `(${held.map(holdsAddress).join(',')})`,
			select: '*',
			order: 'name.asc',
			limit: 1,
		},
	})) as IDataObject[];
	return rows[0] ?? null;
}
