import { useRef, type ComponentRef, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { IconSize, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { warning as hapticWarning } from '@/utils/haptics';

type SwipeableRowProps = {
  children: ReactNode;
  /** Called once the user confirms the delete. */
  onDelete: () => void;
  /** Item name, shown in the confirm dialog. */
  itemLabel?: string;
};

/**
 * Wraps a row so it can be swiped left to reveal a Delete action. Deleting asks
 * for confirmation first (a swipe is easy to trigger by accident); cancelling
 * springs the row shut again. Core gesture-handler's `ReanimatedSwipeable` does
 * the dragging — we only supply the action and the confirm.
 */
export function SwipeableRow({ children, onDelete, itemLabel }: SwipeableRowProps) {
  const theme = useTheme();
  const ref = useRef<ComponentRef<typeof ReanimatedSwipeable>>(null);

  const confirmDelete = () => {
    hapticWarning();
    Alert.alert(
      'Delete item',
      itemLabel
        ? `Remove "${itemLabel}" from your storr? This can't be undone.`
        : "Remove this item? This can't be undone.",
      [
        { text: 'Cancel', style: 'cancel', onPress: () => ref.current?.close() },
        { text: 'Delete', style: 'destructive', onPress: onDelete },
      ],
    );
  };

  const renderRightActions = () => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Delete item"
      onPress={confirmDelete}
      style={[styles.action, { backgroundColor: theme.coral }]}>
      <Icon name="trash-outline" size={IconSize.md} color={theme.textInverse} />
      <ThemedText type="smallBold" style={{ color: theme.textInverse }}>
        Delete
      </ThemedText>
    </Pressable>
  );

  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={renderRightActions}
      // The row must be opaque, or the Delete action behind it shows through at
      // rest instead of staying hidden until the row is swiped open.
      childrenContainerStyle={{ backgroundColor: theme.card }}>
      {children}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  action: {
    width: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xxs,
  },
});
