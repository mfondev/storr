import type { Item } from '@/utils/types';

/** The coverage states the inventory list can be narrowed to. */
export type StatusFilter = 'all' | 'warranty' | 'lapsing' | 'lapsed';

/** Ordered list of status filters, with the label shown in the sheet. */
export const STATUS_OPTIONS: readonly { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All items' },
  { key: 'warranty', label: 'Under warranty' },
  { key: 'lapsing', label: 'Lapsing soon' },
  { key: 'lapsed', label: 'Already lapsed' },
];

const DAY_MS = 86_400_000;

// The next date an item lapses (warranty or expiry), or null when it has neither.
function lapseTime(item: Item): number | null {
  const next = item.warrantyExpiresAt ?? item.expiryDate;
  return next ? new Date(next).getTime() : null;
}

/**
 * True when `item` belongs in the list for `key`. "warranty" = an active (not
 * yet passed) warranty; "lapsing" = a warranty or expiry within the next 30
 * days; "lapsed" = a date that has already passed. `now` is injectable so the
 * caller can compute it once for the whole list.
 */
export function matchesStatus(item: Item, key: StatusFilter, now: number = Date.now()): boolean {
  const lapse = lapseTime(item);
  switch (key) {
    case 'warranty':
      return item.warrantyExpiresAt != null && new Date(item.warrantyExpiresAt).getTime() >= now;
    case 'lapsing':
      return lapse != null && lapse >= now && lapse - now <= 30 * DAY_MS;
    case 'lapsed':
      return lapse != null && lapse < now;
    case 'all':
    default:
      return true;
  }
}
