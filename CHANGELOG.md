# Changelog

## 0.4.0

Tracks OpenBSP's new `contacts` table: needs an OpenBSP with it.

- The Contact resource works against it: Get, Search, Create, Update and
  Delete. A contact's addresses are phones, handles or service IDs.
- Search matches the name (case-insensitive, partial), and a phone number also
  finds the contacts holding it.
- Get Context (and the trigger's Load Conversation Context) finds the contact
  holding the conversation's address: `contact` is a `contacts` row.

## 0.3.1

Tracks OpenBSP's webhook vault: needs an OpenBSP with `webhooks.vault`.

- The trigger writes its webhook's token to `vault` and reads the signing
  secret from `decrypted_vault`: OpenBSP's `webhooks.token` is deprecated, to
  be removed on 2027-01-06, and `signing_secret` is gone. A workflow 0.3.0
  activated keeps its secret; one it activates from now on checks the token
  alone, and none activates once `token` is removed.

## 0.3.0

Tracks OpenBSP's webhook rework (deliveries retried, several tables per
webhook). Needs an OpenBSP with `webhooks.tables`.

- The trigger registers its webhook with `tables` (OpenBSP's `table_name` is
  deprecated).
- Each event carries the delivery `id`. OpenBSP retries a delivery n8n did not
  take, so an event can arrive twice with the same `id`.
- A delivery with an unknown token is answered 410, which pauses that webhook
  in OpenBSP (one left behind by an activation that failed to remove it).
- The trigger checks each delivery's signature (Standard Webhooks, with the
  secret OpenBSP returns at activation) and answers 401 to a bad one. A
  workflow activated before 0.3.0 checks the token alone until it is
  reactivated.
- The Trigger needs an Owner API key (Admin was documented, and is refused).
  Each active trigger takes one of the organization's 3 webhooks.

## 0.2.0

Tracks the OpenBSP addressing remodel (messages.direction and
contact_address were dropped).

- Sends write `conversation_address` (no `direction`); direction is now
  derived from `sender_address` — set = authored by a contact, null = sent by
  the organization.
- Trigger direction filter derives from `sender_address`; webhook payloads no
  longer carry `direction` / `contact_address`.
- Get Context resolves conversations by `conversation_address` and fetches the
  contact with a separate query (the FK embed is gone).
- `whatsapp-web` (self-hosted bridge) added to the Service options on sends and
  the trigger filter.
- The Account picker filters by the selected Service — accounts are keyed
  `(organization_id, service, address)` and the same address can exist on two
  services.

## 0.1.0

Initial release.

- **OpenBSP** action node with resources: Message (Send Text / Media / Template
  / Location / Contacts, Get Status, Get Context), Conversation, Contact,
  Template, Account.
- **OpenBSP Trigger** node: On Message / On Message Status / On Conversation,
  with automatic webhook registration and teardown, bearer-token verification,
  and direction/service filtering.
- **Get Context**: assembles an agent-client-style conversation thread
  (organization, contact, recent messages) for AI agent workflows.
- **OpenBSP API** credential with hosted-instance defaults and dual REST / Edge
  Function authentication.
