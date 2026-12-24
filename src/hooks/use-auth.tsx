import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { getCurrentUser, logoutUser, SessionExpiredError } from '@/utils/auth';
import { deleteStored, getStored, setStored, usesCookieSession } from '@/utils/storage';
import type { AuthUser } from '@/utils/types';

const TOKEN_KEY = 'token';
const USER_KEY = 'user';
const ONBOARDED_KEY = 'hasOnboarded';
// Web only: set at sign-out, so a cookie the backend couldn't clear (offline)
// doesn't sign the user back in on the next load.
const SIGNED_OUT_KEY = 'signedOut';

/**
 * Keep a copy of the user for offline launches. Best-effort: a device can refuse
 * a large value (such as a photo), and that must not stop someone signing in.
 */
async function cacheUser(user: AuthUser): Promise<void> {
  await setStored(USER_KEY, JSON.stringify(user)).catch(() => {});
}

/** Whether there may be a session to restore: a stored token, or on web a cookie. */
async function mayHaveSession(): Promise<boolean> {
  if (!usesCookieSession) return Boolean(await getStored(TOKEN_KEY).catch(() => null));
  const signedOut = await getStored(SIGNED_OUT_KEY).catch(() => null);
  if (signedOut !== 'true') return true;
  // They signed out while the backend was unreachable: finish the job now.
  await logoutUser().catch(() => {});
  return false;
}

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
      const seen = await getStored(ONBOARDED_KEY).catch(() => null);
      setHasOnboarded(seen === 'true');
    })();
  }, []);

  const completeOnboarding = useCallback(async () => {
    await setStored(ONBOARDED_KEY, 'true');
    setHasOnboarded(true);
  }, []);

  const signOutLocally = useCallback(async () => {
    await deleteStored(TOKEN_KEY);
    await deleteStored(USER_KEY);
    setUser(null);
    setIsLoggedIn(false);
  }, []);

  /** Sign out here, and on web also ask the backend to clear the session cookie. */
  const signOut = useCallback(async () => {
    if (usesCookieSession) {
      await setStored(SIGNED_OUT_KEY, 'true').catch(() => {});
      await logoutUser().catch(() => {});
    }
    await signOutLocally();
  }, [signOutLocally]);

  // Stable across renders (it only depends on signOutLocally), so screens can
  // call it from an effect without re-running on every user change.
  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const fresh = await getCurrentUser();
      await cacheUser(fresh);
      setUser(fresh);
      return fresh;
    } catch (error) {
      if (error instanceof SessionExpiredError) await signOutLocally();
      return null;
    }
  }, [signOutLocally]);

  useEffect(() => {
    (async () => {
      if (!(await mayHaveSession())) {
        setIsLoggedIn(false);
        return;
      }

      // A stored token means they've been here before. A web visitor may be new,
      // so there it waits until the backend confirms the session.
      if (!usesCookieSession) await completeOnboarding();

      try {
        const fresh = await getCurrentUser();
        await completeOnboarding();
        setUser(fresh);
        await cacheUser(fresh);
        setIsLoggedIn(true);
      } catch (error) {
        if (error instanceof SessionExpiredError) {
          // Token rejected — the session is over, send them to sign in.
          await signOutLocally();
          return;
        }
        // Offline / backend unreachable: keep a stored user if we have one,
        // otherwise treat as signed out (never a half-logged-in state).
        const storedUser = await getStored(USER_KEY).catch(() => null);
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
        if (usesCookieSession) await deleteStored(SIGNED_OUT_KEY);
        else await setStored(TOKEN_KEY, token);
        await cacheUser(nextUser);
        // Signing in means onboarding is behind them.
        await completeOnboarding();
        setUser(nextUser);
        setIsLoggedIn(true);
      },
      signOut,
      completeOnboarding,
      updateUser: async (nextUser: AuthUser) => {
        await cacheUser(nextUser);
        setUser(nextUser);
      },
      refreshUser,
    }),
    [isLoggedIn, user, hasOnboarded, signOut, completeOnboarding, refreshUser],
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
