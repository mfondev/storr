import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { IconSize, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ListRowProps = {
  title: string;
  /** A plain string is styled as muted small text; a node is rendered as-is. */
  subtitle?: ReactNode;
  /** Thumbnail / icon rendered before the text. */
  leading?: ReactNode;
  /** Pill, value or control rendered after the text. */
  trailing?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  /** Suppresses the divider under the last row of a group. */
  isLast?: boolean;
  /**
   * Position in its list. When set, the row fades and slides up on mount,
   * staggered by position so a group animates in one after another. Omit it
   * (the default) for rows that shouldn't animate.
   */
  index?: number;
};

/** A row inside a grouped `Surface` list: leading · title/subtitle · trailing. */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  chevron = false,
  isLast = false,
  index,
}: ListRowProps) {
  const theme = useTheme();

  // 55 ms between rows gives a readable cascade without feeling slow; capped so
  // a long list's last rows don't wait seconds to appear.
  const entering =
    index === undefined ? undefined : FadeInDown.duration(320).delay(Math.min(index, 8) * 55);

  return (
    <Animated.View entering={entering}>
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
        pressed && { backgroundColor: theme.backgroundElement },
      ]}>
      {leading}
      <View style={styles.text}>
        <ThemedText type="bodyMedium" numberOfLines={1}>
          {title}
        </ThemedText>
        {typeof subtitle === 'string' ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {subtitle}
          </ThemedText>
        ) : (
          subtitle
        )}
      </View>
      {trailing}
      {chevron && <Icon name="chevron-forward" size={IconSize.sm} color={theme.textTertiary} />}
    </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.xxs,
  },
});
