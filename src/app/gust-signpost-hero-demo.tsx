import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import GustSignpostHero from '@/components/ui/gust-signpost-hero';
import { useTheme } from '@/hooks/use-theme';

/** Standalone demo screen for the signpost hero. Route: /gust-signpost-hero-demo */
export default function GustSignpostHeroDemo() {
  const theme = useTheme();
  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: theme.background }]}>
      <GustSignpostHero height={440} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
  },
});
