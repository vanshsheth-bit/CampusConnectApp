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

export default api;
