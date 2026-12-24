import type { Item } from '@/utils/types';

const DAY_MS = 86_400_000;

export type Lapse = {
  item: Item;
  kind: 'warranty' | 'expiry';
  /** Whole days until it lapses: 0 is today, negative has already lapsed. */
  days: number;
};

/** The item's warranty date if it has one, else its expiry date; null for neither. */
function lapseOf(item: Item, now: number): Lapse | null {
  const iso = item.warrantyExpiresAt ?? item.expiryDate;
  if (!iso) return null;
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return null;
  // Math.ceil gives -0 for a date earlier today; adding 0 makes it a plain 0.
  const days = Math.ceil((at - now) / DAY_MS) + 0;
  return { item, kind: item.warrantyExpiresAt ? 'warranty' : 'expiry', days };
}

/**
 * The item to show as "next to lapse": the soonest one still ahead. When every
 * date has passed, the one that lapsed most recently. Null when no item has a date.
 * @param now - Injectable so the choice can be tested against a fixed time.
 */
export function nextToLapse(items: Item[], now: number = Date.now()): Lapse | null {
  let ahead: Lapse | null = null;
  let passed: Lapse | null = null;
  for (const item of items) {
    const lapse = lapseOf(item, now);
    if (!lapse) continue;
    if (lapse.days >= 0) {
      if (!ahead || lapse.days < ahead.days) ahead = lapse;
    } else if (!passed || lapse.days > passed.days) {
      passed = lapse;
    }
  }
  return ahead ?? passed;
}
