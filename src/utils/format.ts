/** Format an ISO date string (or Date) as e.g. "21 Nov 2026"; empty when absent/invalid. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Preferred symbols for the currencies we show. React Native's Intl (Hermes)
 * often falls back to the ISO code (e.g. "NGN 374.00") instead of the glyph, so
 * we render the symbol ourselves for these and let Intl handle the grouping.
 */
const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: '₦',
  USD: '$',
  EUR: '€',
  GBP: '£',
  GHS: '₵',
  KES: 'KSh',
  ZAR: 'R',
  INR: '₹',
  JPY: '¥',
  CNY: '¥',
};

/** Format integer minor units as a currency amount, e.g. (37400, "NGN") -> "₦374.00". */
export function formatPrice(
  cents: number | null | undefined,
  currency: string = 'NGN',
): string {
  const amount = (cents ?? 0) / 100;
  const symbol = CURRENCY_SYMBOLS[currency.toUpperCase()];

  // Known currency: prepend the glyph to a grouped number so the symbol is
  // consistent across platforms (not the ISO code Hermes sometimes emits).
  if (symbol) {
    const number = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
    return `${symbol}${number}`;
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).format(amount);
  } catch {
    // Unknown currency code (or no Intl): fall back to a plain formatted amount.
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** Turn an enum category into a human label, e.g. "PERSONAL_CARE" -> "Personal care". */
export function formatCategory(category: string): string {
  const words = category.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Midnight-of-day timestamp, for comparing two dates by calendar day. */
function startOfDay(date: Date): number {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy.getTime();
}

/**
 * Like formatDate, but uses "Today"/"Yesterday"/"Tomorrow" when the date is within
 * a day of now; otherwise the full date (e.g. "21 Nov 2026"). Empty when invalid.
 */
export function formatRelativeDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.round((startOfDay(date) - startOfDay(new Date())) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === -1) return 'Yesterday';
  if (days === 1) return 'Tomorrow';
  return formatDate(date);
}

/** Format an ISO date string (or Date) as a time of day, e.g. "2:30 PM"; empty when invalid. */
export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}
