// src/utils/api.ts

import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Use environment variable or fallback to production backend
const BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://campusconnect-backend-366k.onrender.com/api";

// Export the API base URL (without /api suffix for media files)
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || "https://campusconnect-backend-366k.onrender.com";

// Debug logging
console.log("🔍 API Configuration:");
console.log("  BASE_URL:", BASE_URL);
console.log("  API_BASE_URL:", API_BASE_URL);
console.log("  EXPO_PUBLIC_API_URL:", process.env.EXPO_PUBLIC_API_URL);

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
});

api.interceptors.request.use(async (config) => {
  // Debug: Print outgoing request
  const token = await AsyncStorage.getItem("token");
  console.log("[API] Outgoing request:", {
    url: config.url,
    method: config.method,
    hasToken: !!token,
    headers: config.headers
  });

  // Ensure proper URL construction
  if (config.url && !config.url.startsWith('/')) {
    config.url = '/' + config.url;
  }

  if (token) {
    config.headers.Authorization = `Token ${token}`;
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
    console.log("✅ API Response Success:", {
      status: response.status,
      url: response.config.url,
      data: response.data
    });
    return response;
  },
  (error) => {
    console.error("❌ API Response Error:", {
      message: error.message,
      status: error.response?.status,
      url: error.config?.url,
      data: error.response?.data,
      fullError: error
    });
    return Promise.reject(error);
  }
);

// Payment API functions
export const paymentAPI = {
  // Razorpay
  createRazorpayOrder: (amount: number) =>
    api.post("/payments/razorpay/order/", { amount }),

  // Payment callbacks
  confirmPayment: (target_user_id: number) =>
    api.post("/payments/confirm-payment/", { target_user_id }),

  // Buy XP
  buyXP: (amount: number) =>
    api.post("/payments/buy-xp/", { amount }),
};

// Response interceptor to handle 401/403 errors globally
api.interceptors.response.use(
  response => response,
  async error => {
    if (error.response && (error.response.status === 401 || error.response.status === 403)) {
      // Remove token and redirect to login
      await AsyncStorage.removeItem('token');
      await AsyncStorage.removeItem('user_id');
      // Optional: Add any other user info keys you store
      // Redirect to login screen (React Navigation)
      if (typeof window !== 'undefined') {
        window.location.reload(); // For web fallback
      } else {
        // For React Native, emit an event or use navigation
        // DeviceEventEmitter.emit('forceLogout');
        // Or use a global navigation ref
      }
    }
    return Promise.reject(error);
  }
);

export default api;

export async function fetchBlockedUsers() {
  const res = await api.get('/users/blocked-users/');
  return res.data.blocked_users;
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