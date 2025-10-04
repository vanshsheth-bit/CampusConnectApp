import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Switch,
  Alert,
  ScrollView,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather, Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import axios from "axios";
import { RootStackParamList } from "../navigation/AppNavigator";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { setJwtTokens } from "../utils/api";
import { migrateTokensToSecureStore } from "../utils/secureStorage";
import { SecureKV } from "../utils/secureStorage";
import { API_BASE_URL } from "../utils/api";


type LoginScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, "Login">;



import { saveFcmTokenToBackend } from '../utils/fcm-api';
import { getFcmToken, setupNotificationListeners } from '../firebaseMessaging';
export default function LoginScreen() {
  const navigation = useNavigation<LoginScreenNavigationProp>();
  const [form, setForm] = useState({ username: "", password: "" });
  const [isDark, setIsDark] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Test API connection on component mount
  useEffect(() => {
    testApiConnection();
  }, []);

  const testApiConnection = async () => {
    try {
      if (__DEV__) {
        console.log("🔍 Testing API connection...");
        console.log("  Environment variables:");
        console.log("    EXPO_PUBLIC_API_URL:", process.env.EXPO_PUBLIC_API_URL);
        console.log("    EXPO_PUBLIC_API_BASE_URL:", process.env.EXPO_PUBLIC_API_BASE_URL);
      }
      
      // Test basic connection to Django admin
      const response = await fetch(`${API_BASE_URL}/admin/`);
      if (__DEV__) {
        console.log("✅ Basic connection test:", response.status);
      }
      
      // Test a simple API endpoint that doesn't require authentication
      try {
        const apiResponse = await api.get("/users/colleges/");
        if (__DEV__) {
          console.log("✅ API connection test successful:", apiResponse.status);
        }
      } catch (apiError: any) {
        if (__DEV__) {
          console.log("⚠️ API test failed, trying without auth...");
        }
        // Try without authentication
        const noAuthResponse = await fetch(`${API_BASE_URL}/api/users/colleges/`);
        if (__DEV__) {
          console.log("✅ No-auth API test:", noAuthResponse.status);
        }
        if (noAuthResponse.ok) {
          const data = await noAuthResponse.text();
          if (__DEV__) {
            console.log("✅ API response:", data.substring(0, 100) + "...");
          }
        }
      }
    } catch (error) {
      if (__DEV__) {
        console.error("❌ API connection test failed:", error);
      }
    }
  };

  const handleLogin = async () => {
    if (!form.username.trim() || !form.password.trim()) {
      Alert.alert('Missing Fields', 'Please enter both username and password.');
      return;
    }

    try {
      setLoading(true);
      console.log('[LOGIN][1] Starting login request');

      // 1. Login request
      const response = await api.post('/users/login/', {
        username: form.username,
        password: form.password,
      });
      console.log('[LOGIN][2] Login response received');

      const { token, access, refresh, user_id } = response.data;
      console.log('[LOGIN][3] Extracted tokens:', { 
        hasToken: !!token, 
        hasAccess: !!access, 
        hasRefresh: !!refresh,
        userId: user_id 
      });

      // 2. Clear old tokens FIRST
      console.log('[LOGIN][4] Starting token persistence...');
      await Promise.all([
        SecureKV.delete('@jwt_access'),
        SecureKV.delete('@jwt_refresh'),
        SecureKV.delete('@auth_token'),
      ]);

      // 3. Write new tokens with VERIFICATION
      console.log('[LOGIN][5.1] Writing JWT tokens...');
      if (access && refresh) {
        await setJwtTokens(access, refresh);
        console.log('[LOGIN][5.2] JWT tokens written via setJwtTokens');
        
        // Additional fallback write to AsyncStorage
        console.log('[LOGIN][5.3] Writing JWT to AsyncStorage as fallback...');
        await AsyncStorage.setItem('@jwt_access', access);
        await AsyncStorage.setItem('@jwt_refresh', refresh);
        console.log('[LOGIN][5.4] Fallback write complete');
      }

      console.log('[LOGIN][4.1] Writing legacy token to AsyncStorage...');
      if (token) {
        await AsyncStorage.setItem('@auth_token', token);
        console.log('[LOGIN][4.2] Writing legacy token to SecureKV...');
        await SecureKV.set('@auth_token', token);
        console.log('[LOGIN][4.3] Legacy token written successfully');
      }

      // 4. CRITICAL: Wait for storage to stabilize and migrate
      console.log('[LOGIN][6] Starting token migration...');
      await migrateTokensToSecureStore();
      console.log('[LOGIN][7] Migration complete');
      
      // Additional stabilization delay
      console.log('[LOGIN][8] Waiting 200ms for storage stabilization...');
      await new Promise(resolve => setTimeout(resolve, 200));
      console.log('[LOGIN][9] Delay complete');

      // 5. VERIFY tokens are actually readable before proceeding
      console.log('[LOGIN][10] Verifying token storage...');
      const verifyAccess = await SecureKV.get('@jwt_access');
      const verifyLegacy = await SecureKV.get('@auth_token');
      const asyncAccess = await AsyncStorage.getItem('@jwt_access');
      const asyncLegacy = await AsyncStorage.getItem('@auth_token');
      
      console.log('[LOGIN][11] Verification results:', {
        secureAccess: verifyAccess ? 'PRESENT' : 'NULL',
        secureLegacy: verifyLegacy ? 'PRESENT' : 'NULL',
        asyncAccess: asyncAccess ? 'PRESENT' : 'NULL',
        asyncLegacy: asyncLegacy ? 'PRESENT' : 'NULL'
      });

      if (!verifyAccess && !verifyLegacy && !asyncAccess && !asyncLegacy) {
        throw new Error('Token persistence verification failed. Please try again.');
      }

      // 6. Set axios headers
      console.log('[LOGIN][12] Setting axios Authorization header...');
      if (access) {
        api.defaults.headers.common.Authorization = `Bearer ${access}` ;
        console.log('[LOGIN][12.1] Set Bearer token in axios');
      } else if (token) {
        api.defaults.headers.common.Authorization = `Token ${token}` ;
        console.log('[LOGIN][12.2] Set Token in axios');
      }

      // 7. Save user_id
      console.log('[LOGIN][13] Saving user_id to AsyncStorage...');
      if (user_id) {
        await AsyncStorage.setItem('user_id', String(user_id));
        console.log('[LOGIN][14] user_id saved');
      }

      // 8. Verify auth works with a test API call
      try {
        console.log('[LOGIN][15] Verifying auth with profile API...');
        const profileResponse = await api.get('/users/profile/');
        console.log('[LOGIN][16] Auth verification SUCCESS, status:', profileResponse.status);
      } catch (authError: any) {
        console.error('[LOGIN][ERROR] Auth verification failed:', authError.response?.status);
        throw new Error('Login succeeded but authentication verification failed. Please try logging in again.');
      }

      // 9. Setup FCM (non-blocking)
      console.log('[LOGIN][17] Proceeding to navigation...');
      try {
        const fcmToken = await getFcmToken();
        if (fcmToken) {
          await saveFcmTokenToBackend(fcmToken);
        }
        setupNotificationListeners(() => {});
      } catch (fcmErr) {
        console.warn('[Login] FCM setup failed (non-critical):', fcmErr);
      }

      // 10. Navigate - AuthManager will now find tokens
      navigation.reset({
        index: 0,
        routes: [{ name: 'Tabs' }],
      });

    } catch (error: any) {
      console.error('[LOGIN][ERROR] Login failed:', error);
      let errorMessage = 'Login failed. Please try again.';
      
      if (error.response) {
        if (error.response.status === 401) {
          errorMessage = 'Invalid username or password.';
        } else if (error.response.data?.error) {
          errorMessage = error.response.data.error;
        }
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      Alert.alert('Login Failed', errorMessage);
    } finally {
      setLoading(false);
    }
  };



  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: isDark ? "#0f172a" : "#eef2ff" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.bgShapeBlue} />
      <View style={styles.bgShapePurple} />

      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.title, isDark && { color: "#e0e7ff" }]}>Flindle</Text>
        <Text style={[styles.subtitle, isDark && { color: "#94a3b8" }]}>
          Find friends, study partners or love — all on campus
        </Text>

        <BlurView intensity={80} tint={isDark ? "dark" : "light"} style={styles.formCard}>
          {/* Email */}
          <View style={styles.inputWrapper}>
            <Feather name="mail" size={18} color="#475569" style={styles.icon} />
            <TextInput
              placeholder="username"
              placeholderTextColor="#94a3b8"
              value={form.username}
              onChangeText={(text) => setForm({ ...form, username: text })}
              keyboardType="email-address"
              autoCapitalize="none"
              style={[styles.input, isDark && styles.inputDark]}
            />
          </View>

          {/* Password */}
          <View style={styles.inputWrapper}>
            <Feather name="lock" size={18} color="#475569" style={styles.icon} />
            <TextInput
              placeholder="Enter your password"
              placeholderTextColor="#94a3b8"
              secureTextEntry={showPassword}
              value={form.password}
              onChangeText={(text) => setForm({ ...form, password: text })}
              style={[styles.input, isDark && styles.inputDark]}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eye}>
              <Feather name={showPassword ? "eye-off" : "eye"} size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          {/* Login Button */}
          <LinearGradient
            colors={["#3b82f6", "#8b5cf6"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.submitBtnBox}
          >
            <TouchableOpacity style={styles.submitBtn} onPress={handleLogin} disabled={loading}>
              <Text style={styles.submitText}>{loading ? "Logging in..." : "Login"}</Text>
            </TouchableOpacity>
          </LinearGradient>

          {/* Signup Link */}
          <TouchableOpacity onPress={() => navigation.navigate("Signup")} style={styles.switchLink}>
            <Text style={{ color: "#6366f1" }}>Don't have an account? Register</Text>
          </TouchableOpacity>
        </BlurView>

        {/* Dark Mode Toggle */}
        <View style={styles.darkToggle}>
          <Ionicons name="sunny" size={18} color={isDark ? "#94a3b8" : "#facc15"} />
          <Switch
            value={isDark}
            onValueChange={setIsDark}
            trackColor={{ true: "#8b5cf6", false: "#94a3b8" }}
            thumbColor={isDark ? "#7c3aed" : "#f1f5f9"}
          />
          <Ionicons name="moon" size={18} color={isDark ? "#60a5fa" : "#475569"} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: "center" },
  title: { fontSize: 32, fontWeight: "900", textAlign: "center", color: "#1e3a8a", marginBottom: 6 , justifyContent: "flex-start"},
  subtitle: { textAlign: "center", color: "#475569", marginBottom: 24 },
  bgShapeBlue: {
    position: "absolute",
    width: 150,
    height: 150,
    backgroundColor: "#93c5fd",
    borderRadius: 999,
    top: -50,
    left: -50,
    opacity: 0.3,
  },
  bgShapePurple: {
    position: "absolute",
    width: 200,
    height: 200,
    backgroundColor: "#c4b5fd",
    borderRadius: 999,
    bottom: -60,
    right: -60,
    opacity: 0.3,
  },
  formCard: {
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 24,
    padding: 24,
    marginBottom: 16,
  },
  inputWrapper: { position: "relative", marginBottom: 16 },
  icon: { position: "absolute", left: 16, top: 16 },
  input: {
    height: 52,
    paddingLeft: 48,
    paddingRight: 48,
    borderRadius: 16,
    backgroundColor: "#ffffff",
    fontSize: 15,
    color: "#0f172a",
  },
  inputDark: { backgroundColor: "#1e293b", color: "#e2e8f0" },
  eye: { position: "absolute", right: 16, top: 16 },
  submitBtnBox: { borderRadius: 20, overflow: "hidden", marginTop: 10 },
  submitBtn: { paddingVertical: 14, alignItems: "center" },
  submitText: { color: "#ffffff", fontWeight: "700", fontSize: 16 },
  switchLink: { marginTop: 16, alignItems: "center" },
  darkToggle: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 24, gap: 12 },
});
