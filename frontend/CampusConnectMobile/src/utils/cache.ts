import AsyncStorage from '@react-native-async-storage/async-storage';

// Simple AsyncStorage-based cache with optional TTL
// Values are stored as: { value: any, expiresAt?: number }
export const Cache = {
  async set(key: string, value: any, ttlMs?: number): Promise<void> {
    try {
      const record = {
        value,
        expiresAt: ttlMs ? Date.now() + ttlMs : undefined,
      };
      await AsyncStorage.setItem(key, JSON.stringify(record));
    } catch {}
  },

  async get<T = any>(key: string): Promise<T | null> {
    try {
      const raw = await AsyncStorage.getItem(key);
      if (!raw) return null;
      const record = JSON.parse(raw);
      if (record && typeof record === 'object') {
        if (typeof record.expiresAt === 'number' && Date.now() > record.expiresAt) {
          // Expired; clean up and return null
          try { await AsyncStorage.removeItem(key); } catch {}
          return null;
        }
        return (record.value as T) ?? null;
      }
      return null;
    } catch {
      return null;
    }
  },

  async remove(key: string): Promise<void> {
    try { await AsyncStorage.removeItem(key); } catch {}
  }
};
