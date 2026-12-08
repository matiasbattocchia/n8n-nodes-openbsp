import type { INodeProperties } from 'n8n-workflow';

const SEND_OPS = ['sendText', 'sendMedia', 'sendTemplate', 'sendLocation', 'sendContacts'];

/** The sender account (organization_address / phone number ID). */
function accountField(operations: string[], required = true): INodeProperties {
	return {
		displayName: 'Account',
		name: 'account',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required,
		description: 'The WhatsApp/Instagram sender to use (your phone number ID)',
		displayOptions: {
			show: { resource: ['message', 'template'], operation: operations },
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'getAccounts', searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				hint: 'Meta phone number ID',
				placeholder: 'e.g. 123456789012345',
			},
		],
	};
}

function serviceField(operations: string[]): INodeProperties {
	return {
		displayName: 'Service',
		name: 'service',
		type: 'options',
		default: 'whatsapp',
		options: [
			{ name: 'WhatsApp', value: 'whatsapp' },
			{ name: 'WhatsApp Web', value: 'whatsapp-web' },
			{ name: 'Instagram', value: 'instagram' },
		],
		displayOptions: { show: { resource: ['message'], operation: operations } },
	};
}

function toField(operations: string[]): INodeProperties {
	return {
		displayName: 'To',
		name: 'to',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. 5491155551234',
		description:
			'Recipient address: bare digits for WhatsApp (no +, no spaces), or the scoped user ID for Instagram',
		displayOptions: { show: { resource: ['message'], operation: operations } },
	};
}

/** A contact's addresses: phone numbers, handles or service IDs. */
function addressesField(): INodeProperties {
	return {
		displayName: 'Addresses',
		name: 'addresses',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Address',
		default: {},
		description: 'Phone numbers, handles or service IDs that reach the contact (up to 50)',
		options: [
			{
				displayName: 'Address',
				name: 'address',
				values: [
					{
						displayName: 'Kind',
						name: 'kind',
						type: 'options',
						default: 'phone',
						options: [
							{
								name: 'Handle',
								value: 'username',
								description: "The contact's username on the service, with or without the @",
							},
							{
								name: 'Phone',
								value: 'phone',
								description:
									'A phone number, country code first. It reaches WhatsApp and WhatsApp Web.',
							},
							{
								name: 'Service ID',
								value: 'address',
								description: "The service's own ID for the contact",
							},
						],
					},
					{
						displayName: 'Service',
						name: 'service',
						type: 'options',
						default: 'instagram',
						options: [
							{ name: 'Instagram', value: 'instagram' },
							{ name: 'Slack', value: 'slack' },
							{ name: 'TikTok', value: 'tiktok' },
							{ name: 'WhatsApp', value: 'whatsapp' },
							{ name: 'WhatsApp Web', value: 'whatsapp-web' },
						],
						displayOptions: { show: { kind: ['username', 'address'] } },
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						required: true,
						placeholder: 'e.g. +54 11 3352-5396 or baile.y.vino',
						description:
							'The phone number (any punctuation is dropped), the handle, or the ID, as the Kind says',
					},
				],
			},
		],
	};
}

function notesField(): INodeProperties {
	return {
		displayName: 'Notes',
		name: 'notes',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		description: 'Up to 4,000 characters',
	};
}

export const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Account', value: 'account' },
			{ name: 'Contact', value: 'contact' },
			{ name: 'Conversation', value: 'conversation' },
			{ name: 'Message', value: 'message' },
			{ name: 'Template', value: 'template' },
		],
		default: 'message',
	},

	// ---------------------------------------------------------------- Message
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['message'] } },
		options: [
			{
				name: 'Get Context',
				value: 'getContext',
				action: 'Get a conversation with context',
				description: 'Fetch a conversation thread (org, contact, recent messages) for an AI agent',
			},
			{
				name: 'Get Status',
				value: 'getStatus',
				action: 'Get the delivery status of a message',
				description: 'Fetch the current delivery status of a sent message',
			},
			{
				name: 'Send Contacts',
				value: 'sendContacts',
				action: 'Send contact cards',
				description: 'Share one or more contact cards',
			},
			{
				name: 'Send Location',
				value: 'sendLocation',
				action: 'Send a location',
				description: 'Send a latitude/longitude location',
			},
			{
				name: 'Send Media',
				value: 'sendMedia',
				action: 'Send a media message',
				description: 'Send an image, document, audio, video or sticker by URL',
			},
			{
				name: 'Send Template',
				value: 'sendTemplate',
				action: 'Send a template message',
				description: 'Send an approved template (opens a conversation / works after 24h)',
			},
			{
				name: 'Send Text',
				value: 'sendText',
				action: 'Send a text message',
				description: 'Send a plain text message (within the 24h service window)',
			},
		],
		default: 'sendText',
	},

	accountField([...SEND_OPS, 'getContext']),
	serviceField([...SEND_OPS, 'getContext']),
	toField([...SEND_OPS]),

	// Send Text
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 3 },
		default: '',
		required: true,
		displayOptions: {
			show: { resource: ['message'], operation: ['sendText'] },
		},
	},

	// Send Media
	{
		displayName: 'Media Type',
		name: 'mediaKind',
		type: 'options',
		default: 'image',
		options: [
			{ name: 'Audio', value: 'audio' },
			{ name: 'Document', value: 'document' },
			{ name: 'Image', value: 'image' },
			{ name: 'Sticker', value: 'sticker' },
			{ name: 'Video', value: 'video' },
		],
		displayOptions: {
			show: { resource: ['message'], operation: ['sendMedia'] },
		},
	},
	{
		displayName: 'File URL',
		name: 'fileUrl',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'https://example.com/file.pdf',
		description: 'Publicly reachable URL. Meta downloads the file from here.',
		displayOptions: {
			show: { resource: ['message'], operation: ['sendMedia'] },
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'mediaOptions',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { resource: ['message'], operation: ['sendMedia'] },
		},
		options: [
			{ displayName: 'Caption', name: 'caption', type: 'string', default: '' },
			{
				displayName: 'File Name',
				name: 'fileName',
				type: 'string',
				default: '',
			},
			{
				displayName: 'MIME Type',
				name: 'mimeType',
				type: 'string',
				default: '',
				placeholder: 'application/pdf',
			},
			{
				displayName: 'File Size (Bytes)',
				name: 'fileSize',
				type: 'number',
				default: 0,
			},
		],
	},

	// Send Template
	{
		displayName: 'Template Name or ID',
		name: 'templateName',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description: 'Choose an approved template. Depends on the selected Account.',
		displayOptions: {
			show: { resource: ['message'], operation: ['sendTemplate'] },
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'getTemplates', searchable: true },
			},
			{
				displayName: 'By Name',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. hello_world',
			},
		],
	},
	{
		displayName: 'Language Code',
		name: 'languageCode',
		type: 'string',
		default: 'en_US',
		required: true,
		placeholder: 'en_US',
		displayOptions: {
			show: { resource: ['message'], operation: ['sendTemplate'] },
		},
	},
	{
		displayName: 'Body Parameters',
		name: 'bodyParameters',
		type: 'string',
		typeOptions: {
			multipleValues: true,
			multipleValueButtonText: 'Add Parameter',
		},
		default: [],
		description: 'Positional {{1}}, {{2}}… values for the template BODY',
		displayOptions: {
			show: { resource: ['message'], operation: ['sendTemplate'] },
			hide: { useRawComponents: [true] },
		},
	},
	{
		displayName: 'Use Raw Components JSON',
		name: 'useRawComponents',
		type: 'boolean',
		default: false,
		description:
			'Whether to provide the full template components array as JSON (for header/button/media parameters)',
		displayOptions: {
			show: { resource: ['message'], operation: ['sendTemplate'] },
		},
	},
	{
		displayName: 'Components',
		name: 'componentsJson',
		type: 'json',
		default: '[]',
		description: 'The full template "components" array, as sent to the WhatsApp Cloud API',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['sendTemplate'],
				useRawComponents: [true],
			},
		},
	},

	// Send Location
	{
		displayName: 'Latitude',
		name: 'latitude',
		type: 'number',
		default: 0,
		required: true,
		typeOptions: { numberPrecision: 7 },
		displayOptions: {
			show: { resource: ['message'], operation: ['sendLocation'] },
		},
	},
	{
		displayName: 'Longitude',
		name: 'longitude',
		type: 'number',
		default: 0,
		required: true,
		typeOptions: { numberPrecision: 7 },
		displayOptions: {
			show: { resource: ['message'], operation: ['sendLocation'] },
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'locationOptions',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { resource: ['message'], operation: ['sendLocation'] },
		},
		options: [
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'Address', name: 'address', type: 'string', default: '' },
		],
	},

	// Send Contacts
	{
		displayName: 'Contacts',
		name: 'contactsJson',
		type: 'json',
		default: '[]',
		required: true,
		description: 'Array of contact-card objects in WhatsApp Cloud API format',
		displayOptions: {
			show: { resource: ['message'], operation: ['sendContacts'] },
		},
	},

	// Get Status
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		default: '',
		required: true,
		description: 'The OpenBSP message ID (UUID) returned when the message was sent',
		displayOptions: {
			show: { resource: ['message'], operation: ['getStatus'] },
		},
	},

	// Get Context
	{
		displayName: 'Conversation ID',
		name: 'conversationId',
		type: 'string',
		default: '',
		description: 'Conversation UUID. Leave empty to resolve from the Account + To address above.',
		displayOptions: {
			show: { resource: ['message'], operation: ['getContext'] },
		},
	},
	{
		displayName: 'To',
		name: 'to',
		type: 'string',
		default: '',
		description:
			'Contact address — used to resolve the conversation when no Conversation ID is set',
		displayOptions: {
			show: { resource: ['message'], operation: ['getContext'] },
		},
	},
	{
		displayName: 'Options',
		name: 'contextOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: { resource: ['message'], operation: ['getContext'] },
		},
		options: [
			{
				displayName: 'Message Limit',
				name: 'messageLimit',
				type: 'number',
				default: 50,
				description: 'Max number of recent messages to include',
			},
			{
				displayName: 'Time Window (Days)',
				name: 'timeWindowDays',
				type: 'number',
				default: 7,
				description: 'Only include messages newer than this many days',
			},
		],
	},

	// ----------------------------------------------------------- Conversation
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['conversation'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many conversations',
				description: 'List recent conversations',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a conversation',
				description: 'Get a single conversation by ID',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Conversation ID',
		name: 'conversationId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: {
			show: { resource: ['conversation'], operation: ['get'] },
		},
	},

	// ----------------------------------------------------------------- Contact
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['contact'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create a contact',
				description: 'Create a contact with a name, and optionally addresses and notes',
			},
			{
				name: 'Delete',
				value: 'delete',
				action: 'Delete a contact',
				description: 'Delete a contact by ID',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a contact',
				description: 'Get a contact by ID',
			},
			{
				name: 'Search',
				value: 'search',
				action: 'Search contacts',
				description: 'Find contacts by name, or by a phone number they hold',
			},
			{
				name: 'Update',
				value: 'update',
				action: 'Update a contact',
				description: "Change a contact's name, addresses or notes",
			},
		],
		default: 'search',
	},
	{
		displayName: 'Search Term',
		name: 'searchTerm',
		type: 'string',
		default: '',
		placeholder: 'e.g. María or +54 11 3352-5396',
		description:
			'Matched against the name (case-insensitive, partial). A phone number also finds the contacts holding it. Leave empty to list every contact.',
		displayOptions: { show: { resource: ['contact'], operation: ['search'] } },
	},
	{
		displayName: 'Contact ID',
		name: 'contactId',
		type: 'string',
		default: '',
		required: true,
		description: "The contact's ID (UUID)",
		displayOptions: {
			show: { resource: ['contact'], operation: ['get', 'update', 'delete'] },
		},
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		default: '',
		required: true,
		description: 'A person or an entity, up to 200 characters',
		displayOptions: { show: { resource: ['contact'], operation: ['create'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'contactFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['contact'], operation: ['create'] } },
		options: [addressesField(), notesField()],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['contact'], operation: ['update'] } },
		options: [
			{
				...addressesField(),
				description:
					"Replace the contact's addresses with these (up to 50). Added with none, the contact keeps no address.",
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				description: 'A person or an entity, up to 200 characters',
			},
			{
				...notesField(),
				description: 'Up to 4,000 characters. Added empty, it clears the notes.',
			},
		],
	},

	// ---------------------------------------------------------------- Template
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['template'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many templates',
				description: 'List approved message templates',
			},
		],
		default: 'getAll',
	},
	accountField(['getAll']),

	// ----------------------------------------------------------------- Account
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['account'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many accounts',
				description: 'List connected WhatsApp/Instagram accounts',
			},
		],
		default: 'getAll',
	},

	// Shared list controls (Get Many across resources)
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: {
			show: {
				resource: ['conversation', 'contact', 'account'],
				operation: ['getAll', 'search'],
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1 },
		description: 'Max number of results to return',
		displayOptions: {
			show: {
				resource: ['conversation', 'contact', 'account'],
				operation: ['getAll', 'search'],
				returnAll: [false],
			},
		},
	},
];
