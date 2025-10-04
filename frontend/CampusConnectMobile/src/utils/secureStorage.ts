import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Keys we use across the app
export const TOKEN_KEYS = ['@jwt_access', '@jwt_refresh', '@auth_token'] as const;

export const SecureKV = {
  async get(key: string): Promise<string | null> {
    try {
      const value = await SecureStore.getItemAsync(key);
      if (__DEV__) console.log(`[SecureKV][GET] ${key}:`, value ? 'EXISTS' : 'NULL');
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
      // Remove keychainService - it causes issues on Android
      await SecureStore.setItemAsync(key, value);
      if (__DEV__) console.log(`[SecureKV][SET] ${key}: SUCCESS (len=${value.length})`);

      // Verify write succeeded
      const verify = await SecureStore.getItemAsync(key);
      if (!verify) {
        throw new Error('Write verification failed');
      }
    } catch (e) {
      console.error(`[SecureKV][SET][ERROR] ${key}:`, e);
      throw e; // Don't silently fail!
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
