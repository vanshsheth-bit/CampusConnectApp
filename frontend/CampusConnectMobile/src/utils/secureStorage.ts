import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Keys we use across the app
export const TOKEN_KEYS = ['@jwt_access', '@jwt_refresh', '@auth_token'] as const;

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

// One-time migration from AsyncStorage to SecureStore to avoid logging users out
export async function migrateTokensToSecureStore(): Promise<void> {
  try {
    for (const key of TOKEN_KEYS) {
      const secureVal = await SecureKV.get(key);
      if (!secureVal) {
        const legacyVal = await AsyncStorage.getItem(key);
        if (legacyVal) {
          await SecureKV.set(key, legacyVal);
          await AsyncStorage.removeItem(key);
        }
      }
    }
  } catch {
    // best-effort migration
  }
}
