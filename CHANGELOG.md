# Changelog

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
