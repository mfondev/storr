import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { Spring } from '@/constants/motion';
import { Elevation, IconSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { selection } from '@/utils/haptics';

type SegmentedControlProps<T extends string | number> = {
  /** `locked` shows a small lock; the tap still reaches onChange, which decides. */
  options: { label: string; value: T; locked?: boolean }[];
  value: T;
  onChange: (next: T) => void;
  accessibilityLabel?: string;
};

/**
 * An iOS-style segmented control. The selected thumb springs to its new segment,
 * starting from wherever it is, so quick taps redirect it mid-flight.
 */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  const [segment, setSegment] = useState(0);
  const x = useSharedValue(0);
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  useEffect(() => {
    x.set(withSpring(index * segment, Spring.default));
  }, [index, segment, x]);

  const onLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width - INSET * 2;
    const next = width / options.length;
    // Place the thumb without animating on first measure.
    x.set(index * next);
    setSegment(next);
  };

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
      {segment > 0 ? (
        <Animated.View
          style={[styles.thumb, Elevation.soft, { width: segment, backgroundColor: theme.card }, thumbStyle]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityHint={option.locked ? 'Needs storr Pro' : undefined}
            onPress={() => {
              if (selected) return;
              selection();
              onChange(option.value);
            }}
            style={styles.segment}>
            {option.locked ? (
              <Icon name="lock-closed" size={IconSize.xs} color={theme.textTertiary} />
            ) : null}
            <ThemedText type="smallBold" themeColor={selected ? 'text' : 'textSecondary'}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const INSET = 2;

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: Radius.sm,
    padding: INSET,
  },
  thumb: {
    position: 'absolute',
    top: INSET,
    bottom: INSET,
    left: INSET,
    borderRadius: Radius.sm - INSET,
  },
  segment: {
    flex: 1,
    minHeight: 32,
    flexDirection: 'row',
    gap: Spacing.xxs,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
});
