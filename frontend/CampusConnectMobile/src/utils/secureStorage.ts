import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// SecureStore keys (VALID: alphanumeric, '.', '-', '_')
export const SECURE_KEYS = {
  access: 'jwt_access',
  refresh: 'jwt_refresh',
  legacy: 'auth_token'
} as const;

// Legacy AsyncStorage keys kept for backward compatibility
export const LEGACY_ASYNC_KEYS = {
  access: '@jwt_access',
  refresh: '@jwt_refresh',
  legacy: '@auth_token'
} as const;

export const SecureKV = {
  async get(key: string): Promise<string | null> {
    try {
      const value = await SecureStore.getItemAsync(key);
      if (__DEV__) console.log(`[SecureKV][GET] ${key}:`, value ? `EXISTS (len=${value.length})` : 'NULL');
      return value;
    } catch (e) {
      console.error(`[SecureKV][GET][ERROR] ${key}:`, e);
      return null;
    }
  },
  async set(key: string, value: string | null): Promise<void> {
    try {
      if (value == null) {
        await SecureStore.deleteItemAsync(key);
        if (__DEV__) console.log(`[SecureKV][DELETE] ${key}`);
        return;
      }
      // Write with retry logic
      let attempts = 0;
      const maxAttempts = 3;
      while (attempts < maxAttempts) {
        try {
          await SecureStore.setItemAsync(key, value);
          if (__DEV__) console.log(`[SecureKV][SET] ${key}: SUCCESS on attempt ${attempts + 1} (len=${value.length})`);
          // Verify write succeeded
          const verify = await SecureStore.getItemAsync(key);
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
      await SecureStore.deleteItemAsync(key);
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
      const pairs: Array<{ secure: string; legacy: string; name: string }> = [
        { secure: SECURE_KEYS.access,  legacy: LEGACY_ASYNC_KEYS.access,  name: 'access' },
        { secure: SECURE_KEYS.refresh, legacy: LEGACY_ASYNC_KEYS.refresh, name: 'refresh' },
        { secure: SECURE_KEYS.legacy,  legacy: LEGACY_ASYNC_KEYS.legacy,  name: 'legacy' },
      ];
      for (const { secure, legacy, name } of pairs) {
        const secureVal = await SecureKV.get(secure);
        if (secureVal) continue;
        let legacyVal: string | null = null;
        try { legacyVal = await AsyncStorage.getItem(legacy); } catch {}
        if (!legacyVal) continue;
        await SecureKV.set(secure, legacyVal);
        const verify = await SecureKV.get(secure);
        if (verify === legacyVal) {
          try { await AsyncStorage.removeItem(legacy); } catch {}
        } else {
          if (__DEV__) console.warn(`[migrateTokens] Verification failed for ${name}, keeping legacy value`);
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
