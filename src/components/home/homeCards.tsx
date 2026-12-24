import { router, type Href } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import {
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

import {
  AdmitOneTicket,
  TICKET_ASPECT,
  TicketPalettes,
  type TicketPalette,
} from '@/components/admit-one-ticket';
import { Layout, Radius, Spacing } from '@/constants/theme';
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
  /** Noun shown beside the value in the headline stat, e.g. "items" → "5 ITEMS". */
  unit: string;
  caption: string;
  /** The ticket's print colour — one per card, as the old gradients were. */
  palette: TicketPalette;
  href: Href;
};

const GAP = Spacing.md;

// Memoised so the carousel can snap (which re-renders the parent to move the
// dots) without rebuilding every ticket's texture. Props stay referentially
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
  return (
    <AdmitOneTicket
      width={width}
      height={height}
      label="STORR"
      stat={`${card.value} ${card.unit}`}
      subtitle={card.caption}
      stub={card.label}
      watermark={String(card.value)}
      palette={card.palette}
      accessibilityLabel={`${card.value} ${card.label}`}
      onPress={() => router.push(card.href)}
    />
  );
});

export default function HomeCards({ items, covered, expiring }: HomeCardsProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);

  const cardWidth = Math.min(width, Layout.maxContentWidth) - Layout.screenPadding * 2;
  // The ticket keeps its own 741×425 proportions so its layout stays exact.
  const cardHeight = Math.round(cardWidth / TICKET_ASPECT);

  const cards = useMemo<CardData[]>(
    () => [
      {
        key: 'items',
        label: 'Items tracked',
        value: items,
        unit: 'items',
        caption: items === 1 ? '1 item in your storr' : `${items} items in your storr`,
        palette: TicketPalettes.green,
        href: '/inventory',
      },
      {
        key: 'covered',
        label: 'Under warranty',
        value: covered,
        unit: 'covered',
        caption: 'items with active coverage',
        palette: TicketPalettes.teal,
        href: '/warranties',
      },
      {
        key: 'expiring',
        label: 'Expiring soon',
        value: expiring,
        unit: 'expiring',
        caption: 'within the next 30 days',
        palette: TicketPalettes.orange,
        href: '/warranties',
      },
    ],
    [items, covered, expiring],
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
