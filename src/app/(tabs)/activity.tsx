import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { MiniChart, type ActivityDay } from "@/components/mini-chart";
import { ThemedText } from "@/components/themed-text";
import { CategoryIcon } from "@/components/ui/categoryIcon";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/emptyState";
import { Icon } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { PageTitle } from "@/components/ui/screenHeader";
import { Surface } from "@/components/ui/surface";
import { IconSize, Layout, Spacing } from "@/constants/theme";
import { useItem } from "@/hooks/use-item";
import { useTheme } from "@/hooks/use-theme";
import { formatCategory, formatDate, formatPrice, formatTime } from "@/utils/format";
import type { Category, Item } from "@/utils/types";

type Filter = Category | "All";

type ActivityEntry = {
  id: string;
  category: Category;
  title: string;
  detail: string;
  price: string;
  imageUrl?: string | null;
};

type ActivityGroup = { label: string; entries: ActivityEntry[] };

// Items added in the last 7 days — kept out of render because it reads "now".
function addedThisWeek(items: Item[]): number {
  const cutoff = Date.now() - 7 * 86_400_000;
  return items.filter((it) => new Date(it.createdAt).getTime() >= cutoff).length;
}

const DAY_MS = 86_400_000;
// Indexed by `Date.getDay()` (Sun = 0), so a day maps straight to its initial.
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

// Activity per day for a rolling 7-day window ending today: index 0 is six days
// ago, index 6 is today (the highlighted, right-most bar). Activity is an item
// added that day plus any genuine later edit (an `updatedAt` well after
// `createdAt`), so each day reflects adds + updates. Rounding day-start diffs
// keeps the buckets correct across a daylight-saving change.
function buildWeek(items: Item[]): ActivityDay[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - 6); // first day of the 7-day window
  const counts = [0, 0, 0, 0, 0, 0, 0];

  const dayIndex = (iso: string): number => {
    const when = new Date(iso);
    if (Number.isNaN(when.getTime())) return -1;
    when.setHours(0, 0, 0, 0);
    return Math.round((when.getTime() - start.getTime()) / DAY_MS);
  };
  const bump = (iso: string | null | undefined): void => {
    if (!iso) return;
    const index = dayIndex(iso);
    if (index >= 0 && index < 7) counts[index] += 1;
  };

  for (const it of items) {
    bump(it.createdAt);
    const created = new Date(it.createdAt).getTime();
    const updated = new Date(it.updatedAt).getTime();
    // A real later edit, not the `updatedAt` that creation itself stamps.
    if (!Number.isNaN(updated) && updated - created > 60_000) bump(it.updatedAt);
  }

  return counts.map((value, index) => {
    const day = new Date(start);
    day.setDate(day.getDate() + index);
    return {
      label: WEEKDAY_LABELS[day.getDay()],
      value,
      today: index === 6,
    };
  });
}

// Today / Yesterday / Earlier this week / the date.
function bucketLabel(iso: string): string {
  const atDay = (d: Date) => {
    const copy = new Date(d);
    copy.setHours(0, 0, 0, 0);
    return copy.getTime();
  };
  const days = Math.round((atDay(new Date()) - atDay(new Date(iso))) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Earlier this week";
  return formatDate(iso);
}

function buildGroups(items: Item[]): ActivityGroup[] {
  const sorted = [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const groups: ActivityGroup[] = [];
  for (const it of sorted) {
    const entry: ActivityEntry = {
      id: it.id,
      category: it.category,
      title: it.name,
      detail: `Added · ${formatTime(it.createdAt)}`,
      price: formatPrice(it.priceCents, it.currency),
      imageUrl: it.imageUrl,
    };
    const last = groups[groups.length - 1];
    const label = bucketLabel(it.createdAt);
    if (last && last.label === label) last.entries.push(entry);
    else groups.push({ label, entries: [entry] });
  }
  return groups;
}

export default function Activity() {
  const theme = useTheme();
  const { item } = useItem();
  const [filter, setFilter] = useState<Filter>("All");

  const thisWeek = useMemo(() => addedThisWeek(item), [item]);
  const week = useMemo(() => buildWeek(item), [item]);
  const categories = useMemo(
    () => Array.from(new Set(item.map((it) => it.category))) as Category[],
    [item],
  );
  const groups = useMemo(() => {
    const visible = filter === "All" ? item : item.filter((it) => it.category === filter);
    return buildGroups(visible);
  }, [item, filter]);

  if (item.length === 0) {
    return (
      <Screen variant="tab">
        <PageTitle eyebrow="Log" title="Activity" />
        <EmptyState
          icon="pulse-outline"
          title="No activity yet"
          body="Your recent actions — adding items, warranty reminders, updates — will appear here."
        />
      </Screen>
    );
  }

  const tiles = [
    { label: "Items", value: String(item.length) },
    { label: "This week", value: String(thisWeek) },
  ];

  return (
    <Screen variant="tab">
      <PageTitle eyebrow="Log" title="Activity" />

      <View style={styles.chartBlock}>
        <MiniChart data={week} />
      </View>

      <View style={styles.stats}>
        {tiles.map((tile) => (
          <Surface key={tile.label} variant="muted" padding="md" radius="md" style={styles.statTile}>
            <ThemedText type="heading" numberOfLines={1} adjustsFontSizeToFit>
              {tile.value}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {tile.label}
            </ThemedText>
          </Surface>
        ))}
      </View>

      {categories.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.chips}>
          <Chip label="All" selected={filter === "All"} onPress={() => setFilter("All")} />
          {categories.map((category) => (
            <Chip
              key={category}
              label={formatCategory(category)}
              selected={filter === category}
              onPress={() => setFilter(category)}
            />
          ))}
        </ScrollView>
      )}

      {groups.map((group) => (
        <View key={group.label} style={styles.group}>
          <ThemedText type="label" themeColor="textTertiary" style={styles.groupLabel}>
            {group.label}
          </ThemedText>

          <Surface padding="none">
            {group.entries.map((entry, index) => {
              const isLast = index === group.entries.length - 1;
              return (
                <Pressable
                  key={entry.id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: "/item-detail", params: { id: entry.id } })
                  }
                  style={({ pressed }) => [
                    styles.row,
                    !isLast && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.border,
                    },
                    pressed && { backgroundColor: theme.backgroundElement },
                  ]}>
                  <CategoryIcon category={entry.category} size={40} imageUrl={entry.imageUrl} />
                  <View style={styles.body}>
                    <ThemedText type="bodyMedium" numberOfLines={1}>
                      {entry.title}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {entry.detail}
                    </ThemedText>
                  </View>
                  <ThemedText type="smallBold" themeColor="textSecondary">
                    {entry.price}
                  </ThemedText>
                  <Icon name="chevron-forward" size={IconSize.sm} color={theme.textTertiary} />
                </Pressable>
              );
            })}
          </Surface>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chartBlock: {
    marginBottom: Spacing.xl,
  },
  stats: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  statTile: {
    flex: 1,
    gap: Spacing.xxs,
  },
  bleed: {
    marginHorizontal: -Layout.screenPadding,
    marginBottom: Spacing.xl,
  },
  chips: {
    flexDirection: "row",
    gap: Spacing.sm,
    paddingHorizontal: Layout.screenPadding,
  },
  group: {
    marginBottom: Spacing.xxl,
  },
  groupLabel: {
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  body: {
    flex: 1,
    gap: Spacing.xxs,
  },
});
