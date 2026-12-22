import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton } from '@/components/ui/appButton';
import { Icon, type IconName } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressableScale';
import { Fonts, IconSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type GlassButtonProps = {
  label: string;
  onPress: () => void;
  /** Shown after the label. */
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
};

/**
 * The primary action as green Liquid Glass on iOS 26: interactive glass that
 * refracts what's behind it, tinted with the brand green. Everywhere else it
 * falls back to the solid {@link AppButton}, so the layout never changes.
 */
export function GlassButton({ label, onPress, icon, loading = false, disabled = false }: GlassButtonProps) {
  const theme = useTheme();
  const inactive = disabled || loading;

  if (!isLiquidGlassAvailable()) {
    return (
      <AppButton
        label={label}
        icon={icon}
        iconPosition="right"
        onPress={onPress}
        loading={loading}
        disabled={disabled}
      />
    );
  }

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={styles.wrap}>
      <GlassView glassEffectStyle="regular" isInteractive tintColor={theme.primary} style={styles.button}>
        {loading ? (
          <ActivityIndicator color={theme.onPrimary} />
        ) : (
          <>
            <ThemedText style={[styles.label, { color: theme.onPrimary }]}>{label}</ThemedText>
            {icon ? <Icon name={icon} size={IconSize.md} color={theme.onPrimary} /> : null}
          </>
        )}
      </GlassView>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  button: {
    width: '100%',
    height: 54,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  label: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: 16,
    lineHeight: 20,
  },
});
