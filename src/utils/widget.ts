import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';
// Type-only import: erased at runtime, so it does NOT pull in the native
// ExpoWidgets module. The real module is loaded lazily in syncLapseWidget.
import type { LapseWidgetProps } from '@/widgets/lapse';
import type { Item } from '@/utils/types';

const DAY = 24 * 60 * 60 * 1000;

// The soonest moment an item lapses: its warranty date if it has one, else its
// expiry date. Null when the item has neither, so it's ignored by the widget.
function nextLapse(
  item: Item,
): { at: number; kind: 'warranty' | 'expiry' } | null {
  if (item.warrantyExpiresAt)
    return { at: new Date(item.warrantyExpiresAt).getTime(), kind: 'warranty' };
  if (item.expiryDate)
    return { at: new Date(item.expiryDate).getTime(), kind: 'expiry' };
  return null;
}

// Turn the item list into the exact props the widget draws. All colours come
// from theme.ts (both palettes), so the widget never hardcodes a brand colour.
function buildProps(items: Item[]): LapseWidgetProps {
  const palette = {
    bgLight: Colors.light.card,
    bgDark: Colors.dark.card,
    textLight: Colors.light.text,
    textDark: Colors.dark.text,
    subLight: Colors.light.textSecondary,
    subDark: Colors.dark.textSecondary,
  };

  let soonest: { item: Item; at: number; kind: 'warranty' | 'expiry' } | null =
    null;
  for (const item of items) {
    const next = nextLapse(item);
    if (!next) continue;
    if (!soonest || next.at < soonest.at)
      soonest = { item, at: next.at, kind: next.kind };
  }

  if (!soonest) {
    return {
      ...palette,
      empty: true,
      name: '',
      status: '',
      detail: '',
      icon: 'shippingbox',
      accentLight: Colors.light.primary,
      accentDark: Colors.dark.primary,
    };
  }

  const days = Math.ceil((soonest.at - Date.now()) / DAY);
  const lapsed = days < 0;
  const absDays = Math.abs(days);

  const detail = lapsed
    ? `Lapsed ${absDays} day${absDays === 1 ? '' : 's'} ago`
    : days === 0
      ? 'Lapses today'
      : days === 1
        ? 'Lapses tomorrow'
        : `Lapses in ${days} days`;

  // Red when already lapsed or within a week, amber within a month, else brand.
  const urgency: 'coral' | 'amber' | 'primary' =
    lapsed || days <= 7 ? 'coral' : days <= 30 ? 'amber' : 'primary';

  return {
    ...palette,
    empty: false,
    name: soonest.item.name,
    status: soonest.kind === 'warranty' ? 'Warranty' : 'Expiry',
    detail,
    icon: soonest.kind === 'warranty' ? 'checkmark.seal.fill' : 'hourglass',
    accentLight: Colors.light[urgency],
    accentDark: Colors.dark[urgency],
  };
}

/**
 * Push the current "next to lapse" item to the iOS home-screen widget and ask
 * it to refresh. A no-op on other platforms (see widget.web.ts / widget.android.ts)
 * and when there's no widget extension (e.g. running outside a dev build).
 */
export function syncLapseWidget(items: Item[]): void {
  if (Platform.OS !== 'ios') return;
  // No-throw check: returns null in any binary WITHOUT the native module (Expo
  // Go, or a dev build predating expo-widgets). This MUST come before importing
  // the widget, because expo-widgets throws at module load when the native
  // module is missing — and a dynamic import() is evaluated synchronously here.
  if (requireOptionalNativeModule('ExpoWidgets') == null) return;
  const props = buildProps(items);
  import('@/widgets/lapse')
    .then((module) => {
      module.default.updateSnapshot(props);
      module.default.reload();
    })
    .catch(() => {
      // Widget extension not installed yet — skip silently.
    });
}
