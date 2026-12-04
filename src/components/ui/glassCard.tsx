import { GlassView, isLiquidGlassAvailable, type GlassColorScheme } from 'expo-glass-effect';
import { StyleSheet, type ViewProps } from 'react-native';

import { Surface } from '@/components/ui/surface';
import { Radius, Spacing } from '@/constants/theme';

type GlassCardProps = ViewProps & {
  padding?: keyof typeof Spacing | 'none';
  radius?: keyof typeof Radius;
  /** Optional tint for the glass material (iOS only). */
  tintColor?: string;
  /**
   * Force the glass appearance (iOS only). 'dark' gives a dark frosted material that
   * light text reads cleanly over, whatever photo sits behind it.
   */
  colorScheme?: GlassColorScheme;
};

/**
 * A card that renders as iOS 26 Liquid Glass when the platform supports it, so it
 * reads as frosted glass floating over whatever is behind it. Everywhere else
 * (Android, web, older iOS) it falls back to the normal solid {@link Surface} — the
 * "just lay normal" case — so the layout is identical, only the material differs.
 */
export function GlassCard({
  padding = 'lg',
  radius = 'lg',
  tintColor,
  colorScheme,
  style,
  children,
  ...rest
}: GlassCardProps) {
  if (isLiquidGlassAvailable()) {
    return (
      <GlassView
        glassEffectStyle="regular"
        tintColor={tintColor}
        colorScheme={colorScheme}
        style={[
          styles.base,
          { borderRadius: Radius[radius] },
          padding !== 'none' && { padding: Spacing[padding] },
          style,
        ]}
        {...rest}>
        {children}
      </GlassView>
    );
  }

  return (
    <Surface padding={padding} radius={radius} style={style} {...rest}>
      {children}
    </Surface>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
});
