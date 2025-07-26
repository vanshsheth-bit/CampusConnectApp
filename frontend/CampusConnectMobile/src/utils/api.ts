// src/utils/api.ts

import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

const BASE_URL = "http://192.168.1.16:8000/api";

// Export the API base URL (without /api suffix for media files)
export const API_BASE_URL = "http://192.168.1.16:8000";

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("token");
  //console.log("📦 Swipe API - Token found:", token); 
  //console.log("DEBUG - Token:", token);
  if (token) {
    config.headers.Authorization = `Token ${token}`;
  }
  return config;
});

// Payment API functions
export const paymentAPI = {
  // Razorpay
  createRazorpayOrder: (amount: number) =>
    api.post("/payments/razorpay/order/", { amount }),

  // Cashfree
  createCashfreeOrder: (amount: number) =>
    api.post("/payments/cashfree/order/", { amount }),

  // Get Cashfree redirect URL
  getCashfreeRedirect: (order_id: string) =>
    api.get(`/payments/cashfree/redirect/?order_id=${order_id}`),

  // Get proper Cashfree payment URL
  getCashfreePaymentRedirect: (order_id: string) =>
    api.get(`/payments/cashfree/payment-redirect/?order_id=${order_id}`),

  // Payment callbacks
  confirmPayment: (target_user_id: number) =>
    api.post("/payments/confirm-payment/", { target_user_id }),

  cashfreeCallback: (order_id: string, payment_status: string, payment_id?: string) =>
    api.post("/payments/cashfree/callback/", { 
      order_id, 
      payment_status, 
      payment_id 
    }),

  // Buy XP
  buyXP: (amount: number) =>
    api.post("/payments/buy-xp/", { amount }),
};

export default api;

export async function fetchBlockedUsers() {
  const res = await api.get('/blocked-users/');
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