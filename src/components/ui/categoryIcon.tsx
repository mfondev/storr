import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Colors, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Category } from '@/utils/types';

// Re-exported so existing callers can keep importing it from here.
export type { Category };

type CategoryIconProps = {
  category: Category;
  /** Override the glyph (e.g. a specific product) while keeping the category tone. */
  icon?: IconName;
  /** The item's photo (data URI / URL). When set, it replaces the category glyph. */
  imageUrl?: string | null;
  size?: number;
};

const glyphs: Record<Category, IconName> = {
  ELECTRONICS: 'laptop-outline',
  HOME: 'home-outline',
  WORK: 'briefcase-outline',
  FOOD: 'fast-food-outline',
  PERSONAL_CARE: 'sparkles-outline',
  VEHICLE: 'car-outline',
  CLOTHING: 'shirt-outline',
  OTHER: 'cube-outline',
};

/** The outline glyph used for a category (e.g. for a large hero icon). */
export function glyphForCategory(category: Category): IconName {
  return glyphs[category];
}

type Palette = (typeof Colors)['light'] | (typeof Colors)['dark'];

/** The background tint and foreground colour a category is drawn in. */
export function categoryTone(theme: Palette, category: Category): { bg: string; fg: string } {
  const tone: Record<Category, { bg: string; fg: string }> = {
    ELECTRONICS: { bg: theme.primaryTint, fg: theme.primary },
    HOME: { bg: theme.amberTint, fg: theme.amber },
    WORK: { bg: theme.backgroundSelected, fg: theme.primaryStrong },
    FOOD: { bg: theme.coralTint, fg: theme.coral },
    PERSONAL_CARE: { bg: theme.primaryTint, fg: theme.primaryStrong },
    VEHICLE: { bg: theme.backgroundSelected, fg: theme.primaryStrong },
    CLOTHING: { bg: theme.amberTint, fg: theme.amber },
    OTHER: { bg: theme.backgroundElement, fg: theme.textSecondary },
  };
  return tone[category];
}

/** Rounded-square thumbnail: the item's photo, or a category-toned glyph. */
export function CategoryIcon({ category, icon, imageUrl, size = 48 }: CategoryIconProps) {
  const theme = useTheme();
  const radius = size >= 56 ? Radius.md : Radius.sm;

  // A real photo wins over the category glyph.
  if (imageUrl) {
    return (
      <Image
        source={{ uri: imageUrl }}
        style={[styles.box, { width: size, height: size, borderRadius: radius }]}
        contentFit="cover"
      />
    );
  }

  const { bg, fg } = categoryTone(theme, category);

  return (
    <View
      style={[
        styles.box,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: bg,
        },
      ]}>
      <Icon name={icon ?? glyphs[category]} size={Math.round(size * 0.46)} color={fg} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
