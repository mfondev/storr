import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Appearance, Platform, useColorScheme as useSystemColorScheme } from 'react-native';

import { getStored, setStored } from '@/utils/storage';

export type ThemePreference = 'light' | 'dark' | 'system';

const PREFERENCE_KEY = 'themePreference';

type ThemePreferenceState = {
  /** What the user chose: light, dark, or follow the system. */
  preference: ThemePreference;
  /** The scheme that actually applies right now (system resolved to light/dark). */
  colorScheme: 'light' | 'dark';
  setPreference: (next: ThemePreference) => void;
};

const ThemePreferenceContext = createContext<ThemePreferenceState | null>(null);

export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  // Load the saved preference once at launch.
  useEffect(() => {
    (async () => {
      const saved = await getStored(PREFERENCE_KEY).catch(() => null);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setPreferenceState(saved);
      }
    })();
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    setStored(PREFERENCE_KEY, next).catch(() => {});
  }, []);

  // Force the whole app's native interface style to match the choice. Without
  // this, native surfaces that read the OS trait directly — the iOS tab bar and
  // status bar — stay on the system scheme even when the app is set to Dark or
  // Light. 'auto' clears the override so 'system' follows the device again.
  // Web has no such native surfaces, and no setColorScheme to call.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
  }, [preference]);

  const colorScheme: 'light' | 'dark' =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo<ThemePreferenceState>(
    () => ({ preference, colorScheme, setPreference }),
    [preference, colorScheme, setPreference],
  );

  return (
    <ThemePreferenceContext.Provider value={value}>{children}</ThemePreferenceContext.Provider>
  );
}

export function useThemePreference(): ThemePreferenceState {
  const context = useContext(ThemePreferenceContext);
  if (!context) {
    throw new Error('useThemePreference must be used within a ThemePreferenceProvider');
  }
  return context;
}

/** The resolved scheme, or null when no provider is mounted (so hooks can fall back). */
export function useResolvedColorScheme(): 'light' | 'dark' | null {
  return useContext(ThemePreferenceContext)?.colorScheme ?? null;
}
