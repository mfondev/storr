import type { IconName } from '@/components/ui/icon';

/** Every feature storr Pro unlocks, keyed so a locked control can name its own. */
export type ProFeatureId = 'items' | 'receipt' | 'barcode' | 'reminders' | 'claimPack' | 'export';

export type ProFeature = {
  icon: IconName;
  /** Short name for the feature list. */
  title: string;
  /** One line on what it does. */
  body: string;
  /** Headline when the Pro screen opens from this feature. */
  pitch: string;
  /** Promised but not built yet: listed with a "Soon" tag, never locked behind. */
  soon?: boolean;
};

/** In the order the Pro screen lists them. */
export const PRO_FEATURES: Record<ProFeatureId, ProFeature> = {
  items: {
    icon: 'infinite-outline',
    title: 'Unlimited items',
    body: 'Track everything you own, with no cap.',
    pitch: 'Keep adding with Pro',
  },
  receipt: {
    icon: 'receipt-outline',
    title: 'Receipt reading',
    body: 'Snap a receipt and storr fills in the price and date.',
    pitch: 'Read receipts with Pro',
  },
  barcode: {
    icon: 'barcode-outline',
    title: 'Barcode scanning',
    body: 'Scan the code instead of typing it.',
    pitch: 'Scan barcodes with Pro',
  },
  reminders: {
    icon: 'notifications-outline',
    title: 'Custom reminders',
    body: 'Choose 3, 7, 14 or 30 days before anything lapses.',
    pitch: 'Choose your reminders with Pro',
  },
  claimPack: {
    icon: 'document-text-outline',
    title: 'Warranty claim pack',
    body: 'One PDF with the receipt, photos, serial and dates.',
    pitch: 'Claim packs with Pro',
    soon: true,
  },
  export: {
    icon: 'download-outline',
    title: 'Export your inventory',
    body: 'Your whole storr as a spreadsheet.',
    pitch: 'Export with Pro',
    soon: true,
  },
};

export const PRO_FEATURE_IDS = Object.keys(PRO_FEATURES) as ProFeatureId[];

export function isProFeatureId(value: unknown): value is ProFeatureId {
  return typeof value === 'string' && value in PRO_FEATURES;
}

/** The reminder free accounts get; the other options need Pro. */
export const FREE_REMIND_DAYS = 7;
