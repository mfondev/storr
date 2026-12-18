import type { Item } from '@/utils/types';

// Web has no home-screen widget. This no-op keeps web from bundling the
// iOS-only SwiftUI widget module (@expo/ui/swift-ui + expo-widgets).
export function syncLapseWidget(_items: Item[]): void {}
