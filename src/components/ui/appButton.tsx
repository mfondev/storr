import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import { Fonts, IconSize, Radius, Spacing } from '@/constants/theme';
import { Spring } from '@/constants/motion';
import { useTheme } from '@/hooks/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type AppButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

type AppButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: AppButtonVariant;
  size?: 'md' | 'lg';
  icon?: IconName;
  iconPosition?: 'left' | 'right';
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  iconPosition = 'left',
  disabled = false,
  loading = false,
  fullWidth = true,
  style,
}: AppButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  // Spring the button down the instant it's pressed (pointer-down), and release
  // it on pointer-up — feedback lives on the press, not the tap. .get()/.set()
  // (not .value) keep reanimated happy with the React Compiler.
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const palette: Record<AppButtonVariant, { bg?: string; fg: string; border?: string }> = {
    primary: { bg: theme.primary, fg: theme.onPrimary },
    secondary: { bg: theme.card, fg: theme.text, border: theme.border },
    ghost: { fg: theme.primary },
    destructive: { bg: theme.coralTint, fg: theme.coral },
  };
  // Keep the button's colour when disabled and stay fully opaque, so it never
  // looks see-through over a blurred footer (we don't lower opacity).
  const colors = palette[variant];

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPressIn={() => scale.set(withSpring(0.97, Spring.press))}
      onPressOut={() => scale.set(withSpring(1, Spring.press))}
      onPress={onPress}
      style={[
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        fullWidth && styles.fullWidth,
        { backgroundColor: colors.bg, borderColor: colors.border },
        colors.border !== undefined && styles.bordered,
        animatedStyle,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={colors.fg} />
      ) : (
        <View style={styles.content}>
          {icon && iconPosition === 'left' && (
            <Icon name={icon} size={IconSize.md} color={colors.fg} />
          )}
          <ThemedText style={[size === 'lg' ? styles.labelLg : styles.labelMd, { color: colors.fg }]}>
            {label}
          </ThemedText>
          {icon && iconPosition === 'right' && (
            <Icon name={icon} size={IconSize.md} color={colors.fg} />
          )}
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.xl,
  },
  bordered: {
    borderWidth: 1,
  },
  lg: {
    height: 54,
  },
  md: {
    height: 44,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.sm,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  labelLg: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: 16,
    lineHeight: 20,
    // A hair of horizontal room so the font's last glyph isn't clipped (e.g. the
    // "n" in "Sign in") when the text sits flush to its measured width.
    paddingHorizontal: Spacing.xxs,
  },
  labelMd: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: 14,
    lineHeight: 18,
    paddingHorizontal: Spacing.xxs,
  },
});
