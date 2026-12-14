import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Heading shown above the content. */
  title?: string;
  children: ReactNode;
};

/**
 * A bottom sheet: a dimmed backdrop you tap to dismiss, and a card that rises
 * from the bottom edge. The Modal's native "fade" handles the backdrop and the
 * exit; a core-Animated translate adds the upward slide on open. It uses core
 * Animated rather than Reanimated because Reanimated's entering/exiting
 * animations don't run inside a Modal (the Modal renders in a separate native
 * view tree). The animated value is held in lazy state so it's created once and
 * never read as a ref during render. Content is supplied by the caller — the
 * sheet only owns the frame, backdrop and safe-area inset.
 */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  // Lazy initialiser runs once; the value is stable across renders.
  const [rise] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;
    rise.setValue(0);
    Animated.timing(rise, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, rise]);

  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [360, 0] });

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {/* Backdrop fills the screen; a tap anywhere outside the card closes. */}
        <Pressable
          accessibilityLabel="Dismiss"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
        />
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
              paddingBottom: insets.bottom + Spacing.xl,
              transform: [{ translateY }],
            },
          ]}>
          <View style={[styles.grabber, { backgroundColor: theme.borderStrong }]} />
          {title && (
            <ThemedText type="heading" style={styles.title}>
              {title}
            </ThemedText>
          )}
          {children}
        </Animated.View>
      </View>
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
