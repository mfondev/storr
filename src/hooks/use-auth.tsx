import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { getCurrentUser, SessionExpiredError } from '@/utils/auth';
import type { AuthUser } from '@/utils/types';

const TOKEN_KEY = 'token';
const USER_KEY = 'user';
const ONBOARDED_KEY = 'hasOnboarded';

type AuthState = {
  isLoggedIn: boolean | null;
  user: AuthUser | null;
  hasOnboarded: boolean | null;
  signIn: (token: string, user: AuthUser) => Promise<void>;
  signOut: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  /** Replace the stored user after a profile edit (keeps the same session). */
  updateUser: (user: AuthUser) => Promise<void>;
  /** Re-read the user from the backend, e.g. to pick up a new plan after checkout. */
  refreshUser: () => Promise<AuthUser | null>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [hasOnboarded, setHasOnboarded] = useState<boolean | null>(null);

  // Read the "seen onboarding" flag once at launch.
  useEffect(() => {
    (async () => {
      const seen = await SecureStore.getItemAsync(ONBOARDED_KEY).catch(() => null);
      setHasOnboarded(seen === 'true');
    })();
  }, []);

  const completeOnboarding = useCallback(async () => {
    await SecureStore.setItemAsync(ONBOARDED_KEY, 'true');
    setHasOnboarded(true);
  }, []);

  const signOutLocally = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
    setUser(null);
    setIsLoggedIn(false);
  }, []);

  // Stable across renders (it only depends on signOutLocally), so screens can
  // call it from an effect without re-running on every user change.
  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const fresh = await getCurrentUser();
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(fresh));
      setUser(fresh);
      return fresh;
    } catch (error) {
      if (error instanceof SessionExpiredError) await signOutLocally();
      return null;
    }
  }, [signOutLocally]);

  useEffect(() => {
    (async () => {
      const token = await SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
      if (!token) {
        setIsLoggedIn(false);
        return;
      }

      await completeOnboarding();

      try {
        const fresh = await getCurrentUser();
        setUser(fresh);
        await SecureStore.setItemAsync(USER_KEY, JSON.stringify(fresh));
        setIsLoggedIn(true);
      } catch (error) {
        if (error instanceof SessionExpiredError) {
          // Token rejected — the session is over, send them to sign in.
          await signOutLocally();
          return;
        }
        // Offline / backend unreachable: keep a stored user if we have one,
        // otherwise treat as signed out (never a half-logged-in state).
        const storedUser = await SecureStore.getItemAsync(USER_KEY).catch(() => null);
        if (storedUser) {
          setUser(JSON.parse(storedUser) as AuthUser);
          setIsLoggedIn(true);
        } else {
          await signOutLocally();
        }
      }
    })();
  }, [signOutLocally, completeOnboarding]);

  const value = useMemo<AuthState>(
    () => ({
      isLoggedIn,
      user,
      hasOnboarded,
      signIn: async (token: string, nextUser: AuthUser) => {
        await SecureStore.setItemAsync(TOKEN_KEY, token);
        await SecureStore.setItemAsync(USER_KEY, JSON.stringify(nextUser));
        // Signing in means onboarding is behind them.
        await completeOnboarding();
        setUser(nextUser);
        setIsLoggedIn(true);
      },
      signOut: signOutLocally,
      completeOnboarding,
      updateUser: async (nextUser: AuthUser) => {
        await SecureStore.setItemAsync(USER_KEY, JSON.stringify(nextUser));
        setUser(nextUser);
      },
      refreshUser,
    }),
    [isLoggedIn, user, hasOnboarded, signOutLocally, completeOnboarding, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

/** A friendly display name from the user: full name, else the email handle. */
export function displayNameOf(user: AuthUser | null): string {
  if (!user) return '';
  const full = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  if (full) return full;
  return user.email?.split('@')[0] ?? '';
}
