// Utility to derive a canonical WebSocket base URL for the app
// Priority:
// 1) EXPO_PUBLIC_WS_URL if set
// 2) Derive from API base by stripping /api and swapping scheme http->ws, https->wss

import { API_BASE_URL } from './api';

const normalizeBase = (base: string) => {
  // strip trailing /ws and trailing slashes
  return base.replace(/\/ws\/?$/, '').replace(/\/+$/, '');
};

const deriveWsBaseFromApi = () => {
  try {
    let apiOrigin = API_BASE_URL.replace(/\/?api\/?$/, '').replace(/\/+$/, '');
    const scheme = apiOrigin.startsWith('https') ? 'wss' : 'ws';
    const withoutScheme = apiOrigin.replace(/^https?:\/\//, '');
    return `${scheme}://${withoutScheme}`;
  } catch (_e) {
    // Safe production default
    return 'wss://campusconnect-backend-366k.onrender.com';
  }
};

export const getWsBaseUrl = (): string => {
  const envBase = (process.env.EXPO_PUBLIC_WS_URL as string) || '';
  const base = envBase || deriveWsBaseFromApi();
  return normalizeBase(base);
};

export const redactAuth = (url: string): string => url.replace(/(access|token)=([^&]+)/, '$1=[REDACTED]');
