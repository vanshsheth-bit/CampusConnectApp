import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Keys we use across the app
export const TOKEN_KEYS = ['@jwt_access', '@jwt_refresh', '@auth_token'] as const;

export const SecureKV = {
  async get(key: string): Promise<string | null> {
    try {
      const val = await SecureStore.getItemAsync(key, {
        keychainService: key,
      });
      if (__DEV__) {
        console.log('[SecureKV][get]', key, val ? `len=${val.length}` : 'NULL');
      }
      if (val != null) return val;
    } catch {
      // ignore and try AsyncStorage fallback below
    }
    // Fallback to AsyncStorage if SecureStore read failed or returned null
    try {
      const a = await AsyncStorage.getItem(key);
      if (__DEV__) {
        console.log('[SecureKV][get][fallback-async]', key, a ? `len=${a.length}` : 'NULL');
      }
      return a;
    } catch {
      return null;
    }
  },
  async set(key: string, value: string | null): Promise<void> {
    try {
      if (value == null) {
        await SecureStore.deleteItemAsync(key, {
          keychainService: key,
        });
        if (__DEV__) console.log('[SecureKV][delete via set(null)]', key);
        // Always mirror deletion to AsyncStorage as well
        try { await AsyncStorage.removeItem(key); } catch {}
        return;
      }
      await SecureStore.setItemAsync(key, value, {
        keychainService: key,
      });
      if (__DEV__) console.log('[SecureKV][set]', key, `len=${value.length}`);
    } catch {
      // no-op
    }
    // Mirror to AsyncStorage to ensure availability if SecureStore is unavailable
    try { await AsyncStorage.setItem(key, value ?? ''); } catch {}
  },
  async delete(key: string): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(key, {
        keychainService: key,
      });
      if (__DEV__) console.log('[SecureKV][delete]', key);
    } catch {
      // no-op
    }
    try { await AsyncStorage.removeItem(key); } catch {}
  }
};

// One-time migration from AsyncStorage to SecureStore to avoid logging users out
export async function migrateTokensToSecureStore(): Promise<void> {
  try {
    for (const key of TOKEN_KEYS) {
      const secureVal = await SecureKV.get(key);
      if (!secureVal) {
        const legacyVal = await AsyncStorage.getItem(key);
        if (legacyVal) {
          if (__DEV__) console.log('[SecureKV][migrate] moving', key, `len=${legacyVal.length}`);
          await SecureKV.set(key, legacyVal);
          // Verify write succeeded before deleting AsyncStorage copy
          const verify = await SecureKV.get(key);
          if (verify) {
            await AsyncStorage.removeItem(key);
            if (__DEV__) console.log('[SecureKV][migrate] success, removed AsyncStorage', key);
          } else {
            if (__DEV__) console.warn('[SecureKV][migrate] write failed, keeping AsyncStorage copy', key);
          }
        }
      }
    }
  } catch {
    // best-effort migration
  }
}
