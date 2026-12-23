import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** One day of the week on the chart. */
export type ActivityDay = {
  /** Full weekday name, e.g. 'Mon'. Only its first letter shows under the bar. */
  label: string;
  /** How much activity happened that day (any count — it is scaled to the max). */
  value: number;
  /** Marks today: it starts selected and highlighted. */
  today?: boolean;
};

type MiniChartProps = {
  /** Seven days, Monday → Sunday. */
  data: ActivityDay[];
  /** Caption beside the status dot. */
  label?: string;
};

// Tallest a bar can grow (px), the floor so an empty day still shows, and the
// mount-in animation timing. These are layout constants, not theme tokens.
const CHART_HEIGHT = 96;
const MIN_BAR = 8;
const GROW_DURATION = 650;
const STAGGER = 55;
const DIM_OPACITY = 0.18;

/**
 * A single pill bar. It grows up from nothing on mount (staggered by its index),
 * and fades between dim and solid as it is selected. Both animations resolve
 * instantly when the system "Reduce Motion" setting is on.
 */
function Bar({
  height,
  index,
  highlighted,
  color,
}: {
  height: number;
  index: number;
  highlighted: boolean;
  color: string;
}) {
  const grow = useSharedValue(0);
  const emphasis = useSharedValue(highlighted ? 1 : 0);

  useEffect(() => {
    grow.set(
      withDelay(
        index * STAGGER,
        withTiming(1, {
          duration: GROW_DURATION,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.System,
        }),
      ),
    );
  }, [grow, index, height]);

  useEffect(() => {
    emphasis.set(
      withTiming(highlighted ? 1 : 0, { duration: 260, reduceMotion: ReduceMotion.System }),
    );
  }, [emphasis, highlighted]);

  const animatedStyle = useAnimatedStyle(() => ({
    height: grow.get() * height,
    opacity: DIM_OPACITY + emphasis.get() * (1 - DIM_OPACITY),
  }));

  return <Animated.View style={[styles.bar, { backgroundColor: color }, animatedStyle]} />;
}

/** The small "live" status dot — a slow opacity pulse. */
function PulsingDot({ color }: { color: string }) {
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.set(
      withRepeat(
        withSequence(
          withTiming(0.35, { duration: 900, reduceMotion: ReduceMotion.System }),
          withTiming(1, { duration: 900, reduceMotion: ReduceMotion.System }),
        ),
        -1,
        false,
      ),
    );
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return <Animated.View style={[styles.dot, { backgroundColor: color }, animatedStyle]} />;
}

/**
 * A compact weekly activity card: a status dot and label, a readout of the
 * selected day's count, and seven rounded bars scaled to the busiest day. Today
 * starts selected; tapping any bar selects it instead. Rebuilt from the 21st.dev
 * "Mini Chart" in React Native, with the design mapped onto the app's theme.
 */
export function MiniChart({ data, label = 'ACTIVITY' }: MiniChartProps) {
  const theme = useTheme();
  const todayIndex = Math.max(
    0,
    data.findIndex((day) => day.today),
  );
  const [selected, setSelected] = useState(todayIndex);

  // Scale to the busiest day; the floor of 1 avoids dividing by zero on a quiet week.
  const maxValue = Math.max(1, ...data.map((day) => day.value));
  const selectedDay = data[selected] ?? data[todayIndex];

  return (
    <View style={[styles.card, { backgroundColor: theme.cardMuted, borderColor: theme.border }]}>
      <View style={styles.header}>
        <View style={styles.status}>
          <PulsingDot color={theme.accent} />
          <ThemedText type="label" themeColor="textSecondary">
            {label}
          </ThemedText>
        </View>
        <View style={styles.readout}>
          <ThemedText type="heading" style={styles.value}>
            {selectedDay?.value ?? 0}
          </ThemedText>
          <ThemedText type="caption" themeColor="textTertiary">
            {selectedDay?.label ?? ''}
          </ThemedText>
        </View>
      </View>

      <View style={styles.chart}>
        {data.map((day, index) => {
          const barHeight = MIN_BAR + (day.value / maxValue) * (CHART_HEIGHT - MIN_BAR);
          const isSelected = index === selected;
          return (
            <Pressable
              key={day.label}
              style={styles.cell}
              onPress={() => setSelected(index)}
              accessibilityRole="button"
              accessibilityLabel={`${day.label}: ${day.value}`}>
              <View style={styles.track}>
                <Bar
                  index={index}
                  height={barHeight}
                  highlighted={isSelected}
                  color={theme.text}
                />
              </View>
              <ThemedText
                type="small"
                style={[styles.dayLetter, { color: isSelected ? theme.text : theme.textTertiary }]}>
                {day.label.charAt(0)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xl,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  readout: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.xs,
  },
  value: {
    fontVariant: ['tabular-nums'],
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
  },
  track: {
    width: '100%',
    height: CHART_HEIGHT,
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: Radius.pill,
  },
  dayLetter: {
    marginTop: Spacing.sm,
  },
});
