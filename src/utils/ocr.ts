import { NativeModules, Platform } from 'react-native';
import TextRecognition from '@react-native-ml-kit/text-recognition';

/** The fields we try to read off a receipt. Either may be null if not found. */
export type ReceiptFields = {
  priceCents: number | null;
  purchaseDate: Date | null;
};

/**
 * On-device text recognition is a native module, so it only works in a dev/
 * production build on a real platform — never in Expo Go's sandbox or on web.
 * We check the native module is actually linked before offering the feature.
 */
export function isReceiptScanAvailable(): boolean {
  const nativePlatform = Platform.OS === 'ios' || Platform.OS === 'android';
  return nativePlatform && NativeModules.TextRecognition != null;
}

/** Run OCR on a local image file, returning all recognised text (or null). */
export async function recognizeReceiptText(imageUri: string): Promise<string | null> {
  if (!isReceiptScanAvailable()) return null;
  try {
    const result = await TextRecognition.recognize(imageUri);
    return result.text ?? null;
  } catch {
    // Native module missing or recognition failed — treat as "couldn't read".
    return null;
  }
}

// Amounts printed with two decimals, e.g. "1,299.00", "1.299,00" or "49.99".
// Requiring the decimals avoids matching parts of dates or phone numbers.
const AMOUNT_RE = /\d{1,3}(?:[.,]\d{3})*[.,]\d{2}\b|\b\d+[.,]\d{2}\b/g;

// Lines that name the grand total — preferred over stray amounts. "sub" is
// excluded so a subtotal doesn't win over the real total.
const TOTAL_RE = /\b(grand total|total|amount due|amount payable|balance due)\b/i;

/** Turn a printed amount ("1,299.00" / "1.299,00") into integer minor units. */
function toCents(raw: string): number | null {
  const s = raw.replace(/\s/g, '');
  const sep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  let decimals = '';
  let integer = s;
  if (sep !== -1 && /^\d{2}$/.test(s.slice(sep + 1))) {
    decimals = s.slice(sep + 1);
    integer = s.slice(0, sep);
  }
  integer = integer.replace(/[.,\s]/g, '');
  if (!/^\d+$/.test(integer)) return null;
  return Number.parseInt(integer, 10) * 100 + (decimals ? Number.parseInt(decimals, 10) : 0);
}

/**
 * The receipt's price: the largest amount on a line that names the total, or —
 * if no such line — the largest two-decimal amount anywhere, since a receipt's
 * biggest number is almost always the total.
 */
function parsePrice(lines: string[]): number | null {
  const totals: number[] = [];
  const all: number[] = [];
  for (const line of lines) {
    const amounts = [...line.matchAll(AMOUNT_RE)]
      .map((match) => toCents(match[0]))
      .filter((cents): cents is number => cents != null);
    all.push(...amounts);
    if (TOTAL_RE.test(line) && !/sub\s*total/i.test(line)) totals.push(...amounts);
  }
  const pool = totals.length > 0 ? totals : all;
  return pool.length > 0 ? Math.max(...pool) : null;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

// Accept dates from 2000 up to tomorrow (a receipt is never far in the future).
function validDate(year: number, monthIndex: number, day: number): Date | null {
  if (year < 100) year += 2000;
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const date = new Date(year, monthIndex, day);
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) {
    return null;
  }
  const tomorrow = Date.now() + 86_400_000;
  if (date.getFullYear() < 2000 || date.getTime() > tomorrow) return null;
  return date;
}

/** The purchase date: the first plausible date in ISO, textual or numeric form. */
function parseDate(text: string): Date | null {
  // ISO: 2026-11-21
  const iso = text.match(/\b(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})\b/);
  if (iso) {
    const found = validDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (found) return found;
  }

  // Textual: "21 Nov 2026" or "Nov 21, 2026"
  const dMonY = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,})\.?\s+(\d{2,4})\b/);
  if (dMonY) {
    const month = MONTHS[dMonY[2].slice(0, 3).toLowerCase()];
    if (month != null) {
      const found = validDate(Number(dMonY[3]), month, Number(dMonY[1]));
      if (found) return found;
    }
  }
  const monDY = text.match(/\b([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{2,4})\b/);
  if (monDY) {
    const month = MONTHS[monDY[1].slice(0, 3).toLowerCase()];
    if (month != null) {
      const found = validDate(Number(monDY[3]), month, Number(monDY[2]));
      if (found) return found;
    }
  }

  // Numeric: 21/11/2026. Ambiguous day/month — if the first part is >12 it must
  // be the day; if the second is >12 it must be the month; otherwise assume
  // day-first (the convention outside the US).
  const numeric = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (numeric) {
    const a = Number(numeric[1]);
    const b = Number(numeric[2]);
    const year = Number(numeric[3]);
    const [day, month] = b > 12 && a <= 12 ? [b, a] : [a, b];
    const found = validDate(year, month - 1, day);
    if (found) return found;
  }

  return null;
}

/** Parse recognised receipt text into the fields we can autofill. Pure. */
export function parseReceipt(text: string): ReceiptFields {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  return {
    priceCents: parsePrice(lines),
    purchaseDate: parseDate(text),
  };
}

/** Recognise a receipt image and parse it, or null when OCR isn't available. */
export async function scanReceipt(imageUri: string): Promise<ReceiptFields | null> {
  const text = await recognizeReceiptText(imageUri);
  return text == null ? null : parseReceipt(text);
}
