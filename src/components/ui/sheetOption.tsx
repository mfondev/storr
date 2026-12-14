import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { IconSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { selection } from '@/utils/haptics';

type SheetOptionProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

/**
 * A single selectable row inside a `Sheet`: a label that turns to the brand
 * colour with a trailing checkmark when chosen, and a selection haptic on tap.
 * Used for both the status filter and the sort options.
 */
export function SheetOption({ label, selected, onPress }: SheetOptionProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        selection();
        onPress();
      }}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: theme.backgroundElement, borderRadius: Radius.sm },
      ]}>
      <ThemedText type="bodyMedium" themeColor={selected ? 'primary' : 'text'}>
        {label}
      </ThemedText>
      {selected && <Icon name="checkmark" size={IconSize.md} color={theme.primary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
  },
});
