// src/utils/api.ts

import axios from "axios";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SecureKV, migrateTokensToSecureStore } from "./secureStorage";
import { AuthManager } from "../services/AuthManager";

// Use environment variable or fallback to production backend
let BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://campusconnect-backend-366k.onrender.com/api";
// Ensure trailing slash for safe URL joining
if (!BASE_URL.endsWith('/')) BASE_URL += '/';

// Export the API base URL (without /api suffix for media files)
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || "https://campusconnect-backend-366k.onrender.com";

// Debug logging (dev only)
if (__DEV__) {
  console.log("🔍 API Configuration:");
  console.log("  BASE_URL:", BASE_URL);
  console.log("  API_BASE_URL:", API_BASE_URL);
  console.log("  EXPO_PUBLIC_API_URL:", process.env.EXPO_PUBLIC_API_URL);
}

// Helper to safely log token meta (length only)
function tokenMeta(label: string, token: string | null) {
  return token ? `${label}: len=${token.length}` : `${label}: none`;
}

// Migrate any legacy tokens from AsyncStorage to SecureStore once on module load
// This helps keep users logged in after the upgrade
migrateTokensToSecureStore();

// Helper to safely redact sensitive fields from plain objects
function redact(obj: any): any {
  try {
    if (!obj || typeof obj !== 'object') return obj;
    if (obj instanceof FormData) return '[FormData]';
    const clone: any = Array.isArray(obj) ? [...obj] : { ...obj };
    const SENSITIVE_KEYS = new Set(['password','confirmPassword','otp','token','access','refresh','authorization','Authorization']);
    const walk = (o: any) => {
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach((k) => {
        if (SENSITIVE_KEYS.has(k)) {
          o[k] = '[REDACTED]';
        } else if (o[k] && typeof o[k] === 'object') {
          // Avoid recursing into React Native file objects
          if (o[k]?.uri && o[k]?.type && o[k]?.name) {
            o[k] = `[FILE ${o[k].name}]`;
          } else {
            walk(o[k]);
          }
        }
      });
    };
    walk(clone);
    return clone;
  } catch {
    return '[Unserializable]';
  }
}

// Helper: detect absolute URLs to avoid double-joining with baseURL
function isAbsoluteUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function isSensitiveEndpoint(url?: string): boolean {
  if (!url) return false;
  const u = url.toLowerCase();
  return (
    u.includes('/users/login') ||
    u.includes('/users/register') ||
    u.includes('/users/request-otp') ||
    u.includes('/users/verify-otp') ||
    u.includes('/jwt/token')
  );
}

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
});

// Bare axios instance without interceptors for internal calls (e.g., token refresh)
const bare = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
});

// Single-flight guard for proactive refresh to prevent 429 Too Many Requests
let proactiveRefreshing = false;
let lastProactiveAt = 0;
let refreshPromise: Promise<void> | null = null; // shared promise for in-flight proactive refresh

api.interceptors.request.use(async (config) => {
  // Add retry/trace configuration to config object
  if (!config.headers) config.headers = {} as any;
  (config.headers as any)['X-Request-ID'] = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  await AuthManager.getInstance().waitForReady();
  // Ensure auth manager is ready and try proactive refresh if needed
  try {
    await AuthManager.getInstance().waitForReady();
    // Proactive refresh if JWT is about to expire (<60s)
    const accessNow = await SecureKV.get("@jwt_access");
    const refresh = await SecureKV.get("@jwt_refresh");
    if (accessNow && refresh) {
      // Lightweight expiry check via AuthManager
      const expiring = await AuthManager.getInstance().isJwtExpiringSoon(60000);
      if (expiring) {
        const now = Date.now();
        // If already refreshing, wait for that refresh to complete
        if (proactiveRefreshing && refreshPromise) {
          console.log('[API] Token refresh in progress, waiting...');
          await refreshPromise;
        }
        // Only allow one proactive refresh per 30s window
        else if (!proactiveRefreshing && now - lastProactiveAt > 30000) {
          proactiveRefreshing = true;
          // Create a promise that other requests can await
          refreshPromise = (async () => {
            try {
              console.log('[API] Starting proactive token refresh');
              const resp = await bare.post('/jwt/token/refresh/', { refresh });
              const newAccess: string = resp.data?.access;
              if (newAccess) {
                await SecureKV.set('@jwt_access', newAccess);
                // Mirror to AsyncStorage for cold-start fallback
                try { await AsyncStorage.setItem('@jwt_access', newAccess); } catch {}
                console.log('[API] Proactive token refresh succeeded');
              }
              // Also persist rotated refresh token if provided
              const newRefresh: string | undefined = resp.data?.refresh;
              if (newRefresh) {
                await SecureKV.set('@jwt_refresh', newRefresh);
                try { await AsyncStorage.setItem('@jwt_refresh', newRefresh); } catch {}
              }
            } catch (e) {
              console.error('[API] Proactive token refresh failed:', e);
            } finally {
              lastProactiveAt = Date.now();
              proactiveRefreshing = false;
              refreshPromise = null;
            }
          })();
          await refreshPromise;
        }
      }
    }
  } catch {}

  // Debug: Print outgoing request
  const authHdr = await AuthManager.getInstance().getValidToken();
  const access = authHdr.scheme === 'Bearer' ? authHdr.token : null;
  const legacyToken = authHdr.scheme === 'Token' ? authHdr.token : null;
  
  if (config.url) {
    // Normalize: remove leading slash so baseURL path (/api) is preserved
    if (config.url.startsWith('/')) {
      config.url = config.url.slice(1);
    }
    // Construct the full URL for logging
    const fullUrl = isAbsoluteUrl(config.url || '') ? config.url : `${BASE_URL}${config.url}`;
    const safeData = isSensitiveEndpoint(config.url) ? '[REDACTED]' : redact(config.data);
    console.log("🚀 API Request:", {
      url: config.url, 
      fullUrl: fullUrl,
      method: config.method,
      hasAuth: Boolean(access || legacyToken),
      authType: access ? 'jwt' : (legacyToken ? 'legacy' : 'none'),
      jwt_meta: tokenMeta('JWT', access),
      drf_meta: tokenMeta('DRF', legacyToken),
      // Do not log headers to avoid leaking Authorization
      data: safeData
    });
  }
  if (access) {
    config.headers.Authorization = `Bearer ${access}`;
    console.log('[API][Auth] Using JWT for Authorization header', tokenMeta('JWT', access));
  } else if (legacyToken) {
    // Backward compatibility during migration
    config.headers.Authorization = `Token ${legacyToken}`;
    console.log('[API][Auth] Using DRF Token for Authorization header', tokenMeta('DRF', legacyToken));
  } else {
    // Log a warning if no token is found for authenticated endpoints
    const isAuthEndpoint = config.url?.includes('payments') || 
                          config.url?.includes('profile') || 
                          config.url?.includes('user');
    if (isAuthEndpoint) {
      console.warn("⚠️ No authentication token found for authenticated endpoint:", config.url);
    } else {
      console.warn("[API] No authentication token found for request:", config.url);
    }
  }

  // Only set Content-Type for POST requests if not uploading FormData
  if (config.method === 'post' && !config.headers['Content-Type']) {
    if (config.data && typeof config.data === 'object' && config.data instanceof FormData) {
      // Do not set Content-Type
    } else {
      config.headers['Content-Type'] = 'application/json';
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => {
    // Construct the full URL for logging (avoid collapsing protocol)
    const fullUrl = response.config.baseURL && response.config.url && !isAbsoluteUrl(response.config.url)
      ? `${response.config.baseURL}${response.config.url.startsWith('/') ? '' : ''}${response.config.url}`
      : (response.config.url || '');
    console.log("✅ API Response Success:", {
      status: response.status,
      url: response.config.url,
      fullUrl: fullUrl
    });
    return response;
  },
  (error) => {
    // Construct the full URL for logging (avoid collapsing protocol)
    const fullUrl = error.config?.baseURL && error.config?.url && !isAbsoluteUrl(error.config.url)
      ? `${error.config.baseURL}${error.config.url.startsWith('/') ? '' : ''}${error.config.url}`
      : (error.config?.url || '');
    const safeReqData = isSensitiveEndpoint(error.config?.url) ? '[REDACTED]' : redact(error.config?.data);
    console.error("❌ API Response Error:", {
      message: error.message,
      status: error.response?.status,
      url: error.config?.url,
      fullUrl: fullUrl,
      method: error.config?.method,
      isPaymentEndpoint: error.config?.url?.includes('payment') || error.config?.url?.includes('dodo'),
      requestData: safeReqData
    });
    // Log stack trace for network errors
    if (!error.response) {
      console.error("Network error details:", error);
    }
    
    return Promise.reject(error);
  }
);

// Payment API functions
export const paymentAPI = {
  // Payment callbacks
  confirmPayment: (target_user_id: number) =>
    api.post("payments/confirm-payment/", { target_user_id }),

  // Buy XP
  buyXP: (amount: number) =>
    api.post("payments/buy-xp/", { amount }),
    
  // Dodo Payments
  initiateDodoPayment(payload: {
    xp_pack_id: number;
    payment_method: string;
    upi_id?: string;
  }) {
    return api.post('/payments/dodo/initiate/', payload);
  },

  // WhoLikedYou unlock payment
  likedByUnlockPayment(like_id: number) {
    return api.post('/payments/likedby-unlock/', { like_id });
  },

  // Fetch unlock price
  fetchUnlockPrice() {
    return api.get('/payments/unlock-price/');
  },

  // Payment status
  getPaymentStatus: (payment_session_id?: string) => {
    if (payment_session_id) {
      return api.get(`payments/status/?payment_session_id=${payment_session_id}`);
    }
    // If no payment_session_id is provided, we should not check for payment status
    // as this could lead to false positives with unrelated previous payments
    console.warn('[API] getPaymentStatus called without payment_session_id');
    return api.get("payments/status/");
  },
};

// JWT refresh interceptor (handles 401 by refreshing once)
let isRefreshing = false;
let pendingQueue: Array<(token: string | null) => void> = [];

const processQueue = (token: string | null) => {
  pendingQueue.forEach(cb => cb(token));
  pendingQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    if (status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      // Ensure any pending migration is completed before deciding
      await migrateTokensToSecureStore();
      const refresh = await SecureKV.get('@jwt_refresh');
      if (!refresh) {
        // No refresh token. If we still have a legacy DRF token, fall back to it instead of forcing logout.
        const legacyToken = await SecureKV.get('@auth_token');
        if (legacyToken) {
          console.log('[API][401] No JWT refresh, falling back to DRF token for retry');
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Token ${legacyToken}`;
          // Also switch axios default for subsequent requests in this session
          api.defaults.headers.common.Authorization = `Token ${legacyToken}`;
          return api(originalRequest);
        }
        // If no legacy token either, only force logout for explicit auth checks
        // but avoid doing this during bootstrap/background checks.
        const url = (originalRequest.url || '').toString();
        const isExplicitAuthCheck = url.includes('/users/profile');
        const isUserAction = originalRequest.headers?.['X-User-Action'] === 'true';
        if (isExplicitAuthCheck && isUserAction) {
          await Promise.all([
            SecureKV.delete('@jwt_access'),
            SecureKV.delete('@jwt_refresh'),
            SecureKV.delete('@auth_token')
          ]);
          if (typeof window === 'undefined') {
            const { DeviceEventEmitter } = require('react-native');
            DeviceEventEmitter.emit('forceLogout');
          }
        }
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // Queue the request until refresh completes
        return new Promise(resolve => {
          pendingQueue.push((newAccess) => {
            if (newAccess) {
              originalRequest.headers = originalRequest.headers || {};
              originalRequest.headers.Authorization = `Bearer ${newAccess}`;
            }
            resolve(api(originalRequest));
          });
        });
      }

      isRefreshing = true;
      try {
        const resp = await bare.post('/jwt/token/refresh/', { refresh });
        const newAccess: string = resp.data.access;
        await SecureKV.set('@jwt_access', newAccess);
        try { await AsyncStorage.setItem('@jwt_access', newAccess); } catch {}
        const newRefresh: string | undefined = resp.data?.refresh;
        if (newRefresh) {
          await SecureKV.set('@jwt_refresh', newRefresh);
          try { await AsyncStorage.setItem('@jwt_refresh', newRefresh); } catch {}
        }
        processQueue(newAccess);
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return api(originalRequest);
      } catch (e) {
        // Refresh failed -> if legacy DRF token exists, fall back to it instead of forcing logout
        try {
          const legacyToken = await SecureKV.get('@auth_token');
          if (legacyToken) {
            console.log('[API][401][refresh-failed] Falling back to DRF token');
            api.defaults.headers.common.Authorization = `Token ${legacyToken}`;
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Token ${legacyToken}`;
            processQueue(null);
            return api(originalRequest);
          }
        } catch {}

        // If no legacy token either, only force logout for explicit auth checks when user-initiated
        processQueue(null);
        const url = (originalRequest.url || '').toString();
        const isExplicitAuthCheck = url.includes('/users/profile');
        const isUserAction = originalRequest.headers?.['X-User-Action'] === 'true';
        if (isExplicitAuthCheck && isUserAction) {
          await Promise.all([
            SecureKV.delete('@jwt_access'),
            SecureKV.delete('@jwt_refresh'),
            SecureKV.delete('@auth_token')
          ]);
          if (typeof window === 'undefined') {
            const { DeviceEventEmitter } = require('react-native');
            DeviceEventEmitter.emit('forceLogout');
          }
        }
        return Promise.reject(e);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);
export async function setJwtTokens(access: string, refresh: string) {
  await SecureKV.set('@jwt_access', access);
  await SecureKV.set('@jwt_refresh', refresh);
  // Mirror to AsyncStorage as a fallback for early-cold-start reads
  try {
    await AsyncStorage.setItem('@jwt_access', access);
    await AsyncStorage.setItem('@jwt_refresh', refresh);
  } catch {}
  // Post-write verification logs (length only)
  try {
    const [svA, svR, asA, asR] = await Promise.all([
      SecureKV.get('@jwt_access'),
      SecureKV.get('@jwt_refresh'),
      AsyncStorage.getItem('@jwt_access'),
      AsyncStorage.getItem('@jwt_refresh'),
    ]);
    console.log('[Auth][setJwtTokens][verify]', {
      secureAccess: svA ? `len=${svA.length}` : 'NULL',
      secureRefresh: svR ? `len=${svR.length}` : 'NULL',
      asyncAccess: asA ? `len=${asA.length}` : 'NULL',
      asyncRefresh: asR ? `len=${asR.length}` : 'NULL',
    });
  } catch {}
}

export async function clearAuthTokens() {
  await Promise.all([
    SecureKV.delete('@jwt_access'),
    SecureKV.delete('@jwt_refresh'),
    SecureKV.delete('@auth_token')
  ]);
}

export default api;

export async function fetchBlockedUsers() {
  const res = await api.get('/users/blocked-users/');
  return res.data.blocked_users;
}

// Chat helpers
export async function clearChat(match_id: number) {
  return api.post('/chat/clear/', { match_id }, { headers: { 'Content-Type': 'application/json' } });
}

export async function unmatch(params: { partner_user_id?: number; match_id?: number }) {
  const payload: any = {};
  if (typeof params.match_id !== 'undefined') payload.match_id = params.match_id;
  if (typeof params.partner_user_id !== 'undefined') payload.partner_user_id = params.partner_user_id;
  return api.post('/matching/unmatch/', payload, { headers: { 'Content-Type': 'application/json' } });
}

export async function blockUser(blocked_user_id: number) {
  return api.post('/users/block/', { blocked_user_id }, { headers: { 'Content-Type': 'application/json' } });
}

export async function unlockHint(target_user_id: number) {
  return api.post('/matching/unlock/', { target_user_id }, { headers: { 'Content-Type': 'application/json' } });
}

export async function halfRevealHint(target_user_id: number) {
  return api.post('/matching/half-reveal-hint/', { target_user_id }, { headers: { 'Content-Type': 'application/json' } });
}

export async function fullReveal(like_id: number, unlock_method: 'xp' | 'payment') {
  return api.post('/matching/who-liked-you/reveal/', { like_id, unlock_method });
}