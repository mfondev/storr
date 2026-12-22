import { Image } from 'expo-image';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/iconButton';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ReceiptViewerProps = {
  /** The receipt to show. The viewer is open whenever this is set. */
  uri: string | null;
  onClose: () => void;
};

/**
 * A full-screen view of a receipt photo, fitted to the screen. On iOS you can
 * pinch to zoom in on the small print (the ScrollView's native zoom).
 */
export function ReceiptViewer({ uri, onClose }: ReceiptViewerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  return (
    <Modal visible={uri != null} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <ScrollView
          maximumZoomScale={4}
          minimumZoomScale={1}
          bouncesZoom
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}>
          {uri ? (
            <Image
              source={{ uri }}
              style={{ width, height }}
              contentFit="contain"
              accessibilityLabel="Receipt"
            />
          ) : null}
        </ScrollView>
        <IconButton
          icon="close"
          accessibilityLabel="Close receipt"
          onPress={onClose}
          style={[styles.close, { top: insets.top + Spacing.sm }]}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  close: {
    position: 'absolute',
    right: Spacing.lg,
  },
});
