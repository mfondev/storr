import * as SecureStore from 'expo-secure-store';

/**
 * True when the browser holds the session in the backend's httpOnly cookie, so
 * the app must not store the token itself. False on phones, which keep the token
 * in secure storage and send it as a header.
 */
export const usesCookieSession: boolean = false;

/** Read a saved value; null when nothing is stored under `key`. */
export async function getStored(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key);
}

/**
 * Save a value on the device, encrypted.
 * @throws When the platform refuses it, which can happen with large values.
 */
export async function setStored(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value);
}

/** Remove a saved value. Does nothing when there is none. */
export async function deleteStored(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}
