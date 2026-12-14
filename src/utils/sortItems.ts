import type { Item } from '@/utils/types';

/** The ways the inventory list can be ordered. */
export type SortKey = 'recent' | 'priceDesc' | 'priceAsc' | 'lapsing' | 'name';

/** Ordered list of sort options, with the label shown in the sort sheet. */
export const SORT_OPTIONS: readonly { key: SortKey; label: string }[] = [
  { key: 'recent', label: 'Recently added' },
  { key: 'priceDesc', label: 'Price: high to low' },
  { key: 'priceAsc', label: 'Price: low to high' },
  { key: 'lapsing', label: 'Lapsing soonest' },
  { key: 'name', label: 'Name: A to Z' },
];

const time = (iso: string | null | undefined): number =>
  iso ? new Date(iso).getTime() : 0;

// The next date an item lapses (warranty or expiry); far future when it has none,
// so items without a date sort to the end of "Lapsing soonest".
const lapseAt = (item: Item): number => {
  const next = item.warrantyExpiresAt ?? item.expiryDate;
  return next ? new Date(next).getTime() : Number.POSITIVE_INFINITY;
};

/**
 * Returns a new array ordered by `key`; never mutates the input. "Lapsing"
 * puts the soonest date first and dateless items last; price treats a missing
 * price as zero.
 */
export function sortItems(items: Item[], key: SortKey): Item[] {
  const copy = [...items];
  switch (key) {
    case 'priceDesc':
      return copy.sort((a, b) => (b.priceCents ?? 0) - (a.priceCents ?? 0));
    case 'priceAsc':
      return copy.sort((a, b) => (a.priceCents ?? 0) - (b.priceCents ?? 0));
    case 'lapsing':
      return copy.sort((a, b) => lapseAt(a) - lapseAt(b));
    case 'name':
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case 'recent':
    default:
      return copy.sort((a, b) => time(b.createdAt) - time(a.createdAt));
  }
}
