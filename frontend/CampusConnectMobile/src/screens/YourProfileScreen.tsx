// =========================
// Modern YourProfileScreen.tsx (single file, new UI, backend logic preserved)
// =========================
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Share,
  ActivityIndicator,
} from 'react-native';
import { TouchableOpacity as GHTouchableOpacity } from 'react-native-gesture-handler';
import * as ImagePicker from 'expo-image-picker';
import DropDownPicker from 'react-native-dropdown-picker';
import { LinearGradient } from 'expo-linear-gradient';
import api from '../utils/api';
import { API_BASE_URL } from '../utils/api';
import { getImageUrl, getProfileImageSource } from '../utils/imageUtils';
import DraggableFlatList, { RenderItemParams, NestableScrollContainer, NestableDraggableFlatList } from 'react-native-draggable-flatlist';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import ProfileSkeleton from '../components/ProfileSkeleton';

// Toggle verbose debugging for photo drag-and-drop
const DEBUG_PHOTOS = true;

interface ProfileResponse {
  id: number;
  username: string;
  email: string;
  bio: string;
  gender: string;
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
  year?: string;
  branch?: string;
}

import { useTheme } from '../context/ThemeContext';

export default function YourProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesRefDark : stylesRef;

  // State
  const [submitting, setSubmitting] = useState(false);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [uploadedPhotos, setUploadedPhotos] = useState<Array<{id: number, image: string, order: number}>>([]);
  const [pendingPhotos, setPendingPhotos] = useState<string[]>([]);
  const [photoData, setPhotoData] = useState<Array<{id: number, image: string, order: number}>>([]);
  const [allPhotos, setAllPhotos] = useState<Array<{id: string, image: string, isPending: boolean, order: number, originalId?: number | null}>>([]);
  const [deletedPhotoIds, setDeletedPhotoIds] = useState<number[]>([]);
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [gender, setGender] = useState('');
  const [hobbies, setHobbies] = useState('');
  const [email, setEmail] = useState('');
  const [year, setYear] = useState('');
  const [branch, setBranch] = useState('');
  const [college, setCollege] = useState('');
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [genderOpen, setGenderOpen] = useState(false);
  const [genderOptions, setGenderOptions] = useState<{ label: string; value: string }[]>([]);
  const [missingFields, setMissingFields] = useState<{ [key: string]: boolean }>({});

// Additional minimal styles for draggable container
const additionalStyles = StyleSheet.create({
  draggableContainer: {
    flex: 1,
    zIndex: 1,
  },
});
  const [referralCopied, setReferralCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  // Update combined photo list whenever uploadedPhotos or pendingPhotos change
  useEffect(() => {
    const combined = [
      ...uploadedPhotos.map((photo, index) => ({
        id: `uploaded-${photo.id}`,
        image: photo.image,
        isPending: false,
        order: photo.order || index,
        originalId: photo.id
      })),
      ...pendingPhotos.map((photo, index) => ({
        id: `pending-${index}`,
        image: photo,
        isPending: true,
        order: uploadedPhotos.length + index,
        originalId: null
      }))
    ].sort((a, b) => a.order - b.order);
    
    setAllPhotos(combined);
  }, [uploadedPhotos, pendingPhotos, loading]);

  // Load cached profile for instant render
  useEffect(() => {
    const loadCacheAndInit = async () => {
      try {
        const cached = await AsyncStorage.getItem('profile_cache');
        if (cached) {
          const data = JSON.parse(cached);
          setProfile(data);
          setFullName(data.username);
          setBio(data.bio || '');
          setGender(data.gender);
          setHobbies(data.hobbies || '');
          setEmail(data.email);
          setYear(data.year || '');
          setBranch(data.branch || '');
          setCollege(data.college_name || '');
          setReferralCode(data.referral_code ?? null);
          setIsVerified(data.is_verified);
          setProfilePhoto(data.profile_photo || '');
          const photos = (data.extra_photos || []).map((photo: any) => ({ id: photo.id, image: photo.image, order: photo.order || 0 })).filter((photo: any) => photo.image);
          setUploadedPhotos(photos.slice(0, 6));
        }
      } catch (e) {
        // Ignore cache errors
      } finally {
        setLoading(false);
      }
    };
    loadCacheAndInit();
  }, []);

  // Fetch profile and choices
  useEffect(() => {
    const init = async () => {
      const token = await AsyncStorage.getItem('@auth_token');
      if (token) {
        await fetchChoices();
        await fetchProfile();
      }
    };
    init();
  }, []);

  const fetchChoices = async () => {
    try {
      const res = await api.get('/users/choices/');
      setGenderOptions(res.data.gender_choices);
    } catch (err) {
      console.error('Failed to fetch dropdown choices:', err);
    }
  };

  const fetchProfile = useCallback(async () => {
    try {
      const { data } = await api.get<ProfileResponse>('/users/profile/');
      setProfile(data);
      setFullName(data.username);
      setBio(data.bio || '');
      setGender(data.gender);
      setHobbies(data.hobbies || '');
      setEmail(data.email);
      setYear(data.year || '');
      setBranch(data.branch || '');
      setCollege(data.college_name || '');
      setReferralCode(data.referral_code ?? null);
      setIsVerified(data.is_verified);
      const profilePhotoUrl = data.profile_photo || '';
      setProfilePhoto(profilePhotoUrl);
      const photos = (data.extra_photos || []).map((photo: any) => ({
        id: photo.id,
        image: photo.image,
        order: photo.order || 0
      })).filter((photo: any) => photo.image);
      setUploadedPhotos(photos.slice(0, 6));
      setPendingPhotos([]);
      setDeletedPhotoIds([]);
      // Save to cache for instant UI next time
      await AsyncStorage.setItem('profile_cache', JSON.stringify(data));
    } catch (error) {
      console.error('Profile fetch error:', error);
      Alert.alert('Error', 'Unable to load profile.');
    }
  }, []);

  // Image pickers and upload logic
  const requestPermission = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Camera roll permission is required!');
      return false;
    }
    return true;
  };

  const pickProfilePhoto = async () => {
    try {
      if (!(await requestPermission())) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setProfilePhoto(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error picking profile photo:', error);
      Alert.alert('Error', 'Failed to pick profile photo. Please try again.');
    }
  };

  const pickGalleryPhotos = async () => {
    try {
      if (!(await requestPermission())) return;
      const remaining = 6 - (uploadedPhotos.length + pendingPhotos.length);
      if (remaining <= 0) {
        Alert.alert('Limit reached', 'You can upload up to 6 photos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
      });
      if (!result.canceled && result.assets) {
        const newPhotos = result.assets.map((a) => a.uri);
        setPendingPhotos([...pendingPhotos, ...newPhotos]);
      }
    } catch (error) {
      console.error('Error picking gallery photos:', error);
      Alert.alert('Error', 'Failed to pick photos. Please try again.');
    }
  };

  const removePhoto = (uri: string) => {
    if (uri.startsWith('file://')) {
      setPendingPhotos(prev => prev.filter(p => p !== uri));
    } else {
      const photoToDelete = uploadedPhotos.find(p => p.image === uri);
      if (photoToDelete) {
        setDeletedPhotoIds(prev => [...prev, photoToDelete.id]);
        setUploadedPhotos(prev => prev.filter(p => p.image !== uri));
      }
    }
  };

  // Handle photo reordering
  const handlePhotoReorder = (data: Array<{id: string, image: string, isPending: boolean, order: number, originalId?: number | null}>) => {
    if (DEBUG_PHOTOS) {
      console.log('🟡 onDragEnd data order (all):', data.map((d, i) => ({ idx: i, id: d.id, pending: d.isPending, orig: d.originalId })));
    }
    setAllPhotos(data);
    
    // Update the order for uploaded photos
    const reorderedUploaded = data
      .filter(item => !item.isPending && item.originalId)
      .map((item, index) => ({
        id: item.originalId!,
        image: item.image,
        order: index
      }));
    
    if (DEBUG_PHOTOS) {
      console.log('🟢 Uploaded reorder ->', reorderedUploaded);
    }
    setUploadedPhotos(reorderedUploaded);
    
    // Update pending photos order
    const reorderedPending = data
      .filter(item => item.isPending)
      .map(item => item.image);
    
    if (DEBUG_PHOTOS) {
      console.log('🔵 Pending reorder ->', reorderedPending);
    }
    setPendingPhotos(reorderedPending);
  };

  // Render draggable photo item
  const renderPhotoItem = ({ item, drag, isActive }: RenderItemParams<{id: string, image: string, isPending: boolean, order: number, originalId?: number | null}>) => {
    return (
      <GHTouchableOpacity 
        style={[
          stylesRef.galleryThumbWrap, 
          isActive && { 
            opacity: 0.9, 
            transform: [{ scale: 1.1 }], 
            zIndex: 1000,
            elevation: 8,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
          }
        ]}
        onPressIn={drag}
        onLongPress={drag}
        delayLongPress={150}
        activeOpacity={0.8}
      >
        {item.image.startsWith('file://') ? (
          <Image source={{ uri: item.image }} style={stylesRef.galleryThumb} />
        ) : (
          <Image source={getProfileImageSource(item.image) || require('../assets/placeholder-profile.png')} style={stylesRef.galleryThumb} />
        )}
        
        {/* Drag handle - more prominent */}
        <View 
          style={{
            position: 'absolute',
            top: 4,
            left: 4,
            backgroundColor: 'rgba(0,0,0,0.6)',
            borderRadius: 8,
            padding: 3,
          }}
        >
          <Ionicons name="reorder-three" size={14} color="#fff" />
        </View>
        
        {/* Remove button */}
        <TouchableOpacity 
          style={stylesRef.galleryRemoveBtn} 
          onPress={() => removePhoto(item.image)}
        >
          <Ionicons name="close-circle" size={20} color="#ef4444" />
        </TouchableOpacity>
      </GHTouchableOpacity>
    );
  };

  // Save profile
  const onSubmit = async () => {
    const errors: { [key: string]: boolean } = {
      fullName: !fullName.trim(),
      gender: !gender,
    };
    setMissingFields(errors);
    if (Object.values(errors).some(Boolean)) {
      Alert.alert('Validation', 'Please fill all required fields.');
      return;
    }
    try {
      setSubmitting(true);
      const form = new FormData();
      form.append('bio', bio || '');
      form.append('hobbies', hobbies || '');
      form.append('gender', gender);
      form.append('year', year || '');
      form.append('branch', branch || '');
      form.append('college_name', college || '');
      if (profilePhoto?.startsWith('file://')) {
        form.append('profile_photo', {
          uri: profilePhoto,
          name: 'profile.jpg',
          type: 'image/jpeg',
        } as any);
      }
      for (let i = 0; i < pendingPhotos.length; i++) {
        form.append('extra_photos', {
          uri: pendingPhotos[i],
          type: 'image/jpeg',
          name: `photo_${Date.now()}_${i}.jpg`,
        } as any);
      }

      // Send deleted existing photo ids so backend can remove them
      if (deletedPhotoIds && deletedPhotoIds.length > 0) {
        if (DEBUG_PHOTOS) {
          console.log('🗑️ Submitting delete_photo_ids ->', deletedPhotoIds);
        }
        for (const id of deletedPhotoIds) {
          form.append('delete_photo_ids', String(id));
        }
      }

      // Send photo order updates for existing photos
      const photoOrderUpdates = uploadedPhotos.map(photo => ({
        id: photo.id,
        order: photo.order
      }));
      if (photoOrderUpdates.length > 0) {
        if (DEBUG_PHOTOS) {
          console.log('📤 Submitting photo_order_updates ->', photoOrderUpdates);
        }
        form.append('photo_order_updates', JSON.stringify(photoOrderUpdates));
      }
      await api.put('/users/profile/', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      // After upload, refresh profile state from server
      await fetchProfile();
      Alert.alert(
        'Profile Updated! 🎉', 
        'Your profile has been saved successfully.',
        [
          {
            text: 'Continue',
            onPress: () => {
              navigation.reset({
                index: 0,
                routes: [{ name: 'Tabs' }],
              });
            },
          },
        ]
      );
    } catch (err) {
      console.error('Profile update error:', err);
      Alert.alert('Error', 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  // Referral code copy/share
  const handleCopyReferral = () => {
    if (referralCode) {
      Clipboard.setString(referralCode);
      setReferralCopied(true);
      setTimeout(() => setReferralCopied(false), 1500);
    }
  };

  const handleShareReferral = () => {
    if (referralCode) {
      Share.share({ message: `Join me on CampusConnect! Use my referral code: ${referralCode}` });
    }
  };

  if (loading && !profile) {
    return <ProfileSkeleton />;
  }
  return (
    <SafeAreaView style={[{ flex: 1 }, themedStyles.bg]}>
      <NestableScrollContainer style={themedStyles.bg} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Gradient Header with Profile Photo and Settings */}
        <View style={themedStyles.headerGradientWrap}>
          <LinearGradient colors={["#ff6ea1", "#ffb86c"]} style={stylesRef.headerGradient}>
            <TouchableOpacity
              style={stylesRef.settingsBtn}
              onPress={() => navigation.navigate('Settings')}
              activeOpacity={0.8}
            >
              <Ionicons name="settings-sharp" size={26} color="#fff" />
            </TouchableOpacity>
            <View style={stylesRef.headerPhotoWrap}>
              <View style={stylesRef.profilePhotoShadow}>
                <Image
                  source={getProfileImageSource(profilePhoto) || require('../assets/placeholder-profile.png')}
                  style={stylesRef.profilePhoto}
                  defaultSource={require('../assets/placeholder-profile.png')}
                  onLoad={() => console.log('✅ Profile photo loaded successfully:', profilePhoto)}
                  onError={(error) => console.log('❌ Profile photo load error:', error.nativeEvent.error)}
                />
                <TouchableOpacity
                  style={stylesRef.cameraBtn}
                  onPress={pickProfilePhoto}
                  activeOpacity={0.8}
                >
                  <Ionicons name="camera" size={20} color="#6366f1" />
                </TouchableOpacity>
              </View>
              <Text style={stylesRef.headerTitle}>My Profile</Text>
              <Text style={stylesRef.headerSubtitle}>Complete your profile to get better matches</Text>
            </View>
          </LinearGradient>
        </View>

        {/* Personal Info Card */}
        <View style={themedStyles.card}>
          <Text style={stylesRef.cardTitle}>Personal Information</Text>
          <View style={stylesRef.infoRow}>
            <Text style={stylesRef.infoLabel}>Username</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              style={themedStyles.infoInput}
              placeholder="Username"
              placeholderTextColor="#9ca3af"
            />
          </View>
          <View style={stylesRef.infoRow}>
            <Text style={stylesRef.infoLabel}>College</Text>
            <TextInput
              value={college}
              onChangeText={setCollege}
              style={themedStyles.infoInput}
              placeholder="College"
              placeholderTextColor="#9ca3af"
            />
          </View>
          <View style={[stylesRef.infoRow, { zIndex: 2, marginBottom: genderOpen ? 120 : 14 }]}> 
            <Text style={stylesRef.infoLabel}>Gender</Text>
            <View style={{ flex: 1, zIndex: 2 }}>
              <DropDownPicker
                open={genderOpen}
                value={gender}
                items={genderOptions}
                setOpen={(open) => {
                  setGenderOpen(open);
                }}
                setValue={val => setGender(val)}
                setItems={setGenderOptions}
                placeholder="Select Gender"
                style={stylesRef.dropdown}
                textStyle={{ color: '#1a1a2e' }}
                listMode="FLATLIST"
                containerStyle={{ zIndex: 2 }}
                dropDownContainerStyle={{ backgroundColor: '#fff', zIndex: 2, position: 'absolute', width: '100%', top: 44 }}
              />
            </View>
          </View>

          {/* College Email (read-only) */}
          <View style={stylesRef.infoRow}>
            <Text style={stylesRef.infoLabel}>College Email</Text>
            <TextInput
              value={email}
              editable={false}
              style={[stylesRef.infoInput, { color: '#9ca3af', backgroundColor: '#f3f4f6' }]}
              placeholder="College Email"
              placeholderTextColor="#9ca3af"
            />
          </View>
          <View style={stylesRef.infoRow}>
            <Text style={stylesRef.infoLabel}>Current Year</Text>
            <TextInput
              value={year}
              onChangeText={setYear}
              style={themedStyles.infoInput}
              placeholder="Year"
              placeholderTextColor="#9ca3af"
            />
          </View>
          <View style={stylesRef.infoRow}>
            <Text style={stylesRef.infoLabel}>Branch</Text>
            <TextInput
              value={branch}
              onChangeText={setBranch}
              style={themedStyles.infoInput}
              placeholder="Branch"
              placeholderTextColor="#9ca3af"
            />
          </View>
        </View>

        {/* Referral Card */}
        {referralCode && (
          <View style={themedStyles.card}>
            <Text style={stylesRef.cardTitle}>Invite Friends</Text>
            <Text style={stylesRef.cardSubtitle}>Share your referral code and earn rewards when friends join!</Text>
            <View style={stylesRef.referralCodeRow}>
              <Text style={stylesRef.referralCodeLabel}>Your Referral Code</Text>
              <Text style={stylesRef.referralCode}>{referralCode}</Text>
            </View>
            <View style={stylesRef.referralBtnRow}>
              <TouchableOpacity style={stylesRef.referralBtn} onPress={handleCopyReferral}>
                <Ionicons name="copy" size={18} color="#6366f1" />
                <Text style={stylesRef.referralBtnText}>{referralCopied ? 'Copied!' : 'Copy Code'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={stylesRef.referralBtn} onPress={handleShareReferral}>
                <Ionicons name="share-social" size={18} color="#6366f1" />
                <Text style={stylesRef.referralBtnText}>Share</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Bio & Hobbies Card */}
        <View style={themedStyles.card}>
          <Text style={stylesRef.cardTitle}>About Me</Text>
          <Text style={stylesRef.infoLabel}>Bio</Text>
          <TextInput
            value={bio}
            onChangeText={setBio}
            style={[themedStyles.infoInput, { minHeight: 60 }]}
            placeholder="Tell us about yourself"
            placeholderTextColor="#9ca3af"
            multiline
          />
          <Text style={stylesRef.infoLabel}>Hobbies & Interests</Text>
          <TextInput
            value={hobbies}
            onChangeText={setHobbies}
            style={themedStyles.infoInput}
            placeholder="e.g. Coding, Basketball, Photography"
            placeholderTextColor="#9ca3af"
          />
        </View>

        {/* Photo Gallery Card */}
        <View style={themedStyles.card}>
          <View style={stylesRef.galleryHeaderRow}>
            <Text style={stylesRef.cardTitle}>Photo Gallery</Text>
            {(uploadedPhotos.length + pendingPhotos.length) < 6 && (
              <TouchableOpacity onPress={pickGalleryPhotos}>
                <Ionicons name="add-circle" size={24} color="#6366f1" />
              </TouchableOpacity>
            )}
          </View>
          <NestableDraggableFlatList
            data={allPhotos}
            onDragBegin={(index) => {
              if (DEBUG_PHOTOS) {
                const itm = allPhotos[index];
                console.log('⛳ Drag begin:', { index, id: itm?.id, pending: itm?.isPending, orig: itm?.originalId });
              }
            }}
            onDragEnd={({ data, from, to }) => {
              if (DEBUG_PHOTOS) {
                console.log('🏁 Drag end:', { from, to });
              }
              handlePhotoReorder(data);
            }}
            keyExtractor={(item) => item.id}
            renderItem={renderPhotoItem}
            numColumns={3}
            scrollEnabled={false}
            activationDistance={10}
            dragItemOverflow
            autoscrollSpeed={Platform.OS === 'ios' ? 200 : 150}
            autoscrollThreshold={Platform.OS === 'ios' ? 50 : 30}
            containerStyle={additionalStyles.draggableContainer}
            style={{ minHeight: 150 }}
            columnWrapperStyle={{ justifyContent: 'space-between', marginBottom: 8 }}
          />
        </View>

        {/* Save Button */}
        <TouchableOpacity disabled={submitting} onPress={onSubmit} style={stylesRef.saveBtnWrap}>
          <LinearGradient colors={["#6366f1", "#a5b4fc"]} style={stylesRef.saveBtn}>
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={stylesRef.saveBtnText}>Save Changes</Text>
            )}
          </LinearGradient>
        </TouchableOpacity>

        {/* Start Swiping Button for First-Time Users */}
        {!profile?.id && (
          <TouchableOpacity 
            onPress={() => {
              Alert.alert(
                'Skip Profile Setup?',
                'You can always edit your profile later. Start swiping now?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Start Swiping',
                    onPress: () => {
                      navigation.reset({
                        index: 0,
                        routes: [{ name: 'Tabs' }],
                      });
                    },
                  },
                ]
              );
            }} 
            style={[stylesRef.saveBtnWrap, { marginTop: 12 }]}
          >
            <LinearGradient colors={["#10b981", "#34d399"]} style={stylesRef.saveBtn}>
              <Text style={stylesRef.saveBtnText}>Start Swiping</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
      </NestableScrollContainer>
    </SafeAreaView>
  );
}

// --- Modern styles for Ready AI look ---
const stylesRef = StyleSheet.create({
  bg: { backgroundColor: '#f4f4fa' },
  headerGradientWrap: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    marginBottom: 12,
  },
  headerGradient: {
    paddingTop: 48,
    paddingBottom: 32,
    paddingHorizontal: 0,
    alignItems: 'center',
    position: 'relative',
    // Gradient colors will be set in the component: ["#ff6ea1", "#ffb86c"]
  },
  settingsBtn: {
    position: 'absolute',
    top: 18,
    right: 18,
    zIndex: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 20,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerPhotoWrap: {
    alignItems: 'center',
    marginTop: 0,
  },
  profilePhotoShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    backgroundColor: '#fff',
    borderRadius: 80,
    padding: 4,
    marginBottom: 8,
  },
  profilePhoto: {
    width: 120,
    height: 120,
    borderRadius: 60,
    // borderWidth: 4, // Remove border
    // borderColor: '#fff', // Remove border color
    backgroundColor: '#e5e7eb',
  },
  cameraBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: '#fff',
    borderRadius: 20,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 8,
    textAlign: 'center',
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 14,
    marginTop: 2,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    marginHorizontal: 16,
    marginBottom: 18,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#23272f',
    marginBottom: 2,
  },
  cardSubtitle: {
    color: '#6366f1',
    fontSize: 13,
    marginBottom: 12,
  },
  progressBarBg: {
    height: 10,
    backgroundColor: '#e5e7eb',
    borderRadius: 8,
    marginTop: 8,
    marginBottom: 8,
    overflow: 'hidden',
  },
  progressBar: {
    height: 10,
    backgroundColor: '#6366f1',
    borderRadius: 8,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  progressPercent: {
    color: '#6366f1',
    fontWeight: 'bold',
    fontSize: 13,
  },
  progressBadge: {
    backgroundColor: '#e0e7ff',
    color: '#6366f1',
    fontWeight: 'bold',
    fontSize: 12,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  infoLabel: {
    width: 110,
    color: '#63687a',
    fontSize: 15,
    fontWeight: '500',
  },
  infoInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: '#23272f',
    backgroundColor: '#f8fafc',
  },
  dropdown: {
    borderColor: '#e5e7eb',
    borderRadius: 10,
    minHeight: 44,
    marginLeft: 0,
    marginTop: 0,
  },
  referralCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  referralCodeLabel: {
    color: '#63687a',
    fontSize: 15,
    fontWeight: '500',
    marginRight: 8,
  },
  referralCode: {
    color: '#6366f1',
    fontWeight: 'bold',
    fontSize: 16,
    letterSpacing: 1,
  },
  referralBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  referralBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e0e7ff',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginRight: 10,
  },
  referralBtnText: {
    color: '#6366f1',
    fontWeight: 'bold',
    fontSize: 14,
    marginLeft: 6,
  },
  galleryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 0,
  },
  galleryThumbWrap: {
    width: '32%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  galleryThumb: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    backgroundColor: '#e5e7eb',
  },
  galleryRemoveBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: '#fff',
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  saveBtnWrap: {
    marginTop: 10,
    marginBottom: 40,
    marginHorizontal: 16,
  },
  saveBtn: {
    borderRadius: 24,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#6366f1',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  saveBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
    letterSpacing: 0.5,
  },
});

const stylesRefDark = StyleSheet.create({
  bg: { backgroundColor: '#18181b' },
  headerGradientWrap: { ...stylesRef.headerGradientWrap },
  headerGradient: { ...stylesRef.headerGradient },
  settingsBtn: { ...stylesRef.settingsBtn, backgroundColor: 'rgba(30,30,30,0.24)' },
  headerPhotoWrap: { ...stylesRef.headerPhotoWrap },
  profilePhotoShadow: { ...stylesRef.profilePhotoShadow, backgroundColor: '#23232b' },
  profilePhoto: { ...stylesRef.profilePhoto, backgroundColor: '#23232b' },
  cameraBtn: { ...stylesRef.cameraBtn, backgroundColor: '#23232b' },
  headerTitle: { ...stylesRef.headerTitle, color: '#f3f4f6' },
  headerSubtitle: { ...stylesRef.headerSubtitle, color: 'rgba(243,244,246,0.85)' },
  card: { ...stylesRef.card, backgroundColor: '#23232b' },
  cardTitle: { ...stylesRef.cardTitle, color: '#f3f4f6' },
  cardSubtitle: { ...stylesRef.cardSubtitle, color: '#a5b4fc' },
  progressBarBg: { ...stylesRef.progressBarBg, backgroundColor: '#23232b' },
  progressBar: { ...stylesRef.progressBar, backgroundColor: '#6366f1' },
  progressRow: { ...stylesRef.progressRow },
  progressPercent: { ...stylesRef.progressPercent, color: '#a5b4fc' },
  progressBadge: { ...stylesRef.progressBadge, backgroundColor: '#3730a3', color: '#f3f4f6' },
  infoRow: { ...stylesRef.infoRow },
  infoLabel: { ...stylesRef.infoLabel, color: '#a1a1aa' },
  infoInput: { ...stylesRef.infoInput, backgroundColor: '#18181b', color: '#f3f4f6', borderColor: '#23232b' },
  dropdown: { ...stylesRef.dropdown, borderColor: '#23232b' },
  referralCodeRow: { ...stylesRef.referralCodeRow },
  referralCodeLabel: { ...stylesRef.referralCodeLabel, color: '#a1a1aa' },
  referralCode: { ...stylesRef.referralCode, color: '#a5b4fc' },
  referralBtnRow: { ...stylesRef.referralBtnRow },
  referralBtn: { ...stylesRef.referralBtn, backgroundColor: '#3730a3' },
  referralBtnText: { ...stylesRef.referralBtnText, color: '#f3f4f6' },
  galleryHeaderRow: { ...stylesRef.galleryHeaderRow },
  galleryGrid: { ...stylesRef.galleryGrid },
  galleryThumbWrap: { ...stylesRef.galleryThumbWrap },
  galleryThumb: { ...stylesRef.galleryThumb, backgroundColor: '#23232b' },
  galleryRemoveBtn: { ...stylesRef.galleryRemoveBtn, backgroundColor: '#18181b' },
  saveBtnWrap: { ...stylesRef.saveBtnWrap },
  saveBtn: { ...stylesRef.saveBtn },
  saveBtnText: { ...stylesRef.saveBtnText },
});
