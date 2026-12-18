import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { AppButton } from '@/components/ui/appButton';
import { CategoryIcon, type Category } from '@/components/ui/categoryIcon';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/emptyState';
import { IconButton } from '@/components/ui/iconButton';
import { InputField } from '@/components/ui/inputField';
import { ListRow } from '@/components/ui/listRow';
import { Screen } from '@/components/ui/screen';
import { PageTitle } from '@/components/ui/screenHeader';
import { Sheet } from '@/components/ui/sheet';
import { SheetOption } from '@/components/ui/sheetOption';
import { StatusPill } from '@/components/ui/statusPill';
import { SwipeableRow } from '@/components/ui/swipeableRow';
import { Surface } from '@/components/ui/surface';
import { Radius, Spacing, Layout } from '@/constants/theme';
import { useItem } from '@/hooks/use-item';
import { useTheme } from '@/hooks/use-theme';
import { STATUS_OPTIONS, matchesStatus, type StatusFilter } from '@/utils/filterItems';
import { formatCategory, formatPrice, formatRelativeDate } from '@/utils/format';
import { tapLight } from '@/utils/haptics';
import { SORT_OPTIONS, sortItems, type SortKey } from '@/utils/sortItems';
type Filter = Category | 'All';

export default function Inventory() {
  const theme = useTheme();
  const { item, deleteItem } = useItem();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('recent');
  const [sheetOpen, setSheetOpen] = useState(false);

  // The categories actually present, with a count, for the filter chips.
  const categoryCounts = item.reduce<Record<string, number>>((acc, it) => {
    acc[it.category] = (acc[it.category] ?? 0) + 1;
    return acc;
  }, {});
  const categories = Object.keys(categoryCounts) as Category[];

  const needle = query.trim().toLowerCase();
  // Memoised so the filter+sort only re-runs when an input changes. The "now"
  // lookup lives inside matchesStatus (a module helper), so render stays pure.
  const visible = useMemo(() => {
    const matched = item.filter(
      (entry) =>
        (filter === 'All' || entry.category === filter) &&
        matchesStatus(entry, status) &&
        (needle === '' || entry.name.toLowerCase().includes(needle)),
    );
    // Apply the chosen order after filtering, so the sort runs on the smaller set.
    return sortItems(matched, sortKey);
  }, [item, filter, status, needle, sortKey]);

  // The sheet's button shows a dot while a non-default filter or sort is active.
  const filtersActive = status !== 'all' || sortKey !== 'recent';

  return (
    <Screen variant="tab">
      <PageTitle
        eyebrow="Inventory"
        title={`${item.length} items`}
        rightSlot={
          <View>
            <IconButton
              icon="options-outline"
              accessibilityLabel="Sort and filter"
              onPress={() => {
                tapLight();
                setSheetOpen(true);
              }}
            />
            {filtersActive && (
              <View style={[styles.activeDot, { backgroundColor: theme.primary, borderColor: theme.background }]} />
            )}
          </View>
        }
      />

      <InputField
        icon="search-outline"
        placeholder="Search your belongings"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="while-editing"
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.chips}>
        <Chip label="All" selected={filter === 'All'} onPress={() => setFilter('All')} />
        {categories.map((category) => (
          <Chip
            key={category}
            label={formatCategory(category)}
            count={categoryCounts[category]}
            selected={filter === category}
            onPress={() => setFilter(category)}
          />
        ))}
      </ScrollView>

      {visible.length === 0 ? (
        <EmptyState
          icon={item.length === 0 ? 'cube-outline' : 'search-outline'}
          title={item.length === 0 ? 'No items yet' : 'Nothing matches'}
          body={
            item.length === 0
              ? 'Add your first item to start building your inventory — its price, warranty and details live here.'
              : 'No items match your search or filters. Try a different term, category or filter.'
          }
          actionLabel="Add item"
          onAction={() => router.push('/add-item')}
        />
      ) : (
        <View style={styles.list}>
          <ThemedText type="label" themeColor="textTertiary" style={styles.count}>
            {visible.length} shown
          </ThemedText>
          <Surface padding="none">
            {visible.map((entry, index) => (
              <SwipeableRow
                key={entry.id}
                itemLabel={entry.name}
                onDelete={() => {
                  deleteItem(entry.id).catch(() => {});
                }}>
                <ListRow
                  title={entry.name}
                  subtitle={
                    <View style={styles.subtitle}>
                      <ThemedText type="caption" themeColor="textTertiary">
                        {formatCategory(entry.category)}
                      </ThemedText>
                      <ThemedText type="smallBold">
                        {formatPrice(entry.priceCents, entry.currency)}
                      </ThemedText>
                    </View>
                  }
                  leading={<CategoryIcon category={entry.category} imageUrl={entry.imageUrl} />}
                  trailing={
                    entry.warrantyExpiresAt && (
                      <StatusPill label={formatRelativeDate(entry.warrantyExpiresAt)} />
                    )
                  }
                  chevron
                  onPress={() => router.push({ pathname: '/item-detail', params: { id: entry.id } })}
                  isLast={index === visible.length - 1}
                  index={index}
                />
              </SwipeableRow>
            ))}
          </Surface>
        </View>
      )}

      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title="Sort & filter">
        <ThemedText type="label" themeColor="textTertiary" style={styles.groupLabel}>
          Show
        </ThemedText>
        {STATUS_OPTIONS.map((option) => (
          <SheetOption
            key={option.key}
            label={option.label}
            selected={option.key === status}
            onPress={() => setStatus(option.key)}
          />
        ))}

        <ThemedText type="label" themeColor="textTertiary" style={styles.groupLabel}>
          Sort by
        </ThemedText>
        {SORT_OPTIONS.map((option) => (
          <SheetOption
            key={option.key}
            label={option.label}
            selected={option.key === sortKey}
            onPress={() => setSortKey(option.key)}
          />
        ))}

        <AppButton label="Done" onPress={() => setSheetOpen(false)} style={styles.done} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bleed: {
    marginHorizontal: -Layout.screenPadding,
    marginTop: Spacing.lg,
  },
  chips: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Layout.screenPadding,
  },
  list: {
    marginTop: Spacing.xxl,
    gap: Spacing.md,
  },
  activeDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: Radius.pill,
    borderWidth: 2,
  },
  groupLabel: {
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  done: {
    marginTop: Spacing.lg,
  },
  count: {
    paddingHorizontal: Spacing.xs,
  },
  subtitle: {
    gap: 2,
  },
});
