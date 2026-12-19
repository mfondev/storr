import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/appButton';
import { GlassCard } from '@/components/ui/glassCard';
import GustSignpostHero from '@/components/ui/gust-signpost-hero';
import { Icon, type IconName } from '@/components/ui/icon';
import {
  Elevation,
  Fonts,
  IconSize,
  Layout,
  Mask,
  Radius,
  Spacing,
  type ThemeColor,
} from '@/constants/theme';
import { Spring, project, rubberband } from '@/constants/motion';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';

/** A small card that floats around the hero glyph and drifts at its own depth. */
type Motif = {
  icon: IconName;
  fg: ThemeColor;
  tint: ThemeColor;
  /** Absolute placement inside the hero stage. */
  pos: { top?: number; bottom?: number; left?: number; right?: number };
  /** How far it drifts relative to the swipe — bigger = nearer the eye. */
  depth: number;
  rotate: number;
};

type Slide = {
  icon: IconName;
  eyebrow: string;
  title: string;
  body: string;
  tint: ThemeColor;
  fg: ThemeColor;
  motifs: Motif[];
};

const SLIDES: Slide[] = [
  {
    icon: 'sparkles',
    eyebrow: 'Welcome to storr',
    title: 'Track what you own.',
    body: 'Snap it once. storr keeps the receipt, warranty and details together.',
    tint: 'primaryTint',
    fg: 'primary',
    motifs: [
      { icon: 'camera', fg: 'primary', tint: 'primaryTint', pos: { top: 24, left: 18 }, depth: 0.38, rotate: -10 },
      { icon: 'pricetags', fg: 'amber', tint: 'amberTint', pos: { top: 54, right: 20 }, depth: -0.28, rotate: 9 },
      { icon: 'receipt', fg: 'coral', tint: 'coralTint', pos: { bottom: 30, left: 40 }, depth: 0.22, rotate: 7 },
    ],
  },
  {
    icon: 'shield-checkmark',
    eyebrow: 'Stay covered',
    title: 'Never miss a warranty.',
    body: 'Get a nudge before coverage lapses, so repairs and replacements stay free.',
    tint: 'amberTint',
    fg: 'amber',
    motifs: [
      { icon: 'notifications', fg: 'amber', tint: 'amberTint', pos: { top: 26, right: 22 }, depth: 0.36, rotate: 8 },
      { icon: 'calendar', fg: 'primary', tint: 'primaryTint', pos: { top: 50, left: 18 }, depth: -0.26, rotate: -9 },
      { icon: 'time', fg: 'coral', tint: 'coralTint', pos: { bottom: 32, right: 40 }, depth: 0.2, rotate: -6 },
    ],
  },
  {
    icon: 'albums',
    eyebrow: 'All in one place',
    title: 'Everything, organised.',
    body: 'Every receipt, price and document, searchable and always to hand.',
    tint: 'coralTint',
    fg: 'coral',
    motifs: [
      { icon: 'search', fg: 'coral', tint: 'coralTint', pos: { top: 24, left: 20 }, depth: 0.37, rotate: -8 },
      { icon: 'folder', fg: 'primary', tint: 'primaryTint', pos: { top: 52, right: 18 }, depth: -0.27, rotate: 10 },
      { icon: 'grid', fg: 'amber', tint: 'amberTint', pos: { bottom: 30, left: 44 }, depth: 0.21, rotate: 6 },
    ],
  },
];

const CHIP = 58;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * The primary action, rendered as green Liquid Glass on iOS 26 (interactive
 * glass that refracts what's behind it, tinted with the brand green). Everywhere
 * else it falls back to the solid {@link AppButton}. Springs on press like every
 * other button.
 */
function ContinueButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  if (!isLiquidGlassAvailable()) {
    return <AppButton label={label} icon="arrow-forward" iconPosition="right" onPress={onPress} />;
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPressIn={() => scale.set(withSpring(0.97, Spring.press))}
      onPressOut={() => scale.set(withSpring(1, Spring.press))}
      onPress={onPress}
      style={[styles.glassButtonWrap, style]}>
      <GlassView
        glassEffectStyle="regular"
        isInteractive
        tintColor={theme.primary}
        style={styles.glassButton}>
        <ThemedText style={[styles.glassLabel, { color: theme.onPrimary }]}>{label}</ThemedText>
        <Icon name="arrow-forward" size={IconSize.md} color={theme.onPrimary} />
      </GlassView>
    </AnimatedPressable>
  );
}

/** One floating motif card. Drifts horizontally with the swipe at its own depth. */
function FloatingMotif({
  motif,
  index,
  x,
  width,
  reduced,
}: {
  motif: Motif;
  index: number;
  x: SharedValue<number>;
  width: number;
  reduced: boolean;
}) {
  const theme = useTheme();
  const style = useAnimatedStyle(() => {
    const offset = x.get() + index * width;
    return {
      transform: [
        { translateX: reduced ? 0 : offset * motif.depth },
        { rotate: `${motif.rotate}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.motif,
        motif.pos,
        { backgroundColor: theme.card, borderColor: theme.border },
        Elevation.soft,
        style,
      ]}>
      <Icon name={motif.icon} size={26} color={theme[motif.fg]} />
    </Animated.View>
  );
}

/** The first page: the interactive signpost hero (tap it for a gust), which fills
 *  whatever height the headline and copy below it leave free. */
function HeroSlide({ width }: { width: number }) {
  return (
    <View style={[styles.slide, { width }]}>
      <View style={styles.heroSlide}>
        <GustSignpostHero showChrome={false} />
        <View style={styles.heroCopy}>
          <ThemedText type="hero" style={styles.title}>
            Your stuff, remembered.
          </ThemedText>
          <ThemedText type="subtitle" themeColor="textSecondary" style={styles.body}>
            Snap it once. storr keeps the receipt, warranty and details together.
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

/**
 * One page. The illustration stage drifts faster than the text (parallax depth),
 * and both fade + shrink as the page leaves centre. The page clips its own
 * contents, so neighbours never peek in. `reduced` turns parallax off.
 */
function OnboardingSlide({
  slide,
  index,
  x,
  width,
  reduced,
}: {
  slide: Slide;
  index: number;
  x: SharedValue<number>;
  width: number;
  reduced: boolean;
}) {
  const theme = useTheme();
  const stageH = Math.min(width * 0.66, 300);
  const core = stageH * 0.46;

  const heroStyle = useAnimatedStyle(() => {
    const offset = x.get() + index * width;
    const progress = Math.min(Math.abs(offset) / width, 1);
    return {
      opacity: 1 - progress * 0.5,
      transform: [{ translateX: reduced ? 0 : -offset * 0.14 }, { scale: 1 - progress * 0.06 }],
    };
  });

  const textStyle = useAnimatedStyle(() => {
    const offset = x.get() + index * width;
    const progress = Math.min(Math.abs(offset) / width, 1);
    return {
      opacity: 1 - progress * 0.6,
      transform: [{ translateX: reduced ? 0 : -offset * 0.05 }],
    };
  });

  return (
    <View style={[styles.slide, { width }]}>
      <View style={styles.slideInner}>
        {/* The big illustration stage */}
        <Animated.View style={[styles.stage, { height: stageH, backgroundColor: theme[slide.tint] }, heroStyle]}>
          <LinearGradient
            colors={[theme.heroOverlay, Mask.transparent]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {/* Focal glyph on frosted glass */}
          <GlassCard
            padding="none"
            radius="pill"
            tintColor={theme[slide.tint]}
            style={[
              styles.core,
              { width: core, height: core, borderRadius: core / 2, backgroundColor: theme.card },
            ]}>
            <Icon name={slide.icon} size={core * 0.46} color={theme[slide.fg]} />
          </GlassCard>

          {slide.motifs.map((motif) => (
            <FloatingMotif
              key={motif.icon}
              motif={motif}
              index={index}
              x={x}
              width={width}
              reduced={reduced}
            />
          ))}
        </Animated.View>

        {/* The words */}
        <Animated.View style={[styles.copy, textStyle]}>
          <View style={[styles.eyebrow, { backgroundColor: theme[slide.tint] }]}>
            <ThemedText type="label" style={{ color: theme[slide.fg] }}>
              {slide.eyebrow}
            </ThemedText>
          </View>
          <ThemedText type="hero" style={styles.title}>
            {slide.title}
          </ThemedText>
          <ThemedText type="subtitle" themeColor="textSecondary" style={styles.body}>
            {slide.body}
          </ThemedText>
        </Animated.View>
      </View>
    </View>
  );
}

export default function Onboarding() {
  const theme = useTheme();
  const { completeOnboarding } = useAuth();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const isLast = index === SLIDES.length - 1;

  const minX = -(SLIDES.length - 1) * width;

  // Horizontal offset of the whole track. 0 = first page, `minX` = last page.
  const x = useSharedValue(0);
  // Track position when a drag starts, so the drag resumes from the live value.
  const dragStart = useSharedValue(0);

  const goTo = (page: number) => {
    x.set(withSpring(-page * width, Spring.default));
    setIndex(page);
  };

  const leaveOnboarding = async (to: '/sign-in' | '/sign-up') => {
    router.replace(to);
    await completeOnboarding();
  };

  const onContinue = () => {
    if (isLast) {
      leaveOnboarding('/sign-up');
      return;
    }
    goTo(index + 1);
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-16, 16])
    .onBegin(() => {
      dragStart.set(x.get());
    })
    .onUpdate((event) => {
      const raw = dragStart.get() + event.translationX;
      if (raw > 0) x.set(rubberband(raw, width));
      else if (raw < minX) x.set(minX + rubberband(raw - minX, width));
      else x.set(raw);
    })
    .onEnd((event) => {
      const projected = x.get() + project(event.velocityX);
      let page = Math.round(-projected / width);
      if (page < 0) page = 0;
      if (page > SLIDES.length - 1) page = SLIDES.length - 1;
      x.set(withSpring(-page * width, { ...Spring.momentum, velocity: event.velocityX }));
      runOnJS(setIndex)(page);
    });

  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }));

  return (
    <ThemedView style={styles.root}>
      <GestureHandlerRootView style={styles.fill}>
        <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
          <View style={styles.top}>
            <Pressable
              accessibilityRole="button"
              onPress={() => leaveOnboarding('/sign-in')}
              hitSlop={8}>
              <ThemedText type="link" themeColor="textSecondary">
                Skip
              </ThemedText>
            </Pressable>
          </View>

          <GestureDetector gesture={pan}>
            <Animated.View style={[styles.track, { width: width * SLIDES.length }, trackStyle]}>
              {SLIDES.map((slide, i) =>
                i === 0 ? (
                  <HeroSlide key={slide.title} width={width} />
                ) : (
                  <OnboardingSlide
                    key={slide.title}
                    slide={slide}
                    index={i}
                    x={x}
                    width={width}
                    reduced={reduced}
                  />
                ),
              )}
            </Animated.View>
          </GestureDetector>

          <View style={styles.footerWrap}>
            <View style={styles.footerInner}>
              <View style={styles.dots}>
                {SLIDES.map((slide, dotIndex) => (
                  <View
                    key={slide.title}
                    style={[
                      styles.dot,
                      { backgroundColor: dotIndex === index ? theme.primary : theme.borderStrong },
                      dotIndex === index && styles.dotActive,
                    ]}
                  />
                ))}
              </View>
              <ContinueButton label={isLast ? 'Get started' : 'Continue'} onPress={onContinue} />
            </View>
          </View>
        </SafeAreaView>
      </GestureHandlerRootView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  fill: {
    flex: 1,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Layout.screenPadding,
    paddingVertical: Spacing.md,
    zIndex: 1,
  },
  track: {
    flex: 1,
    flexDirection: 'row',
  },
  slide: {
    flex: 1,
    paddingHorizontal: Layout.screenPadding,
    paddingVertical: Spacing.sm,
    // Clip so the neighbouring page never peeks in.
    overflow: 'hidden',
  },
  slideInner: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    justifyContent: 'center',
    gap: Spacing.xl,
  },
  heroSlide: {
    flex: 1,
  },
  heroCopy: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    marginTop: Spacing.lg,
  },
  stage: {
    width: '100%',
    // Prefers `stageH`, but shrinks when vertical space is tight so the text
    // below it is never clipped.
    flexShrink: 1,
    minHeight: 150,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  core: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  motif: {
    position: 'absolute',
    width: CHIP,
    height: CHIP,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  eyebrow: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  // Shared by every slide, so all the copy is centred the same way.
  title: {
    textAlign: 'center',
  },
  body: {
    textAlign: 'center',
    maxWidth: 360,
  },
  footerWrap: {
    paddingHorizontal: Layout.screenPadding,
    paddingBottom: Spacing.md,
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: Spacing.lg,
  },
  dots: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
    // Carousel dots sit to the right, above the button.
    alignSelf: 'flex-end',
  },
  glassButtonWrap: {
    width: '100%',
  },
  glassButton: {
    width: '100%',
    height: 54,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  glassLabel: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: 16,
    lineHeight: 20,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: Radius.pill,
  },
  dotActive: {
    width: 22,
  },
});
