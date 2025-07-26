// =========================
// ✅ Final: YourProfileScreen.tsx
// =========================

"use client";

import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import DropDownPicker from "react-native-dropdown-picker";
import { LinearGradient } from "expo-linear-gradient";
import api from "../utils/api";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';

interface ProfileResponse {
  id: number;
  username: string;
  email: string;
  bio: string;
  gender: string;
  intent: string;
  hobbies: string;
  profile_photo: string;
  extra_photos: Array<{
    id: number;
    image: string;
    uploaded_at: string;
    order: number;
  }>;
  college_name: string;
  referral_code?: string;
  is_verified: boolean;
}

export default function YourProfileScreen() {
const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [gender, setGender] = useState("");
  const [intent, setIntent] = useState("");
  const [hobbies, setHobbies] = useState("");
  const [email, setEmail] = useState("");
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);

  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [extraPhotos, setExtraPhotos] = useState<string[]>([]);
  
  // Track photo data with IDs for proper deletion
  const [photoData, setPhotoData] = useState<Array<{id: number, image: string}>>([]);
  const [deletedPhotoIds, setDeletedPhotoIds] = useState<number[]>([]);

  const [genderOpen, setGenderOpen] = useState(false);
  const [intentOpen, setIntentOpen] = useState(false);

  const [genderOptions, setGenderOptions] = useState<{ label: string; value: string }[]>([]);
  const [intentOptions, setIntentOptions] = useState<{ label: string; value: string }[]>([]);

  const [missingFields, setMissingFields] = useState<{ [key: string]: boolean }>({});

  useEffect(() => {
    const init = async () => {
      const token = await AsyncStorage.getItem("token");
      if (token) {
        await fetchChoices();
        await fetchProfile();
      } else {
        console.log("No token found yet. Will retry shortly...");
      }
    };

    // Give a small delay to let token storage complete after login
    const timeout = setTimeout(init, 300);

    return () => clearTimeout(timeout);
  }, []);




  const fetchChoices = async () => {
    try {
      const res = await api.get("http://192.168.1.16:8000/api/choices/");
      setGenderOptions(res.data.gender_choices);
      setIntentOptions(res.data.intent_choices);
    } catch (err) {
      console.error("Failed to fetch dropdown choices:", err);
    }
  };

  const fetchProfile = useCallback(async () => {
    try {
      const { data } = await api.get<ProfileResponse>("http://192.168.1.16:8000/api/profile/");
      setFullName(data.username);
      setBio(data.bio || "");
      setGender(data.gender);
      setIntent(data.intent);
      setHobbies(data.hobbies || "");
      setEmail(data.email);
      setReferralCode(data.referral_code ?? null);
      setIsVerified(data.is_verified);
      // Ensure profile photo URL is absolute
      const profilePhotoUrl = data.profile_photo || "";
      setProfilePhoto(profilePhotoUrl.startsWith('http') ? profilePhotoUrl : `http://192.168.1.16:8000${profilePhotoUrl}`);
      // Store photo data with IDs for proper deletion tracking
      const photos = (data.extra_photos || []).map(photo => ({
        id: photo.id,
        image: photo.image.startsWith('http') ? photo.image : `http://192.168.1.16:8000${photo.image}`
      }));
      setPhotoData(photos);
      
      // Extract image URLs for display - filter out invalid URLs and limit to 6
      const validPhotoUrls = photos
        .map(photo => photo.image)
        .filter(uri => uri && uri.trim() !== '' && !uri.includes("fallback"))
        .slice(0, 6);
      
      setExtraPhotos(validPhotoUrls);
      
      // Reset deleted photo IDs when fetching fresh data
      setDeletedPhotoIds([]);
    } catch (error) {
      console.error("Profile fetch error:", error);
      Alert.alert("Error", "Unable to load profile.");
    }
  }, []);

  // Refresh profile when screen comes into focus (but don't override local changes)
  useFocusEffect(
    useCallback(() => {
      const checkTokenAndFetch = async () => {
        const token = await AsyncStorage.getItem("token");
        if (token && extraPhotos.length === 0 && !profilePhoto) {
          // Only fetch if we don't have any local data
          fetchProfile();
        }
      };
      checkTokenAndFetch();
    }, [fetchProfile, extraPhotos.length, profilePhoto])
  );

  const requestPermission = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission required", "Camera roll permission is required!");
      return false;
    }
    return true;
  };

  const pickProfilePhoto = async () => {
    if (!(await requestPermission())) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled) setProfilePhoto(result.assets[0].uri);
  };

  const pickGalleryPhotos = async () => {
    if (!(await requestPermission())) return;
    const remaining = 6 - extraPhotos.length;
    if (remaining <= 0) {
      Alert.alert("Limit reached", "You can upload up to 6 photos.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (!result.canceled) {
      const newPhotos = result.assets.map((a) => a.uri);
      setExtraPhotos([...extraPhotos, ...newPhotos]);
    }
  };

  const removePhoto = (photoUrl: string) => {
    // Find the photo data to get the ID
    const photoToRemove = photoData.find(photo => photo.image === photoUrl);
    if (photoToRemove) {
      // Add to deleted IDs if it's a server photo (has ID)
      setDeletedPhotoIds(prev => [...prev, photoToRemove.id]);
    }
    
    // Remove from display
    setExtraPhotos(extraPhotos.filter((u) => u !== photoUrl));
  };

  const onSubmit = async () => {
    const errors: { [key: string]: boolean } = {
      fullName: !fullName.trim(),
      gender: !gender,
      intent: !intent,
    };
    setMissingFields(errors);
    if (Object.values(errors).some(Boolean)) {
      Alert.alert("Validation", "Please fill all required fields.");
      return;
    }

    try {
      setSubmitting(true);
      const form = new FormData();
      form.append("bio", bio || "");
      form.append("hobbies", hobbies || "");
      form.append("gender", gender);
      form.append("intent", intent);

      // Only append profile photo if it's a new file (starts with file://)
      if (profilePhoto?.startsWith("file://")) {
        form.append("profile_photo", {
          uri: profilePhoto,
          name: "profile.jpg",
          type: "image/jpeg",
        } as any);
      }

      // Only append new extra photos (those that start with file://)
      extraPhotos.forEach((uri) => {
        if (uri.startsWith("file://")) {
          form.append("extra_photos", {
            uri,
            name: `photo.jpg`,
            type: "image/jpeg",
          } as any);
        }
      });

      // Send deleted photo IDs to backend
      deletedPhotoIds.forEach(photoId => {
        form.append("delete_photo_ids", photoId.toString());
      });

      await api.put("/profile/", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      Alert.alert("Success", "Profile updated successfully.");
      
      // Refresh profile data to ensure UI reflects server state
      await fetchProfile();

    } catch (err) {
      console.error("Profile update error:", err);
      Alert.alert("Error", "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };


  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={pickProfilePhoto} activeOpacity={0.8}>
          <Image
            source={profilePhoto ? { uri: profilePhoto } : require("../assets/placeholder-profile.png")}
            style={styles.avatar}
            defaultSource={require("../assets/placeholder-profile.png")}
            onError={() => console.log("Profile photo failed to load")}
          />
          <Text style={styles.changePhotoTxt}>Change Photo</Text>
        </TouchableOpacity>

        <View style={styles.nameRow}>
          <TextInput
            placeholder="Full Name"
            value={fullName}
            onChangeText={setFullName}
            style={[styles.nameInput, missingFields.fullName && styles.errorInput]}
          />
          {isVerified && <Text style={styles.badge}>✔︎</Text>}
        </View>

        <Text style={styles.readOnlyLabel}>Email</Text>
        <Text style={styles.readOnlyValue}>{email}</Text>

        {referralCode && (
          <>
            <Text style={styles.readOnlyLabel}>Referral Code</Text>
            <Text style={styles.readOnlyValue}>{referralCode}</Text>
          </>
        )}

        <DropDownPicker
          open={genderOpen}
          value={gender}
          items={genderOptions}
          setOpen={setGenderOpen}
          setValue={setGender}
          setItems={setGenderOptions}
          zIndex={1000}
          placeholder="Select Gender"
          style={[styles.dropdown, missingFields.gender && styles.errorInput]}
        />

        <DropDownPicker
          open={intentOpen}
          value={intent}
          items={intentOptions}
          setOpen={setIntentOpen}
          setValue={setIntent}
          setItems={setIntentOptions}
          zIndex={900}
          placeholder="Select Intent"
          style={[styles.dropdown, missingFields.intent && styles.errorInput]}
        />

        <TextInput
          placeholder="Bio"
          value={bio}
          onChangeText={setBio}
          multiline
          style={styles.bioInput}
        />

        <TextInput
          placeholder="Hobbies (comma-separated)"
          value={hobbies}
          onChangeText={setHobbies}
          style={styles.textInput}
        />

        <View style={styles.galleryHeader}>
          <Text style={styles.sectionTitle}>Gallery Photos ({extraPhotos.length}/6)</Text>
          {extraPhotos.length < 6 && (
            <TouchableOpacity onPress={pickGalleryPhotos}>
              <Text style={styles.addMoreTxt}>+ Add</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.galleryContainer}>
          {extraPhotos.length > 0 ? (
            <FlatList
              data={extraPhotos}
              keyExtractor={(uri) => uri}
              renderItem={({ item }) => (
                <View style={styles.galleryItem}>
                  <Image 
                    source={{ uri: item }} 
                    style={styles.galleryImage}
                    defaultSource={require("../assets/placeholder-profile.png")}
                    onError={() => console.log("Gallery photo failed to load")}
                  />
                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() => removePhoto(item)}
                  >
                    <Text style={styles.removeTxt}>×</Text>
                  </TouchableOpacity>
                </View>
              )}
              numColumns={3}
              scrollEnabled={false}
              contentContainerStyle={styles.galleryList}
            />
          ) : (
            <View style={styles.emptyGalleryContainer}>
              <Text style={styles.emptyGalleryText}>No photos added yet</Text>
              <Text style={styles.emptyGallerySubtext}>Add photos to showcase yourself</Text>
            </View>
          )}
        </View>

        <TouchableOpacity disabled={submitting} onPress={onSubmit} style={styles.submitWrap}>
          <LinearGradient colors={["#6EE7B7", "#3B82F6"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.submitBtn}>
            <Text style={styles.submitTxt}>{submitting ? "Saving..." : "Save Changes"}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  scroll: { padding: 20, paddingBottom: 280 }, // Increased bottom padding for mobile nav + bottom nav
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignSelf: "center",
    borderWidth: 2,
    borderColor: "#E5E7EB",
    marginTop: 20
  },
  changePhotoTxt: { textAlign: "center", marginTop: 8, color: "#3B82F6" },
  nameRow: { flexDirection: "row", alignItems: "center", marginTop: 16 },
  nameInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: "600",
    borderBottomWidth: 1,
    borderColor: "#E5E7EB",
    paddingVertical: 4,
  },
  badge: { marginLeft: 8, fontSize: 20, color: "#10B981" },
  readOnlyLabel: { marginTop: 20, color: "#6B7280", fontSize: 12 },
  readOnlyValue: { fontSize: 16, color: "#111827", marginTop: 2 },
  dropdown: { borderColor: "#E5E7EB", marginTop: 18 },
  bioInput: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    padding: 12,
    marginTop: 18,
    minHeight: 100,
    textAlignVertical: "top",
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    padding: 12,
    marginTop: 18,
  },
  errorInput: {
    borderColor: "#EF4444",
    borderWidth: 1.5,
  },
  galleryHeader: {
    marginTop: 24,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontSize: 16, fontWeight: "600" },
  addMoreTxt: { color: "#3B82F6", fontSize: 14 },
  galleryContainer: {
    marginTop: 16,
    marginBottom: 60,
  },
  galleryList: {
    paddingBottom: 20,
  },
  galleryItem: {
    width: "30%",
    aspectRatio: 1,
    margin: "1.5%",
    borderRadius: 8,
    overflow: "hidden",
  },
  galleryImage: { flex: 1 },
  removeBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.7)",
    borderRadius: 15,
    width: 30,
    height: 30,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  removeTxt: { color: "#fff", fontSize: 16, lineHeight: 16 },
  submitWrap: { marginTop: 32, marginBottom: 80 },
  submitBtn: {
    paddingVertical: 14,
    borderRadius: 30,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  submitTxt: { color: "#fff", textAlign: "center", fontSize: 16, fontWeight: "600" },
  emptyGalleryContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#e5e7eb",
    borderStyle: "dashed",
  },
  emptyGalleryText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#6b7280",
    marginBottom: 4,
  },
  emptyGallerySubtext: {
    fontSize: 14,
    color: "#9ca3af",
  },
});
