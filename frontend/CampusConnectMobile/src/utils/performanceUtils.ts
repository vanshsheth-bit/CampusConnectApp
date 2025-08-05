// Performance optimization utilities
import AsyncStorage from '@react-native-async-storage/async-storage';

// Cache management
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
const CACHE_KEYS = {
  MATCHES: 'cache_matches',
  PROFILE: 'cache_profile',
  XP_DATA: 'cache_xp_data',
} as const;

interface CacheItem<T> {
  data: T;
  timestamp: number;
  expiry: number;
}

export class PerformanceCache {
  static async set<T>(key: string, data: T, duration: number = CACHE_DURATION): Promise<void> {
    const cacheItem: CacheItem<T> = {
      data,
      timestamp: Date.now(),
      expiry: Date.now() + duration,
    };
    try {
      await AsyncStorage.setItem(key, JSON.stringify(cacheItem));
    } catch (error) {
      console.warn('Cache set error:', error);
    }
  }

  static async get<T>(key: string): Promise<T | null> {
    try {
      const cached = await AsyncStorage.getItem(key);
      if (!cached) return null;

      const cacheItem: CacheItem<T> = JSON.parse(cached);
      
      // Check if cache is expired
      if (Date.now() > cacheItem.expiry) {
        await AsyncStorage.removeItem(key);
        return null;
      }

      return cacheItem.data;
    } catch (error) {
      console.warn('Cache get error:', error);
      return null;
    }
  }

  static async invalidate(key: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(key);
    } catch (error) {
      console.warn('Cache invalidate error:', error);
    }
  }

  static async clear(): Promise<void> {
    try {
      const keys = Object.values(CACHE_KEYS);
      await AsyncStorage.multiRemove(keys);
    } catch (error) {
      console.warn('Cache clear error:', error);
    }
  }
}

// Debounce utility
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout;
  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func(...args), delay);
  };
}

// Throttle utility
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  delay: number
): (...args: Parameters<T>) => void {
  let lastCall = 0;
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastCall >= delay) {
      lastCall = now;
      func(...args);
    }
  };
}

// API call optimization
export class APIOptimizer {
  private static pendingCalls = new Map<string, Promise<any>>();

  static async optimizedCall<T>(
    key: string,
    apiCall: () => Promise<T>,
    useCache: boolean = true,
    cacheDuration: number = CACHE_DURATION
  ): Promise<T> {
    // Check cache first
    if (useCache) {
      const cached = await PerformanceCache.get<T>(key);
      if (cached) {
        console.log(`[Performance] Cache hit for ${key}`);
        return cached;
      }
    }

    // Check if same call is already pending
    if (this.pendingCalls.has(key)) {
      console.log(`[Performance] Reusing pending call for ${key}`);
      return this.pendingCalls.get(key)!;
    }

    // Make the API call
    const promise = apiCall();
    this.pendingCalls.set(key, promise);

    try {
      const result = await promise;
      
      // Cache the result
      if (useCache) {
        await PerformanceCache.set(key, result, cacheDuration);
      }

      return result;
    } finally {
      this.pendingCalls.delete(key);
    }
  }

  static invalidateCache(key: string): void {
    PerformanceCache.invalidate(key);
    this.pendingCalls.delete(key);
  }
}

// Screen transition optimization
export const SCREEN_TRANSITION_DELAY = 100; // ms

export function optimizeScreenTransition(callback: () => void): void {
  // Use requestAnimationFrame for smooth transitions
  requestAnimationFrame(() => {
    setTimeout(callback, SCREEN_TRANSITION_DELAY);
  });
}

// Export cache keys for easy access
export { CACHE_KEYS };
