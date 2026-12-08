import type { IDataObject } from 'n8n-workflow';

/**
 * An entry of a contact's `addresses`, which says what it is by its keys: a
 * phone number (reaches WhatsApp and WhatsApp Web), the service's own ID, or a
 * handle on the service.
 */
export type ContactAddress =
	| { phone: string }
	| { service: string; address: string }
	| { service: string; username: string };

/** One item of the Addresses fixedCollection. */
interface AddressItem {
	kind?: 'phone' | 'address' | 'username';
	service?: string;
	value?: string;
}

/**
 * The Addresses fixedCollection as a contact's `addresses`. OpenBSP keeps a
 * phone's digits, a handle lowercase without the @, and an address given twice
 * once.
 */
export function contactAddresses(param: IDataObject | undefined): ContactAddress[] {
	const items = (param?.address as AddressItem[] | undefined) ?? [];
	return items.map(({ kind = 'phone', service = '', value = '' }) => {
		const trimmed = value.trim();
		if (kind === 'address') return { service, address: trimmed };
		if (kind === 'username') return { service, username: trimmed };
		return { phone: trimmed };
	});
}

/**
 * The number a search term spells, as OpenBSP files a contact's phone: digits
 * only, and an Argentine mobile typed without its 9 gets it. Undefined when the
 * term holds anything but digits, spaces and `+ - ( ) .`.
 */
export function phoneFromTerm(term: string): string | undefined {
	if (!/^[\d\s+\-().]+$/.test(term)) return undefined;
	const digits = term.replace(/\D/g, '');
	if (!digits) return undefined;
	return /^54[123]\d{9}$/.test(digits) ? `549${digits.slice(2)}` : digits;
}

/**
 * A value inside a PostgREST logic tree (`or=(...)`). One holding a reserved
 * character (`,` `.` `:` `(` `)`) is double-quoted, with `"` and `\` escaped
 * by a backslash.
 */
export function pgrstValue(value: string): string {
	return /[,.:()"\\]/.test(value) ? `"${value.replace(/["\\]/g, '\\$&')}"` : value;
}

/** A logic-tree filter for the contacts holding `address`. */
export function holdsAddress(address: ContactAddress): string {
	return `addresses.cs.${pgrstValue(JSON.stringify([address]))}`;
}
