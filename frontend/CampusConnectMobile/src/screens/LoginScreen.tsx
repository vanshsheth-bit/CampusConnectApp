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
    Alert.alert("Missing Fields", "Please enter both username and password.");
    return;
  }

  try {
    setLoading(true);
    
    if (__DEV__) {
      console.log("🔍 Login attempt starting...");
      console.log("  Username:", form.username);
      console.log("  API Base URL:", process.env.EXPO_PUBLIC_API_URL);
    }
    
    // Clear any existing token for fresh login
    await AsyncStorage.removeItem("@auth_token");
    await AsyncStorage.removeItem("@jwt_access");
    await AsyncStorage.removeItem("@jwt_refresh");
    await AsyncStorage.removeItem("user_id");

    const response = await api.post("/users/login/", {
      username: form.username,
      password: form.password,
    });

    if (__DEV__) {
      console.log("✅ Login Success");
    }

    const { token, access, refresh, username, intent, warnings, user_id } = response.data;

    // CRITICAL: Set tokens in specific order with delays
    if (access && refresh) {
      await setJwtTokens(access, refresh);
      // Also write to AsyncStorage immediately for cold-start fallback
      await AsyncStorage.setItem("@jwt_access", access);
      await AsyncStorage.setItem("@jwt_refresh", refresh);
    }
    if (token) {
      await AsyncStorage.setItem("@auth_token", token);
      await SecureKV.set("@auth_token", token);
    }

    // Wait for migration to complete
    await migrateTokensToSecureStore();

    // CRITICAL: Small delay to ensure SecureStore write completes
    await new Promise(resolve => setTimeout(resolve, 200));

    // NOW set axios headers (after tokens are persisted)
    if (access) {
      api.defaults.headers.common.Authorization = `Bearer ${access}` ;
    } else if (token) {
      api.defaults.headers.common.Authorization = `Token ${token}` ;
    }

    if (user_id) {
      await AsyncStorage.setItem("user_id", String(user_id));
    }

    // Small delay to ensure persistence before next calls
    await new Promise(resolve => setTimeout(resolve, 100));

    // Verify auth works before proceeding to app to avoid 401 cascades
    try {
      const verify = await api.get('/users/profile/');
      if (__DEV__) console.log('[Login][DEBUG] Auth verified. Profile loaded status:', verify.status);
    } catch (e: any) {
      if (__DEV__) console.error('[Login][ERROR] Auth verification failed after login:', e?.response?.status, e?.message);
      Alert.alert('Login Issue', 'Logged in, but failed to load your profile. Please try again.');
      setLoading(false);
      return;
    }

    // Register for push notifications and send token to backend
    

    let warningMessage = "";
    if (warnings && warnings.length > 0) {
      warningMessage = (warnings as string[]).map((w: string, i: number) => `• ${w}`).join("\n");
    }

    // ✅ Check if it's the user's first login
    const userFirstLoginKey = `user_${user_id}_first_login`;
    const hasUserLoggedInBefore = await AsyncStorage.getItem(userFirstLoginKey);

    Alert.alert(
      "Login Successful",
      warningMessage || `Welcome back, ${username}!`,
      [
        {
          text: "Continue",
          onPress: async () => {
            if (!hasUserLoggedInBefore) {
              // First time login for this user
              await AsyncStorage.setItem(userFirstLoginKey, "true");
              if (__DEV__) console.log("🎯 First-time user - navigating to Profile");
              navigation.reset({
                index: 0,
                routes: [{ name: "Profile" }],
              });
            } else {
              // Returning user
              if (__DEV__) console.log("🎯 Returning user - navigating to Tabs");
              
              // Send FCM token to backend after login
              if (__DEV__) console.log('[Login][DEBUG] Starting FCM setup process');
              try {
                if (__DEV__) console.log('[Login][DEBUG] About to call getFcmToken()');
                const fcmToken = await getFcmToken();
                if (__DEV__) console.log('[Login][DEBUG] getFcmToken() completed, token:', fcmToken ? 'received' : 'null');
                
                if (fcmToken) {
                  if (__DEV__) console.log('[Login][DEBUG] About to save FCM token to backend');
                  await saveFcmTokenToBackend(fcmToken);
                  if (__DEV__) console.log('[Login][DEBUG] FCM token saved to backend successfully');
                }
                
                // Set up notification listeners immediately after login
                if (__DEV__) console.log('[Login][DEBUG] About to setup notification listeners');
                setupNotificationListeners(remoteMessage => {
                  if (__DEV__) console.log('[FCM][FG][DEBUG] Foreground message received in LoginScreen handler');
                  // This callback will be called when a foreground message is received
                  if (remoteMessage && remoteMessage.notification) {
                    if (__DEV__) console.log('[FCM][FG][DEBUG] Processing notification in LoginScreen callback');
                  }
                });
                if (__DEV__) console.log('[Login][DEBUG] Notification listeners setup completed successfully');
              } catch (err) {
                if (__DEV__) console.error('[Login][ERROR] FCM setup failed:', err);
                if (__DEV__) console.warn('[Login] Unable to send FCM token:', err);
              }
              if (__DEV__) console.log('[Login][DEBUG] FCM setup process finished');
              
              // Navigate to main app
              navigation.reset({
                index: 0,
                routes: [{ name: "Tabs" }],
              });
            }
          },
        },
      ]
    );
  } catch (error: any) {
    if (__DEV__) console.error("❌ Login error details:", {
      message: error.message,
      response: error.response?.data,
      status: error.response?.status,
      url: error.config?.url,
      fullError: error
    });
    
    let errorMessage = "Something went wrong.";
    if (error.response?.data?.error) {
      errorMessage = error.response.data.error;
    } else if (error.message) {
      errorMessage = error.message;
    }
    
    Alert.alert("Login Failed", errorMessage);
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
