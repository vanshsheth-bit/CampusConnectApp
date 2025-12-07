import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
  ScrollView,
  KeyboardAvoidingView,
  ActivityIndicator,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/AppNavigator";
import { LinearGradient } from "expo-linear-gradient";
import DropDownPicker from "react-native-dropdown-picker";
// import * as ImagePicker from "expo-image-picker";
import api from "../utils/api";

type SignupScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, "Signup">;

export default function SignupScreen() {
  const navigation = useNavigation<SignupScreenNavigationProp>();

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    otp: "",
    password: "",
    confirmPassword: "",
    gender: "",
    intent: "",
    college: "",
    referralCode: "",
    // collegeIdPhoto: null as any, // disabled per requirement
    college_name: "",
    year: "",
    branch: "",
  });

  const [otpStatus, setOtpStatus] = useState<"idle" | "sent" | "verified">("idle");
  const [otpLoading, setOtpLoading] = useState(false);

  const [intentOpen, setIntentOpen] = useState(false);
  const [collegeOpen, setCollegeOpen] = useState(false);
  const [genderOpen, setGenderOpen] = useState(false);
  const [collegeLoading, setCollegeLoading] = useState(false);

  const [intentItems, setIntentItems] = useState([
    { label: "Dating 💘", value: "DATING" },
    { label: "Friendship 🧑‍🤝‍🧑", value: "FRIEND" },
    { label: "Studying 📚", value: "STUDY" },
  ]);

  const [collegeItems, setCollegeItems] = useState<{ label: string; value: string }[]>([]);
  const [showCustomCollege, setShowCustomCollege] = useState(false);
  const [genderItems] = useState([
    { label: "Male", value: "M" },
    { label: "Female", value: "F" },
    { label: "Other", value: "O" },
  ]);

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});

  useEffect(() => {
    const fetchColleges = async () => {
      setCollegeLoading(true);
      try {
        console.log("🔍 Fetching colleges...");
        console.log("🌐 API URL:", process.env.EXPO_PUBLIC_API_URL);
        console.log("🔍 Full URL:", `${process.env.EXPO_PUBLIC_API_URL}/users/colleges/`);
        
        const res = await api.get("/users/colleges/");
        console.log("✅ Raw API response:", res);
        console.log("✅ Response data:", res.data);
        console.log("✅ Response type:", typeof res.data);
        console.log("✅ Is array:", Array.isArray(res.data));
        
        // FIX: Ensure we have valid array data
        if (!res.data || !Array.isArray(res.data)) {
          console.error("❌ Invalid response format:", res.data);
          setCollegeItems([{ label: "Other (Enter your college)", value: "other" }]);
          return;
        }
        
        if (res.data.length === 0) {
          console.warn("⚠️ No colleges returned from API");
          setCollegeItems([{ label: "Other (Enter your college)", value: "other" }]);
          return;
        }
        
        // Map colleges to dropdown format
        const items = res.data.map((college: any) => {
          // Ensure we have required fields
          if (!college.id || !college.name) {
            console.warn("⚠️ Invalid college data:", college);
            return null;
          }
          return { 
            label: college.name, 
            value: String(college.id) 
          };
        }).filter((item): item is { label: string; value: string } => item !== null); // Remove null entries
        
        console.log("📋 Mapped college items:", items.length);
        console.log("📋 Sample items:", items.slice(0, 3));
        
        // Add "Other" option at the end
        items.push({ label: "Other (Enter your college)", value: "other" });
        
        console.log("📋 Final items count:", items.length);
        setCollegeItems(items);
        console.log("✅ College items set successfully");
        
      } catch (error: any) {
        console.error("❌ Colleges API error:", error);
        console.error("❌ Error message:", error.message);
        console.error("❌ Error response:", error.response?.data);
        console.error("❌ Error status:", error.response?.status);
        console.error("❌ Error config:", error.config?.url);
        
        // Fallback to just "Other" option
        setCollegeItems([{ label: "Other (Enter your college)", value: "other" }]);
      } finally {
        setCollegeLoading(false);
      }
    };
    
    fetchColleges();
  }, []);

  const handleChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // const pickImage = async () => {
  //   const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
  //   if (!permissionResult.granted) {
  //     Alert.alert("Permission Denied", "You need to allow media permissions.");
  //     return;
  //   }
  //   const result = await ImagePicker.launchImageLibraryAsync({
  //     mediaTypes: ImagePicker.MediaTypeOptions.Images,
  //     allowsEditing: true,
  //     quality: 0.7,
  //   });
  //   if (!result.canceled) {
  //     setFormData((prev) => ({ ...prev, collegeIdPhoto: result.assets[0] }));
  //   }
  // };

  const handleRequestOTP = async () => {
    if (!formData.email) {
      Alert.alert("Error", "Please enter your email first.");
      return;
    }

    setOtpLoading(true);
    try {
      console.log("🔍 Requesting OTP for:", formData.email);
      const response = await api.post("/users/request-otp/", { email: formData.email });
      console.log("✅ OTP request successful:", response.data);
      setOtpStatus("sent");
      Alert.alert("OTP Sent", "Check your email for the OTP.");
    } catch (error: any) {
      console.error("❌ OTP request failed:", error);
      let errorMessage = "Failed to send OTP. Please try again.";
      if (error.response?.data?.error) {
        errorMessage = error.response.data.error;
      }
      Alert.alert("Error", errorMessage);
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (!formData.otp) {
      Alert.alert("Error", "Please enter the OTP.");
      return;
    }

    setOtpLoading(true);
    try {
      await api.post("/users/verify-otp/", { email: formData.email, otp: formData.otp });
      setOtpStatus("verified");
      Alert.alert("Verified ✅", "Email verified successfully.");
    } catch (error: any) {
      Alert.alert("Error", "Invalid or expired OTP.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSignup = async () => {
    try {
      console.log("🚀 Starting registration process...");
      
      setErrors({});

      if (otpStatus !== "verified") {
        Alert.alert("Verify Email", "Please verify your email with OTP first.");
        return;
      }

      const {
        fullName,
        email,
        password,
        confirmPassword,
        gender,
        college,
        intent,
        referralCode,
        // collegeIdPhoto,
        college_name,
        year,
        branch,
      } = { ...formData, college_name: formData.college_name || "" };

      console.log("🔍 Validating form data...");
      console.log("  Full Name:", fullName);
      console.log("  Email:", email);
      console.log("  Gender:", gender);
      console.log("  College:", college);
      console.log("  Intent:", intent);
      console.log("  College Name:", college_name);

      let newErrors: { [key: string]: string } = {};
      if (!fullName) newErrors.fullName = "Full name is required.";
      if (!email) newErrors.email = "Email is required.";
      if (!password) newErrors.password = "Password is required.";
      if (!confirmPassword) newErrors.confirmPassword = "Confirm your password.";
      if (!gender) newErrors.gender = "Gender is required.";
      if (!college) newErrors.college = "College is required.";
      if (college === "other" && !college_name) newErrors.college_name = "Please enter your college name.";
      if (!intent) newErrors.intent = "Intent is required.";
      // if (!collegeIdPhoto) newErrors.collegeIdPhoto = "College ID photo is required."; // disabled requirement
      if (!year) newErrors.year = "Year is required.";
      if (!branch) newErrors.branch = "Branch is required.";
      if (password && confirmPassword && password !== confirmPassword) {
        newErrors.confirmPassword = "Passwords do not match.";
      }

      if (Object.keys(newErrors).length > 0) {
        console.log("❌ Validation errors:", newErrors);
        setErrors(newErrors);
        Alert.alert("Validation Error", Object.values(newErrors).join("\n"));
        return;
      }

      console.log("✅ Validation passed, creating FormData...");
      setLoading(true);

      const data = new FormData();
      data.append("username", fullName);
      data.append("email", email);
      data.append("password", password);
      data.append("gender", gender);
      data.append("intent", intent);
      
      console.log("🏫 Handling college field...");
      console.log("  College value:", college);
      console.log("  College name:", college_name);
      
      if (!college) {
        Alert.alert("Error", "Please select a college");
        setLoading(false);
        return;
      }
      
      if (college === "other") {
        if (!college_name.trim()) {
          Alert.alert("Error", "Please enter your college name when selecting 'Other'");
          setLoading(false);
          return;
        }
        data.append('college_name', college_name.trim());
        console.log("🏫 Sending custom college:", college_name.trim());
      } else if (college) {
        data.append('college', college);
        console.log("🏫 Sending college ID:", college);
      }
      
      if (referralCode) data.append("referral_code", referralCode);
      if (year) data.append("year", year);
      if (branch) data.append("branch", branch);

      // College ID upload disabled
      // if (collegeIdPhoto) {
      //   data.append("college_id_photo", {
      //     uri: collegeIdPhoto.uri,
      //     name: collegeIdPhoto.fileName || "college_id_photo.jpg",
      //     type: "image/jpeg",
      //   } as any);
      // }

      console.log("🚀 Sending registration request...");
      const response = await api.post("/users/register/", data, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      console.log("✅ Registration successful:", response.data);
      setLoading(false);
      Alert.alert("Success", "Account created successfully.", [
        { text: "OK", onPress: () => navigation.navigate("Login") },
      ]);
    } catch (error: any) {
      console.error("❌ Registration error:", error);
      console.error("❌ Error response:", error.response?.data);
      console.error("❌ Error message:", error.message);
      console.error("❌ Full error object:", error);
      
      setLoading(false);
      
      let msg = "Signup failed. Please try again.";
      if (error.response?.data) {
        const errData = error.response.data;
        if (typeof errData === "object") {
          const errorMessages = [];
          for (const [key, value] of Object.entries(errData)) {
            if (Array.isArray(value)) {
              errorMessages.push(`${key}: ${value.join(", ")}`);
            } else if (typeof value === "string") {
              errorMessages.push(`${key}: ${value}`);
            }
          }
          msg = errorMessages.join("\n");
        } else if (typeof errData === "string") {
          msg = errData;
        }
      } else if (error.message) {
        msg = error.message;
      }
      Alert.alert("Registration Error", msg);
    }
  };

  return (
    <LinearGradient colors={["#eef2ff", "#f5f3ff", "#f0f0ff"]} style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={{ zIndex: 3000 }}>
            <View style={styles.card}>
              <Text style={styles.title}>Create Account</Text>

              <TextInput
                placeholder="Full Name"
                value={formData.fullName}
                onChangeText={(text) => handleChange("fullName", text)}
                style={styles.input}
                placeholderTextColor="#9ca3af"
              />

              <TextInput
                placeholder="College Email"
                value={formData.email}
                onChangeText={(text) => handleChange("email", text)}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
                placeholderTextColor="#9ca3af"
              />

              <TouchableOpacity onPress={handleRequestOTP} style={styles.uploadButton}>
                <Text style={styles.uploadText}>
                  {otpStatus === "sent" ? "Resend OTP" : "Send OTP"}
                </Text>
              </TouchableOpacity>

              <TextInput
                placeholder="Enter OTP"
                value={formData.otp}
                onChangeText={(text) => handleChange("otp", text)}
                keyboardType="numeric"
                style={styles.input}
                placeholderTextColor="#9ca3af"
              />

              <TouchableOpacity onPress={handleVerifyOTP} style={styles.uploadButton}>
                {otpLoading ? (
                  <ActivityIndicator color="#4f46e5" />
                ) : (
                  <Text style={styles.uploadText}>Verify OTP</Text>
                )}
              </TouchableOpacity>

              <View style={{ zIndex: 3000 }}>
                <DropDownPicker
                  open={genderOpen}
                  value={formData.gender}
                  items={genderItems}
                  setOpen={setGenderOpen}
                  setValue={(callback) => {
                    if (typeof callback === 'function') {
                      const newValue = callback(formData.gender);
                      handleChange("gender", newValue);
                    }
                  }}
                  setItems={() => {}}
                  placeholder="Select Gender"
                  style={styles.dropdown}
                  dropDownContainerStyle={styles.dropdownContainer}
                  listMode="SCROLLVIEW"
                />
              </View>

              <View style={{ zIndex: 2000 }}>
                <DropDownPicker
                  open={intentOpen}
                  value={formData.intent}
                  items={intentItems}
                  setOpen={setIntentOpen}
                  setValue={(callback) => {
                    if (typeof callback === 'function') {
                      const newValue = callback(formData.intent);
                      handleChange("intent", newValue);
                    }
                  }}
                  setItems={() => {}}
                  placeholder="Select intent"
                  style={styles.dropdown}
                  dropDownContainerStyle={styles.dropdownContainer}
                  listMode="SCROLLVIEW"
                />
              </View>

              <View style={{ zIndex: 1000 }}>
                <DropDownPicker
                  open={collegeOpen}
                  value={formData.college}
                  items={collegeItems}
                  setOpen={setCollegeOpen}
                  setValue={(callback) => {
                    if (typeof callback === 'function') {
                      const newValue = callback(formData.college);
                      handleChange("college", newValue);
                      if (newValue === "other") {
                        setShowCustomCollege(true);
                        handleChange("college_name", "");
                      } else {
                        setShowCustomCollege(false);
                        handleChange("college_name", "");
                      }
                    }
                  }}
                  setItems={setCollegeItems}
                  placeholder="Select College"
                  searchable
                  searchPlaceholder="Search college..."
                  style={styles.dropdown}
                  dropDownContainerStyle={styles.dropdownContainer}
                  listMode="MODAL"
                  onChangeSearchText={(text) => handleChange("college_name", text)}
                  onSelectItem={() => handleChange("college_name", "")}
                />
              </View>

              {showCustomCollege && (
                <TextInput
                  placeholder="Enter your college name"
                  value={formData.college_name}
                  onChangeText={(text) => handleChange("college_name", text)}
                  style={styles.input}
                  placeholderTextColor="#9ca3af"
                />
              )}

              <TextInput
                placeholder="Referral Code (optional)"
                value={formData.referralCode}
                onChangeText={(text) => handleChange("referralCode", text)}
                style={styles.input}
                placeholderTextColor="#9ca3af"
              />

              {/** College ID upload disabled */}
              {false && (
                <TouchableOpacity onPress={undefined as any} style={styles.uploadButton} disabled={loading}>
                  <Text style={styles.uploadText}>
                    Upload College ID 📷
                  </Text>
                </TouchableOpacity>
              )}

              <TextInput
                placeholder="Password"
                value={formData.password}
                onChangeText={(text) => handleChange("password", text)}
                secureTextEntry
                style={styles.input}
                placeholderTextColor="#9ca3af"
              />
              <TextInput
                placeholder="Confirm Password"
                value={formData.confirmPassword}
                onChangeText={(text) => handleChange("confirmPassword", text)}
                secureTextEntry
                style={styles.input}
                placeholderTextColor="#9ca3af"
              />

              <TextInput
                placeholder="Year (e.g. 2nd, 3rd, Final)"
                value={formData.year}
                onChangeText={(text) => handleChange("year", text)}
                style={styles.input}
                placeholderTextColor="#9ca3af"
              />
              <TextInput
                placeholder="Branch (e.g. CSE, ECE, IT)"
                value={formData.branch}
                onChangeText={(text) => handleChange("branch", text)}
                style={styles.input}
                placeholderTextColor="#9ca3af"
              />

              <TouchableOpacity
                onPress={handleSignup}
                disabled={otpStatus !== "verified" || loading}
                style={[
                  styles.button,
                  { backgroundColor: otpStatus === "verified" ? "#4f46e5" : "#ccc" },
                ]}
              >
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Register</Text>}
              </TouchableOpacity>

              {otpStatus !== "verified" && (
                <Text style={{ color: "red", textAlign: "center", marginTop: 8 }}>
                  Please verify your email to enable registration.
                </Text>
              )}

              <TouchableOpacity onPress={() => navigation.navigate("Login")} style={styles.link}>
                <Text style={styles.linkText}>Already have an account? Login</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { backgroundColor: "rgba(255,255,255,0.9)", borderRadius: 20, padding: 24 },
  title: { fontSize: 28, fontWeight: "bold", color: "#4f46e5", textAlign: "center", marginBottom: 20 },
  input: {
    backgroundColor: "#f5f5f5",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    marginBottom: 14,
    color: "#111827",
  },
  dropdown: { backgroundColor: "#f5f5f5", borderRadius: 14, borderColor: "transparent", marginBottom: 16 },
  dropdownContainer: { borderRadius: 14, borderColor: "#ccc" },
  uploadButton: { backgroundColor: "#e0e7ff", padding: 12, borderRadius: 12, marginBottom: 12, alignItems: "center" },
  uploadText: { color: "#4f46e5", fontWeight: "bold" },
  button: { paddingVertical: 14, borderRadius: 14, alignItems: "center", marginTop: 10 },
  buttonText: { color: "#fff", fontWeight: "bold", fontSize: 16 },
  link: { marginTop: 20, alignItems: "center" },
  linkText: { color: "#4f46e5", fontSize: 14 },
});
