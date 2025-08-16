// src/utils/api.ts

import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Use environment variable or fallback to production backend
let BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://campusconnect-backend-366k.onrender.com/api";
// Ensure trailing slash for safe URL joining
if (!BASE_URL.endsWith('/')) BASE_URL += '/';

// Export the API base URL (without /api suffix for media files)
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || "https://campusconnect-backend-366k.onrender.com";

// Debug logging
console.log("🔍 API Configuration:");
console.log("  BASE_URL:", BASE_URL);
console.log("  API_BASE_URL:", API_BASE_URL);
console.log("  EXPO_PUBLIC_API_URL:", process.env.EXPO_PUBLIC_API_URL);

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  // Safely parse JSON responses; if parsing fails, return raw data to avoid crashes
  transformResponse: [function (data, headers) {
    try {
      // Axios may pass data as a string; only attempt JSON parse when it looks like JSON
      if (typeof data === 'string') {
        const s = data.trim();
        const contentType = (headers && (headers['content-type'] || headers['Content-Type'])) || '';
        const looksJson = (s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'));
        const isJsonHeader = typeof contentType === 'string' && contentType.includes('application/json');
        if (looksJson || isJsonHeader) {
          return JSON.parse(s);
        }
        return data; // plain string response
      }
      return data;
    } catch (e) {
      // If JSON.parse fails, return the original data string instead of throwing
      return data;
    }
  }]
});

api.interceptors.request.use(async (config) => {
  // Debug: Print outgoing request
  const legacyToken = await AsyncStorage.getItem("@auth_token");
  const access = await AsyncStorage.getItem("@jwt_access");
  
  // Ensure proper URL construction
  if (config.url) {
    // Normalize: remove leading slash so baseURL path (/api) is preserved
    if (config.url.startsWith('/')) {
      config.url = config.url.slice(1);
    }
    // Construct the full URL for logging
    const fullUrl = `${BASE_URL}${config.url}`;

    // Safe preview for data without risking JSON.parse errors or leaking FormData
    let dataPreview: any = null;
    try {
      const isFormData = typeof FormData !== 'undefined' && config.data instanceof FormData;
      if (isFormData) {
        dataPreview = '[FormData]';
      } else if (typeof config.data === 'string') {
        const s = config.data.trim();
        if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
          dataPreview = JSON.parse(s);
        } else {
          dataPreview = '[string]';
        }
      } else if (config.data && typeof config.data === 'object') {
        dataPreview = config.data;
      }
    } catch {
      dataPreview = '[unserializable]';
    }

    console.log("🚀 API Request:", {
      url: config.url,
      fullUrl: fullUrl,
      method: config.method,
      hasAuth: Boolean(access || legacyToken),
      authType: access ? 'jwt' : (legacyToken ? 'legacy' : 'none'),
      headers: config.headers,
      data: dataPreview
    });
  }

  if (access) {
    config.headers.Authorization = `Bearer ${access}`;
  } else if (legacyToken) {
    // Backward compatibility during migration
    config.headers.Authorization = `Token ${legacyToken}`;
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
    // Construct the full URL for logging (preserve protocol)
    let fullUrl: string | undefined = response.config.url;
    try {
      const base = response.config.baseURL || '';
      const url = response.config.url || '';
      fullUrl = new URL(url, base).toString();
    } catch {}
      
    console.log("✅ API Response Success:", {
      status: response.status,
      url: response.config.url,
      fullUrl: fullUrl,
      data: response.data
    });
    return response;
  },
  (error) => {
    // Construct the full URL for logging (preserve protocol)
    let fullUrl: string | undefined = error.config?.url;
    try {
      const base = error.config?.baseURL || '';
      const url = error.config?.url || '';
      fullUrl = new URL(url, base).toString();
    } catch {}
      
    // Enhanced error logging with more details
    // Build a safe preview for request data in error logs
    let reqDataPreview: any = null;
    try {
      const isFormData = typeof FormData !== 'undefined' && error.config?.data instanceof FormData;
      if (isFormData) {
        reqDataPreview = '[FormData]';
      } else if (typeof error.config?.data === 'string') {
        const s = (error.config?.data as string).trim();
        if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
          reqDataPreview = JSON.parse(s);
        } else {
          reqDataPreview = '[string]';
        }
      } else if (error.config?.data && typeof error.config?.data === 'object') {
        reqDataPreview = error.config?.data;
      }
    } catch {
      reqDataPreview = '[unserializable]';
    }

    console.error("❌ API Response Error:", {
      message: error.message,
      status: error.response?.status,
      url: error.config?.url,
      fullUrl: fullUrl,
      data: error.response?.data,
      headers: error.config?.headers,
      method: error.config?.method,
      // For payment endpoints, log additional details
      isPaymentEndpoint: error.config?.url?.includes('payment') || error.config?.url?.includes('dodo'),
      requestData: reqDataPreview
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
  // Razorpay
  createRazorpayOrder: (amount: number) =>
    api.post("payments/razorpay/order/", { amount }),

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
  response => response,
  async error => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    if (status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refresh = await AsyncStorage.getItem('@jwt_refresh');
      if (!refresh) {
        // No refresh token -> force logout
        await AsyncStorage.multiRemove(['@jwt_access','@jwt_refresh','@auth_token','user_id']);
        if (typeof window === 'undefined') {
          const { DeviceEventEmitter } = require('react-native');
          DeviceEventEmitter.emit('forceLogout');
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
        const resp = await api.post('/jwt/token/refresh/', { refresh });
        const newAccess: string = resp.data.access;
        await AsyncStorage.setItem('@jwt_access', newAccess);
        processQueue(newAccess);
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return api(originalRequest);
      } catch (e) {
        // Refresh failed -> force logout and clear tokens
        await AsyncStorage.multiRemove(['@jwt_access','@jwt_refresh','@auth_token','user_id']);
        processQueue(null);
        if (typeof window === 'undefined') {
          const { DeviceEventEmitter } = require('react-native');
          DeviceEventEmitter.emit('forceLogout');
        }
        return Promise.reject(e);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

// Helpers to set and clear JWT tokens from app code
export async function setJwtTokens(access: string, refresh: string) {
  await AsyncStorage.setItem('@jwt_access', access);
  await AsyncStorage.setItem('@jwt_refresh', refresh);
}

export async function clearAuthTokens() {
  await AsyncStorage.multiRemove(['@jwt_access','@jwt_refresh','@auth_token']);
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