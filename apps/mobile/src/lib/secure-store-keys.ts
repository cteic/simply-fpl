import { theme as themeFeature } from '@simplyfpl/features';
import { LOCALE_STORAGE_KEY } from '@simplyfpl/i18n';

const SECURE_STORE_KEY_PATTERN = /^[\w.-]+$/;

/**
 * expo-secure-store only accepts keys made of letters, digits, ".", "-" and
 * "_". The shared storage keys use a "simplyfpl:" prefix, which SecureStore
 * rejects, so every read and write failed and the choice was lost.
 */
export function toSecureStoreKey(key: string): string {
  return key.replace(/[^\w.-]/g, '_');
}

export function isValidSecureStoreKey(key: string): boolean {
  return SECURE_STORE_KEY_PATTERN.test(key);
}

export const THEME_SECURE_STORE_KEY = toSecureStoreKey(themeFeature.THEME_STORAGE_KEY);
export const LOCALE_SECURE_STORE_KEY = toSecureStoreKey(LOCALE_STORAGE_KEY);
