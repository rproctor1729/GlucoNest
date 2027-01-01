// My Diabetes Kit: a personal checklist of what you carry and when things expire.
// Items and dates are entered by you. GlucoNest adds no storage, stability or stock claims.

export const MAX_KIT_ITEMS = 60;
export const MAX_LABEL_LENGTH = 80;
export const EXPIRY_SOON_DAYS = 30;

export interface KitItem {
  id: string;
  label: string;
  /** Local calendar date YYYY-MM-DD printed on the product, if you want a reminder. */
  expiry?: string;
  packed: boolean;
}

/** Generic starting points only. No brands, doses or product claims. */
export const STARTER_LABELS: readonly string[] = [
  'Fast-acting carbohydrate for a low',
  'Glucose meter and test strips',
  'Spare sensor or infusion set',
  'Insulin and injection supplies',
  'Ketone test strips',
  'Medical ID and care-team contact',
];

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDate(value: string): boolean {
  const m = DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
}

export function isKitItem(value: unknown): value is KitItem {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === 'string' && v.id.length > 0 &&
    typeof v.label === 'string' && v.label.trim().length > 0 && v.label.length <= MAX_LABEL_LENGTH &&
    typeof v.packed === 'boolean' &&
    (v.expiry === undefined || (typeof v.expiry === 'string' && isValidDate(v.expiry)));
}

export function isKitList(value: unknown): value is KitItem[] {
  return Array.isArray(value) && value.length <= MAX_KIT_ITEMS &&
    value.every(isKitItem) && new Set(value.map(item => item.id)).size === value.length;
}

export function parseKit(raw: string | null): { ok: true; items: KitItem[] } | { ok: false } {
  if (raw === null) return { ok: true, items: [] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isKitList(parsed)) return { ok: false };
    return { ok: true, items: parsed };
  } catch {
    return { ok: false };
  }
}

export function addItem(
  items: readonly KitItem[], label: string, expiry: string, id: string
): { ok: true; items: KitItem[] } | { ok: false; error: string } {
  const trimmed = label.trim();
  if (!trimmed) return { ok: false, error: 'Enter an item name.' };
  if (trimmed.length > MAX_LABEL_LENGTH) return { ok: false, error: `Keep names under ${MAX_LABEL_LENGTH} characters.` };
  if (items.length >= MAX_KIT_ITEMS) return { ok: false, error: `Your kit can hold ${MAX_KIT_ITEMS} items. Remove one first.` };
  if (items.some((i) => i.label.trim().toLowerCase() === trimmed.toLowerCase())) return { ok: false, error: 'That item is already in your kit.' };
  if (expiry && !isValidDate(expiry)) return { ok: false, error: 'Enter a valid expiry date.' };
  return { ok: true, items: [...items, { id, label: trimmed, packed: false, ...(expiry ? { expiry } : {}) }] };
}

export const removeItem = (items: readonly KitItem[], id: string): KitItem[] => items.filter((i) => i.id !== id);
export const setPacked = (items: readonly KitItem[], id: string, packed: boolean): KitItem[] =>
  items.map((i) => (i.id === id ? { ...i, packed } : i));
export const resetPacked = (items: readonly KitItem[]): KitItem[] => items.map((i) => ({ ...i, packed: false }));

export type ExpiryStatus = 'none' | 'ok' | 'soon' | 'expired';

/** Whole local days from today until the date; negative once it has passed. */
export function daysUntil(date: string, now: Date): number {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86400000);
}

export function expiryStatus(item: KitItem, now: Date): ExpiryStatus {
  if (!item.expiry) return 'none';
  const days = daysUntil(item.expiry, now);
  return days < 0 ? 'expired' : days <= EXPIRY_SOON_DAYS ? 'soon' : 'ok';
}

export function expiryText(item: KitItem, now: Date): string {
  if (!item.expiry) return '';
  const days = daysUntil(item.expiry, now);
  if (days < 0) return `Date on label passed ${-days} day${days === -1 ? '' : 's'} ago. Check the product.`;
  if (days === 0) return 'Date on label is today.';
  if (days <= EXPIRY_SOON_DAYS) return `Date on label in ${days} day${days === 1 ? '' : 's'}.`;
  return `Date on label: ${item.expiry}.`;
}
