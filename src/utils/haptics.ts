import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Thin wrapper over expo-haptics so screens call one named helper per feel.
 * Haptics are a native-only courtesy: on web (and if the OS has none) every
 * call is a silent no-op, so callers never need their own platform guard, and
 * a rejected promise is swallowed rather than surfaced to the user.
 */

const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

async function run(fire: () => Promise<void>): Promise<void> {
  if (!enabled) return;
  try {
    await fire();
  } catch {
    // Device without a haptic engine — ignore.
  }
}

/** A soft tick for a light tap: navigating, opening a card. */
export function tapLight(): void {
  void run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

/** A firmer tap for a committing press: primary buttons. */
export function tapMedium(): void {
  void run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
}

/** The selection tick for moving between options: filter chips, segments. */
export function selection(): void {
  void run(() => Haptics.selectionAsync());
}

/** A positive double-pulse for a completed action: item saved. */
export function success(): void {
  void run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}

/** A cautionary pulse for a blocked action: failed validation. */
export function warning(): void {
  void run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
}

/** A sharp pulse for a failure: a save that threw. */
export function error(): void {
  void run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
}
