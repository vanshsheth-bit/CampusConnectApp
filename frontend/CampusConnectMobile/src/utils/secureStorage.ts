import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Keys we use across the app
export const TOKEN_KEYS = ['@jwt_access', '@jwt_refresh', '@auth_token'] as const;

export const SecureKV = {
  async get(key: string): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(key, {
        keychainService: key,
      });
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
        return;
      }
      await SecureStore.setItemAsync(key, value, {
        keychainService: key,
      });
    } catch {
      // no-op
    }
  },
  async delete(key: string): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(key, {
        keychainService: key,
      });
    } catch {
      // no-op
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
