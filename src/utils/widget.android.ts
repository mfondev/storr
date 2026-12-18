import type { Item } from '@/utils/types';

// Android widgets aren't enabled for storr. This no-op keeps Android from
// bundling the iOS-only SwiftUI widget module (@expo/ui/swift-ui).
export function syncLapseWidget(_items: Item[]): void {}
