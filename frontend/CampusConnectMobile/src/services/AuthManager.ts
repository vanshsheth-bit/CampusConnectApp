import { SecureKV, migrateTokensToSecureStore, SECURE_KEYS } from '../utils/secureStorage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

// Lightweight JWT exp decoder with guards; returns exp (ms) or null
function getJwtExpiryMs(token: string | null): number | null {
  try {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length < 2) return null;
    // atob may not exist in RN; use global if available
    // If not available, safely skip proactive check (return null)
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    let jsonStr: string | null = null;
    if (typeof atob === 'function') {
      jsonStr = decodeURIComponent(
        Array.prototype.map
          .call(atob(base64), (c: string) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
    } else {
      return null;
    }
    const payload = JSON.parse(jsonStr);
    if (!payload || typeof payload.exp !== 'number') return null;
    return payload.exp * 1000;
  } catch {
    return null;
  }
}

export type AuthHeader = { scheme: 'Bearer' | 'Token' | null; token: string | null };

export class AuthManager {
  private static instance: AuthManager | null = null;
  private ready: boolean = false;
  private readyPromise: Promise<void> | null = null;

  static getInstance(): AuthManager {
    if (!this.instance) this.instance = new AuthManager();
    return this.instance;
  }

  private constructor() {
    this.readyPromise = this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      await migrateTokensToSecureStore();
      this.ready = true;
    } catch {
      this.ready = true;
    }
  }

  async waitForReady(): Promise<void> {
    if (this.ready) return;
    if (this.readyPromise) await this.readyPromise;
  }

  // Returns the best available auth header based on stored tokens
  async getAuthHeader(): Promise<AuthHeader> {
    await this.waitForReady();
    const access = await SecureKV.get(SECURE_KEYS.access);
    if (access) return { scheme: 'Bearer', token: access };
    const legacy = await SecureKV.get(SECURE_KEYS.legacy);
    if (legacy) return { scheme: 'Token', token: legacy };
    return { scheme: null, token: null };
  }

  // True if token appears expiring within thresholdMs (default 60s)
  async isJwtExpiringSoon(thresholdMs: number = 60000): Promise<boolean> {
    let access = await SecureKV.get(SECURE_KEYS.access);
    if (!access) {
      try { access = (await AsyncStorage.getItem('@jwt_access')) as string | null; } catch {}
    }
    const expMs = getJwtExpiryMs(access);
    if (!expMs) return false;
    return Date.now() + thresholdMs >= expMs;
  }

  // Return best available token, preferring SecureStore, with AsyncStorage fallback
  async getValidToken(): Promise<AuthHeader> {
    await this.waitForReady();

    // Try SecureStore first
    let access = await SecureKV.get(SECURE_KEYS.access);
    let refresh = await SecureKV.get(SECURE_KEYS.refresh);
    let legacy = await SecureKV.get(SECURE_KEYS.legacy);

    if (__DEV__) {
      console.log('[AuthManager][getValidToken] SecureStore:', {
        hasAccess: !!access,
        hasRefresh: !!refresh,
        hasLegacy: !!legacy
      });
    }

    // Fallback to AsyncStorage if needed
    if (!access && !refresh && !legacy) {
      try {
        access = await AsyncStorage.getItem('@jwt_access');
        refresh = await AsyncStorage.getItem('@jwt_refresh');
        legacy = await AsyncStorage.getItem('@auth_token');

        if (__DEV__) {
          console.log('[AuthManager][getValidToken] AsyncStorage fallback:', {
            hasAccess: !!access,
            hasRefresh: !!refresh,
            hasLegacy: !!legacy
          });
        }
      } catch (e) {
        console.error('[AuthManager][getValidToken] Fallback failed:', e);
      }
    }

    // Return best available token
    if (access) {
      return { scheme: 'Bearer', token: access };
    }
    if (legacy) {
      return { scheme: 'Token', token: legacy };
    }

    console.warn('[AuthManager][getValidToken] No tokens available!');
    return { scheme: null, token: null };
  }
}
