import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type AvatarProps = {
  name: string;
  size?: number;
  /** A profile photo (data URI or URL). Falls back to initials when absent. */
  uri?: string | null;
};

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

export function Avatar({ name, size = 40, uri }: AvatarProps) {
  const theme = useTheme();

  // A set photo wins over the initials placeholder.
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={[styles.circle, { width: size, height: size }]}
        contentFit="cover"
      />
    );
  }

  return (
    <LinearGradient
      colors={[theme.heroStart, theme.heroEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.circle, { width: size, height: size }]}>
      <ThemedText
        style={{ fontFamily: Fonts.displayMedium, fontSize: size * 0.38, color: theme.onPrimary }}>
        {initialsOf(name)}
      </ThemedText>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  circle: {
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
