import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import type { ProFeatureId } from '@/constants/pro';
import {
  Elevation,
  IconSize,
  Mask,
  Radius,
  Spacing,
  type ThemeColor,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usePro } from '@/hooks/usePro';
import { tapLight } from '@/utils/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type QuickAction = {
  label: string;
  icon: IconName;
  href: Href;
  /** Badge background and icon colour — colour-codes each action. */
  tint: ThemeColor;
  fg: ThemeColor;
  /** Needs Pro: tagged, and a free tap opens the Pro screen on this feature. */
  pro?: ProFeatureId;
};

const ACTIONS: QuickAction[] = [
  { label: 'Add', icon: 'add', href: '/add-item', tint: 'primary', fg: 'onPrimary' },
  { label: 'Scan', icon: 'scan-outline', href: '/scan', tint: 'primaryTint', fg: 'primary', pro: 'barcode' },
  { label: 'Warranty', icon: 'shield-checkmark', href: '/warranties', tint: 'amberTint', fg: 'amber' },
  { label: 'Activity', icon: 'pulse', href: '/activity', tint: 'coralTint', fg: 'coral' },
];

/** A single quick-action tile: glossy badge, label, soft lift, springy press. */
function QuickActionCard({ action, index }: { action: QuickAction; index: number }) {
  const theme = useTheme();
  const { isPro, openPaywall } = usePro();
  const locked = action.pro !== undefined && !isPro;
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    // Stagger the tiles in so the row assembles itself on first paint.
    <Animated.View style={styles.cell} entering={FadeInDown.duration(360).delay(index * 70)}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={locked ? `${action.label}. Needs storr Pro` : action.label}
        onPressIn={() => {
          // Spring down on touch — the recoil reads as tactile rather than a flat opacity dip.
          // .set()/.get() (not .value) keep reanimated happy with the React Compiler.
          scale.set(withSpring(0.95, { damping: 16, stiffness: 320 }));
        }}
        onPressOut={() => {
          scale.set(withSpring(1, { damping: 16, stiffness: 320 }));
        }}
        onPress={() => {
          tapLight();
          if (locked && action.pro) openPaywall(action.pro);
          else router.push(action.href);
        }}
        style={[
          styles.action,
          { backgroundColor: theme.card, borderColor: theme.border },
          Elevation.soft,
          animatedStyle,
        ]}>
        <View style={[styles.badge, { backgroundColor: theme[action.tint] }]}>
          {/* Top-down white sheen gives the badge a lit, glassy surface. */}
          <LinearGradient
            colors={[theme.heroOverlay, Mask.transparent]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <Icon name={action.icon} size={IconSize.md} color={theme[action.fg]} />
        </View>
        {/* The tile is too small for a PRO tag over the badge; a lock beside
            the label says the same without covering the icon. */}
        <View style={styles.label}>
          {locked ? <Icon name="lock-closed" size={IconSize.xs} color={theme.textTertiary} /> : null}
          <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
            {action.label}
          </ThemedText>
        </View>
      </AnimatedPressable>
    </Animated.View>
  );
}

export default function QuickActions() {
  return (
    <View style={styles.row}>
      {ACTIONS.map((action, index) => (
        <QuickActionCard key={action.label} action={action} index={index} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.xxl,
  },
  cell: {
    flex: 1,
  },
  action: {
    // Square tile: aspectRatio ties the height to the flex-driven width, and
    // centring lets the badge + label sit together in the middle.
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.lg,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
