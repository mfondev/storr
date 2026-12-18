import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CategoryIcon } from '@/components/ui/categoryIcon';
import { EmptyState } from '@/components/ui/emptyState';
import { ListRow } from '@/components/ui/listRow';
import { StatusPill } from '@/components/ui/statusPill';
import { Surface } from '@/components/ui/surface';
import { Spacing } from '@/constants/theme';
import { formatCategory, formatPrice, formatRelativeDate } from '@/utils/format';
import type { Item } from '@/utils/types';

type SearchResultsProps = {
  items: Item[];
  /** The raw query text; trimmed and lower-cased here. */
  query: string;
};

// An item matches when the query appears in any field a person would search by.
function matches(item: Item, needle: string): boolean {
  const haystack = [item.name, item.brand, item.store, formatCategory(item.category)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(needle);
}

/**
 * Live results for the Home search field: every item matching the query, newest
 * first, as a tappable list. Shown in place of the dashboard while the field has
 * text, so Home doubles as a quick way to jump straight to an item.
 */
export default function SearchResults({ items, query }: SearchResultsProps) {
  const needle = query.trim().toLowerCase();
  const results = [...items]
    .filter((item) => matches(item, needle))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (results.length === 0) {
    return (
      <EmptyState
        icon="search-outline"
        title="No matches"
        body={`Nothing in your storr matches "${query.trim()}". Try another name, brand or category.`}
      />
    );
  }

  return (
    <View style={styles.section}>
      <ThemedText type="label" themeColor="textTertiary" style={styles.count}>
        {results.length} {results.length === 1 ? 'result' : 'results'}
      </ThemedText>
      <Surface padding="none">
        {results.map((item, index) => (
          <ListRow
            key={item.id}
            title={item.name}
            subtitle={
              <View style={styles.subtitle}>
                <ThemedText type="caption" themeColor="textTertiary">
                  {formatCategory(item.category)}
                </ThemedText>
                <ThemedText type="smallBold">
                  {formatPrice(item.priceCents, item.currency)}
                </ThemedText>
              </View>
            }
            leading={<CategoryIcon category={item.category} imageUrl={item.imageUrl} />}
            trailing={
              item.warrantyExpiresAt && (
                <StatusPill label={formatRelativeDate(item.warrantyExpiresAt)} />
              )
            }
            chevron
            onPress={() => router.push({ pathname: '/item-detail', params: { id: item.id } })}
            isLast={index === results.length - 1}
            index={index}
          />
        ))}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: Spacing.lg,
    gap: Spacing.md,
  },
  count: {
    paddingHorizontal: Spacing.xs,
  },
  subtitle: {
    gap: 2,
  },
});
