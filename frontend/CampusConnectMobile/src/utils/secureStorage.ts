import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Keys we use across the app
export const TOKEN_KEYS = ['@jwt_access', '@jwt_refresh', '@auth_token'] as const;

// Map logical keys (which may include a leading '@' for AsyncStorage convention)
// to SecureStore-compatible keys. SecureStore keys must be alphanumeric or
// contain only '.', '-', and '_', and must not be empty. Leading '@' is invalid
// for SecureStore, so we strip exactly one leading '@' when talking to SecureStore.
function toSecureStoreKey(key: string): string {
  if (typeof key !== 'string' || key.length === 0) return key;
  // Remove a single leading '@' if present
  const mapped = key.startsWith('@') ? key.slice(1) : key;
  return mapped;
}

export const SecureKV = {
  async get(key: string): Promise<string | null> {
    try {
      const secureKey = toSecureStoreKey(key);
      const value = await SecureStore.getItemAsync(secureKey);
      if (__DEV__) console.log(`[SecureKV][GET] ${key}:`, value ? `EXISTS (len=${value.length})` : 'NULL');
      return value;
    } catch (e) {
      console.error(`[SecureKV][GET][ERROR] ${key}:`, e);
      return null;
    }
  },
  async set(key: string, value: string | null): Promise<void> {
    try {
      const secureKey = toSecureStoreKey(key);
      if (value == null) {
        await SecureStore.deleteItemAsync(secureKey);
        if (__DEV__) console.log(`[SecureKV][DELETE] ${key}`);
        return;
      }
      // Write with retry logic
      let attempts = 0;
      const maxAttempts = 3;
      while (attempts < maxAttempts) {
        try {
          await SecureStore.setItemAsync(secureKey, value);
          if (__DEV__) console.log(`[SecureKV][SET] ${key}: SUCCESS on attempt ${attempts + 1} (len=${value.length})`);
          // Verify write succeeded
          const verify = await SecureStore.getItemAsync(secureKey);
          if (verify === value) {
            return; // Success
          }
          console.warn(`[SecureKV][SET] Verification mismatch for ${key}, retrying...`);
          attempts++;
          await new Promise(r => setTimeout(r, 100));
        } catch (writeError) {
          console.error(`[SecureKV][SET][ERROR] Attempt ${attempts + 1} failed for ${key}:`, writeError);
          attempts++;
          if (attempts >= maxAttempts) throw writeError;
          await new Promise(r => setTimeout(r, 100));
        }
      }
      throw new Error(`Failed to write ${key} after ${maxAttempts} attempts`);
    } catch (e) {
      console.error(`[SecureKV][SET][FATAL] ${key}:`, e);
      throw e;
    }
  },
  async delete(key: string): Promise<void> {
    try {
      const secureKey = toSecureStoreKey(key);
      await SecureStore.deleteItemAsync(secureKey);
      if (__DEV__) console.log(`[SecureKV][DELETE] ${key}: SUCCESS`);
    } catch (e) {
      console.error(`[SecureKV][DELETE][ERROR] ${key}:`, e);
    }
  }
};

// Serialized, idempotent migration from AsyncStorage -> SecureStore
let migrating = false;
let migratePromise: Promise<void> | null = null;
export async function migrateTokensToSecureStore(): Promise<void> {
  if (migrating && migratePromise) {
    return migratePromise; // ensure single-flight
  }
  migrating = true;
  migratePromise = (async () => {
    try {
      for (const key of TOKEN_KEYS) {
        // If already in SecureStore, skip
        const secureVal = await SecureKV.get(key);
        if (secureVal) {
          continue;
        }
        // Otherwise, try legacy store
        let legacyVal: string | null = null;
        try { legacyVal = await AsyncStorage.getItem(key); } catch {}
        if (!legacyVal) {
          continue; // nothing to migrate for this key
        }
        // Write to SecureStore and verify
        await SecureKV.set(key, legacyVal);
        const verify = await SecureKV.get(key);
        if (verify === legacyVal) {
          // Only remove legacy if verification succeeded
          try { await AsyncStorage.removeItem(key); } catch {}
        } else {
          if (__DEV__) console.warn(`[migrateTokens] Verification failed for ${key}, keeping legacy value`);
        }
      }
    } catch (e) {
      if (__DEV__) console.warn('[migrateTokens] migration error (best-effort):', e);
    } finally {
      migrating = false;
    }
  })();
  return migratePromise;
}
