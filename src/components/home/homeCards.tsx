import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
// Gesture-handler's ScrollView recognises its pan simultaneously with the
// parent page scroll, so a nested horizontal swipe starts tracking the finger
// immediately instead of waiting for the core ScrollView's gesture handoff.
import { ScrollView } from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { CountUp } from '@/components/ui/countUp';
import { Icon, type IconName } from '@/components/ui/icon';
import { IconSize, Layout, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type HomeCardsProps = {
  items: number;
  covered: number;
  expiring: number;
};

type CardData = {
  key: string;
  label: string;
  value: number;
  caption: string;
  icon: IconName;
  colors: readonly [string, string];
  href: Href;
};

const GAP = Spacing.md;

// Memoised so the carousel can snap (which re-renders the parent to move the
// dots) without re-rasterising every gradient card. Props stay referentially
// stable across snaps, so React skips re-rendering the cards that didn't change.
const HeroCard = memo(function HeroCard({
  card,
  width,
  height,
}: {
  card: CardData;
  width: number;
  height: number;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${card.value} ${card.label}`}
      onPress={() => router.push(card.href)}
      style={({ pressed }) => [{ width }, pressed && styles.pressed]}>
      {/* Outer view owns the corners + shadow; a gradient view doesn't reliably clip its own. */}
      <View style={[styles.card, { height }]}>
        <LinearGradient
          colors={card.colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradient}>
          <View style={[styles.orb, { backgroundColor: theme.heroOverlay }]} />
          <View style={styles.cardTop}>
            <ThemedText type="label" style={[styles.brand, { color: theme.onPrimary }]}>
              STORR
            </ThemedText>
            <Icon name={card.icon} size={IconSize.md} color={theme.onPrimary} />
          </View>

          <View style={[styles.chip, { backgroundColor: theme.heroOverlay }]} />

          <View style={styles.cardBottom}>
            <CountUp type="display" value={card.value} style={{ color: theme.onPrimary }} />

            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
              {card.label}
            </ThemedText>
            <ThemedText type="caption" style={{ color: theme.heroMuted }}>
              {card.caption}
            </ThemedText>
          </View>
        </LinearGradient>
      </View>
    </Pressable>
  );
});

export default function HomeCards({ items, covered, expiring }: HomeCardsProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);

  const cardWidth = Math.min(width, Layout.maxContentWidth) - Layout.screenPadding * 2;
  const cardHeight = Math.round(cardWidth / 1.9);

  const cards = useMemo<CardData[]>(
    () => [
      {
        key: 'items',
        label: 'Items tracked',
        value: items,
        caption: items === 1 ? '1 item in your storr' : `${items} items in your storr`,
        icon: 'cube-outline',
        colors: [theme.heroStart, theme.heroEnd],
        href: '/inventory',
      },
      {
        key: 'covered',
        label: 'Under warranty',
        value: covered,
        caption: 'items with active coverage',
        icon: 'shield-checkmark-outline',
        colors: [theme.primary, theme.primaryStrong],
        href: '/warranties',
      },
      {
        key: 'expiring',
        label: 'Expiring soon',
        value: expiring,
        caption: 'within the next 30 days',
        icon: 'alarm-outline',
        colors: [theme.amber, theme.coral],
        href: '/warranties',
      },
    ],
    [theme, items, covered, expiring],
  );

  // Update the active dot live as the finger drags, not after the snap settles.
  // Rounding the offset flips the index the moment you cross halfway to the next
  // card; the guard skips redundant state updates on every scroll frame.
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / (cardWidth + GAP));
    setIndex((current) => (current === next ? current : next));
  };

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + GAP}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.bleed}
        contentContainerStyle={styles.track}>
        {cards.map((card) => (
          <HeroCard key={card.key} card={card} width={cardWidth} height={cardHeight} />
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {cards.map((card, dotIndex) => (
          <View
            key={card.key}
            style={[
              styles.dot,
              { backgroundColor: dotIndex === index ? theme.primary : theme.borderStrong },
              dotIndex === index && styles.dotActive,
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bleed: {
    marginHorizontal: -Layout.screenPadding,
  },
  track: {
    paddingHorizontal: Layout.screenPadding,
    gap: GAP,
  },
  card: {
    borderRadius: Radius.xl,
  },
  gradient: {
    flex: 1,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    padding: Spacing.xl,
    justifyContent: 'space-between',
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  orb: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: Radius.pill,
    top: -80,
    right: -60,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    letterSpacing: 2,
  },
  chip: {
    width: 42,
    height: 30,
    borderRadius: Radius.sm,
  },
  cardBottom: {
    gap: Spacing.xxs,
  },
  dots: {
    flexDirection: 'row',
    gap: Spacing.sm,
    justifyContent: 'center',
    marginTop: Spacing.md,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: Radius.pill,
  },
  dotActive: {
    width: 20,
  },
});
