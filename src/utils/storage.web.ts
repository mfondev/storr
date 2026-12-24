/**
 * Web counterpart of storage.ts. SecureStore has no web version, so small,
 * non-secret values go in localStorage. Never save the session token here: any
 * script on the page could read it. The backend's httpOnly cookie holds it.
 */
export const usesCookieSession: boolean = true;

/** localStorage, or null while pages are pre-rendered on the server. */
function browserStorage(): Storage | null {
  return typeof window === 'undefined' ? null : window.localStorage;
}

/** Read a saved value; null when nothing is stored under `key`. */
export async function getStored(key: string): Promise<string | null> {
  return browserStorage()?.getItem(key) ?? null;
}

/**
 * Save a value in this browser.
 * @throws When the browser's storage is full or blocked.
 */
export async function setStored(key: string, value: string): Promise<void> {
  browserStorage()?.setItem(key, value);
}

/** Remove a saved value. Does nothing when there is none. */
export async function deleteStored(key: string): Promise<void> {
  browserStorage()?.removeItem(key);
}
