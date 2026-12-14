import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { ProgressBar } from '@/components/ui/progressBar';
import { SectionHeader } from '@/components/ui/sectionHeader';
import { Surface } from '@/components/ui/surface';
import { IconSize, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatCategory, formatPrice } from '@/utils/format';
import { tapLight } from '@/utils/haptics';
import type { Item } from '@/utils/types';

type InsightsData = {
  totalCents: number;
  currency: string;
  itemCount: number;
  lapsingThisMonth: number;
  topCategories: { category: string; cents: number }[];
  maxCents: number;
};

// Everything the card shows, derived in one pass so the component stays declarative.
function computeInsights(items: Item[]): InsightsData {
  const now = new Date();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).getTime();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const currencyTally: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  let totalCents = 0;
  let lapsingThisMonth = 0;

  for (const item of items) {
    const price = item.priceCents ?? 0;
    totalCents += price;
    byCategory[item.category] = (byCategory[item.category] ?? 0) + price;
    currencyTally[item.currency] = (currencyTally[item.currency] ?? 0) + 1;

    const lapse = item.warrantyExpiresAt ?? item.expiryDate;
    if (lapse) {
      const at = new Date(lapse).getTime();
      if (at >= todayStart && at <= monthEnd) lapsingThisMonth += 1;
    }
  }

  // Prices across currencies aren't additive, so label the total with the one
  // most items use rather than mixing symbols.
  const currency =
    Object.entries(currencyTally).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'NGN';

  const topCategories = Object.entries(byCategory)
    .map(([category, cents]) => ({ category, cents }))
    .sort((a, b) => b.cents - a.cents)
    .slice(0, 3);

  const maxCents = topCategories[0]?.cents ?? 0;

  return {
    totalCents,
    currency,
    itemCount: items.length,
    lapsingThisMonth,
    topCategories,
    maxCents,
  };
}

/**
 * A dashboard card that turns the raw item list into numbers worth reopening the
 * app for: the total value tracked, how many warranties/expiries lapse this
 * month, and where the money sits by category.
 */
export default function Insights({ items }: { items: Item[] }) {
  const theme = useTheme();
  const data = useMemo(() => computeInsights(items), [items]);
  // The total is sensitive at a glance (someone looking over a shoulder), so it
  // can be masked like a password and revealed on tap.
  const [amountHidden, setAmountHidden] = useState(false);

  // Nothing priced yet means the card would be all zeros — skip it.
  if (data.totalCents === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Insights"
        subtitle="What you've tracked"
        actionLabel="Warranties"
        onAction={() => router.push('/warranties')}
      />
      <Surface>
        <ThemedText type="small" themeColor="textSecondary">
          Total value tracked
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={amountHidden ? 'Show total value' : 'Hide total value'}
          hitSlop={Spacing.sm}
          onPress={() => {
            tapLight();
            setAmountHidden((hidden) => !hidden);
          }}
          style={styles.amountRow}>
          <ThemedText
            type="title"
            style={styles.amount}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}>
            {amountHidden ? '••••••' : formatPrice(data.totalCents, data.currency)}
          </ThemedText>
          <Icon
            name={amountHidden ? 'eye-off-outline' : 'eye-outline'}
            size={IconSize.lg}
            color={theme.textTertiary}
          />
        </Pressable>

        <View style={styles.stats}>
          <View style={styles.stat}>
            <ThemedText type="subtitle">{data.itemCount}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {data.itemCount === 1 ? 'item' : 'items'}
            </ThemedText>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <View style={styles.stat}>
            <ThemedText type="subtitle" themeColor={data.lapsingThisMonth > 0 ? 'amber' : 'text'}>
              {data.lapsingThisMonth}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              lapsing this month
            </ThemedText>
          </View>
        </View>

        {data.topCategories.length > 0 && (
          <View style={styles.categories}>
            <ThemedText type="label" themeColor="textTertiary">
              Spend by category
            </ThemedText>
            {data.topCategories.map((entry) => (
              <View key={entry.category} style={styles.categoryRow}>
                <View style={styles.categoryLabel}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatCategory(entry.category)}
                  </ThemedText>
                  <ThemedText type="smallBold">
                    {formatPrice(entry.cents, data.currency)}
                  </ThemedText>
                </View>
                <ProgressBar value={data.maxCents > 0 ? entry.cents / data.maxCents : 0} />
              </View>
            ))}
          </View>
        )}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: Spacing.xxxl,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginTop: Spacing.xxs,
  },
  amount: {
    flexShrink: 1,
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.lg,
  },
  stat: {
    flex: 1,
    gap: Spacing.xxs,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginHorizontal: Spacing.lg,
  },
  categories: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  categoryRow: {
    gap: Spacing.sm,
  },
  categoryLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
