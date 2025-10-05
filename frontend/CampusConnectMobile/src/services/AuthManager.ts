import { SecureKV, migrateTokensToSecureStore } from '../utils/secureStorage';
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
  // Volatile in-memory cache to bridge storage flakiness and speed up reads
  private memAccess: string | null = null;
  private memRefresh: string | null = null;
  private memLegacy: string | null = null;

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

  // Allow login flow to prime tokens immediately after successful response
  primeTokens(tokens: { access?: string | null; refresh?: string | null; legacy?: string | null }) {
    if (typeof tokens.access !== 'undefined') this.memAccess = tokens.access || null;
    if (typeof tokens.refresh !== 'undefined') this.memRefresh = tokens.refresh || null;
    if (typeof tokens.legacy !== 'undefined') this.memLegacy = tokens.legacy || null;
    if (__DEV__) {
      console.log('[AuthManager][primeTokens]', {
        access: this.memAccess ? `len=${this.memAccess.length}` : 'NULL',
        refresh: this.memRefresh ? `len=${this.memRefresh.length}` : 'NULL',
        legacy: this.memLegacy ? `len=${this.memLegacy.length}` : 'NULL',
      });
    }
  }

  // Returns the best available auth header based on stored tokens
  async getAuthHeader(): Promise<AuthHeader> {
    await this.waitForReady();
    // Prefer in-memory tokens first
    const accessMem = this.memAccess;
    if (accessMem) return { scheme: 'Bearer', token: accessMem };
    const access = await SecureKV.get('@jwt_access');
    if (access) return { scheme: 'Bearer', token: access };
    const legacyMem = this.memLegacy;
    if (legacyMem) return { scheme: 'Token', token: legacyMem };
    const legacy = await SecureKV.get('@auth_token');
    if (legacy) return { scheme: 'Token', token: legacy };
    return { scheme: null, token: null };
  }

  // True if token appears expiring within thresholdMs (default 60s)
  async isJwtExpiringSoon(thresholdMs: number = 60000): Promise<boolean> {
    let access = await SecureKV.get('@jwt_access');
    if (!access) {
      try { access = (await AsyncStorage.getItem('@jwt_access')) as string | null; } catch {}
    }
    const expMs = getJwtExpiryMs(access);
    if (!expMs) return false;
    return Date.now() + thresholdMs >= expMs;
  }

  // Returns an Authorization header tuple using best available token.
  // If JWT exists and is close to expiry and refresh exists, attempt refresh.
  async getValidToken(): Promise<AuthHeader> {
    await this.waitForReady();
    // 1) Prefer in-memory cache primed at login
    let access = this.memAccess || null;
    let refresh = this.memRefresh || null;
    let legacy = this.memLegacy || null;
    // 2) Fall back to secure/async storage
    if (!access || !refresh || !legacy) {
      const [sa, sr, sl] = await Promise.all([
        SecureKV.get('@jwt_access'),
        SecureKV.get('@jwt_refresh'),
        SecureKV.get('@auth_token'),
      ]);
      access = access || sa || null;
      refresh = refresh || sr || null;
      legacy = legacy || sl || null;
    }
    if (!access || !refresh || !legacy) {
      try {
        if (!access) access = await AsyncStorage.getItem('@jwt_access');
        if (!refresh) refresh = await AsyncStorage.getItem('@jwt_refresh');
        if (!legacy) legacy = await AsyncStorage.getItem('@auth_token');
      } catch {}
    }

    // If we have JWT and not expiring soon, prefer it
    if (access && !(await this.isJwtExpiringSoon(60000))) {
      return { scheme: 'Bearer', token: access };
    }

    // Proactive refresh is handled centrally in api.ts interceptors to avoid duplication.
    // Here we avoid calling /jwt/token/refresh/ directly to prevent parallel refresh storms.

    // If legacy DRF token exists, use it as fallback
    if (legacy) {
      return { scheme: 'Token', token: legacy };
    }

    // If no legacy and JWT was present but couldn't refresh, still return Bearer access if present
    if (access) {
      return { scheme: 'Bearer', token: access };
    }
    return { scheme: null, token: null };
  }

  // WS-only helper: ensure a fresh token for WebSocket connection without causing REST refresh storms.
  // If access exists and expires within 60s, try to refresh using refresh token. Persist rotated refresh if provided.
  async getFreshTokenForWS(): Promise<AuthHeader> {
    await this.waitForReady();
    // Read current tokens (mirror of getValidToken logic)
    let access = this.memAccess || await SecureKV.get('@jwt_access') || await AsyncStorage.getItem('@jwt_access');
    let refresh = this.memRefresh || await SecureKV.get('@jwt_refresh') || await AsyncStorage.getItem('@jwt_refresh');
    let legacy = this.memLegacy || await SecureKV.get('@auth_token') || await AsyncStorage.getItem('@auth_token');

    // If we have a Bearer that is not expiring soon, use it
    try {
      const expSoon = await this.isJwtExpiringSoon(120000);
      if (access && !expSoon) {
        return { scheme: 'Bearer', token: access };
      }
    } catch {}

    // If expiring soon and refresh exists, refresh once (WS-only path)
    if (access && refresh) {
      try {
        let baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://campusconnect-backend-366k.onrender.com/api';
        if (!baseUrl.endsWith('/')) baseUrl += '/';
        const bare = axios.create({ baseURL: baseUrl, timeout: 10000 });
        const resp = await bare.post('/jwt/token/refresh/', { refresh });
        const newAccess: string | undefined = resp.data?.access;
        const newRefresh: string | undefined = resp.data?.refresh;
        if (newAccess) {
          await SecureKV.set('@jwt_access', newAccess);
          try { await AsyncStorage.setItem('@jwt_access', newAccess); } catch {}
          this.memAccess = newAccess;
          access = newAccess;
        }
        if (newRefresh) {
          await SecureKV.set('@jwt_refresh', newRefresh);
          try { await AsyncStorage.setItem('@jwt_refresh', newRefresh); } catch {}
          this.memRefresh = newRefresh;
          refresh = newRefresh;
        }
        if (newAccess) {
          return { scheme: 'Bearer', token: newAccess };
        }
      } catch {
        // Ignore and fall back below
      }
    }

    // Fallbacks
    if (legacy) return { scheme: 'Token', token: legacy };
    if (access) return { scheme: 'Bearer', token: access };
    return { scheme: null, token: null };
  }
}
