import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { Spring, project, rubberband } from '@/constants/motion';
import { useTheme } from '@/hooks/use-theme';

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Heading shown above the content. */
  title?: string;
  children: ReactNode;
};

/**
 * A bottom sheet that behaves like a physical surface: it rises on a spring,
 * tracks the finger 1:1 when dragged, rubber-bands if pulled up past open, and
 * on release projects its momentum — a flick down throws it closed, a small
 * drag settles it back. The gesture reads the *live* position, so it can be
 * grabbed and reversed mid-animation. Reduced Motion resolves every spring
 * instantly (via the shared Spring presets).
 *
 * It uses Reanimated shared values + a Pan gesture rather than Reanimated's
 * entering/exiting animations, because those don't run inside a Modal (the Modal
 * is a separate native view tree). For the same reason the gestures need their
 * own GestureHandlerRootView inside the Modal.
 */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  // 0 = fully open; `height` = fully off the bottom edge.
  const translateY = useSharedValue(height);
  // The sheet's position when a drag begins, so dragging resumes from the live
  // value instead of snapping — this is what makes it interruptible.
  const dragStart = useSharedValue(0);

  // This component stays mounted while the sheet is closed, so every open has to
  // spring it up, and every close has to park it off-screen for the next open.
  useEffect(() => {
    translateY.set(visible ? withSpring(0, Spring.sheet) : height);
  }, [visible, height, translateY]);

  // Animate down and then tell the parent to hide us (backdrop tap / back button).
  const close = () => {
    translateY.set(
      withTiming(height, { duration: 220, reduceMotion: ReduceMotion.System }, (finished) => {
        'worklet';
        if (finished) runOnJS(onClose)();
      }),
    );
  };

  const pan = Gesture.Pan()
    // Only claim vertical drags past a small threshold, so taps on the content
    // (options, buttons) still go through.
    .activeOffsetY([-8, 8])
    .failOffsetX([-16, 16])
    .onBegin(() => {
      dragStart.set(translateY.get());
    })
    .onUpdate((event) => {
      const next = dragStart.get() + event.translationY;
      // Down (positive) tracks 1:1; up past the open edge meets rubber-band resistance.
      translateY.set(next < 0 ? rubberband(next, height) : next);
    })
    .onEnd((event) => {
      // Where the flick is *going*, not where the finger let go.
      const projected = translateY.get() + project(event.velocityY);
      if (projected > height * 0.25) {
        translateY.set(
          withSpring(height, { ...Spring.momentum, velocity: event.velocityY }, (finished) => {
            if (finished) runOnJS(onClose)();
          }),
        );
      } else {
        // Settle back open, carrying the release velocity so there's no seam.
        translateY.set(withSpring(0, { ...Spring.sheet, velocity: event.velocityY }));
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(Math.max(translateY.get() / height, 0), 1),
  }));

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <GestureHandlerRootView style={styles.root}>
        {/* Backdrop fades with the sheet's position; a tap anywhere outside closes. */}
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          <Pressable
            accessibilityLabel="Dismiss"
            onPress={close}
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
          />
        </Animated.View>

        <GestureDetector gesture={pan}>
          <Animated.View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
                paddingBottom: insets.bottom + Spacing.xl,
              },
              sheetStyle,
            ]}>
            <View style={[styles.grabber, { backgroundColor: theme.borderStrong }]} />
            {title && (
              <ThemedText type="heading" style={styles.title}>
                {title}
              </ThemedText>
            )}
            {children}
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: Radius.pill,
    marginBottom: Spacing.lg,
  },
  title: {
    marginBottom: Spacing.md,
  },
});
