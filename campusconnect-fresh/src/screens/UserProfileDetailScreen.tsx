import React, { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, ActivityIndicator, ScrollView, FlatList, Alert, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { RouteProp, useRoute, useNavigation } from '@react-navigation/native';
import type { RootStackParamList } from '../navigation/AppNavigator';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import api, { API_BASE_URL } from '../utils/api';
import { getProfileImageSource } from '../utils/imageUtils'; // Adjust import path
import { swipeAPI } from '../utils/swipe-api';


interface PublicProfile {
  id: number;
  username: string;
  email: string;
  bio?: string;
  hobbies?: string;
  gender: string;
  intent: string;
  profile_photo: string | null;
  extra_photos: Array<{ image: string }>;
  college_name: string | null;
  referral_code?: string;
  is_verified?: boolean;
  college_id_photo?: string | null;
}



function getAbsoluteUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('http')) return url;
  if (url.startsWith('/media/')) return API_BASE_URL + url;
  // Handle case where URL doesn't have /media/ prefix but is a relative path
  if (!url.startsWith('/') && !url.startsWith('http')) {
    const fullUrl = `${API_BASE_URL}/media/${url}`;
    console.log('DEBUG getAbsoluteUrl (adding media prefix):', { original: url, full: fullUrl });
    return fullUrl;
  }
  return url;
}

const UserProfileDetailScreen: React.FC = () => {
  const route = useRoute<RouteProp<RootStackParamList, 'UserProfileDetail'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { userId, username, fromWhoLikedYou } = route.params as any;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await api.get(`/profile/${userId}/`);
        setProfile(res.data);
      } catch (err: any) {
        Alert.alert('Error', 'Unable to load user profile.');
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [userId]);

  const handleAccept = async () => {
    setSubmitting(true);
    try {
      await swipeAPI.acceptLike(userId);
      const photo = profile?.profile_photo || profile?.college_id_photo || null;
      Alert.alert("🎉 It's a Match!", "You and this user have matched!", [
        { text: "Go to Chat", onPress: () => navigation.navigate('Chat', { userId, username: profile?.username, photo }) }
      ]);
    } catch (error: any) {
      Alert.alert("Error", error?.response?.data?.error || "Failed to accept like.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecline = async () => {
    try {
      setSubmitting(true);
      // Optionally notify backend
      await swipeAPI.declineLike(userId);
      navigation.goBack();
    } catch (err) {
      navigation.goBack();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#ec4899" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Profile not found.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={["#fff", "#f8fafc"]} style={styles.gradient}>
        <View style={styles.profileHeader}>
          <Image
            source={getProfileImageSource(profile.profile_photo || profile.college_id_photo) || require('../assets/placeholder-profile.png')}
            style={styles.avatar}
            defaultSource={require('../assets/placeholder-profile.png')}
          />
          <Text style={styles.name}>{profile.username}</Text>
          {profile.college_name && <Text style={styles.college}>{profile.college_name}</Text>}
          <Text style={styles.meta}>{profile.gender} | {profile.intent}</Text>
        </View>
        {profile.bio && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Bio</Text>
            <Text style={styles.sectionText}>{profile.bio}</Text>
          </View>
        )}
        {profile.hobbies && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Hobbies</Text>
            <Text style={styles.sectionText}>{profile.hobbies}</Text>
          </View>
        )}
        {profile.extra_photos && profile.extra_photos.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Gallery</Text>
            <FlatList
              data={profile.extra_photos}
              keyExtractor={(item) => item.image}
              renderItem={({ item }) => (
                <Image
                  source={getAbsoluteUrl(item.image) ? { uri: getAbsoluteUrl(item.image) } : require('../assets/placeholder-profile.png')}
                  style={styles.galleryImage}
                  defaultSource={require('../assets/placeholder-profile.png')}
                />
              )}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.galleryList}
            />
          </View>
        )}
        {/* Accept/Decline Buttons */}
        {(fromWhoLikedYou === true || fromWhoLikedYou === undefined) && (
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.actionButton, styles.declineButton]}
              onPress={handleDecline}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <Text style={styles.buttonText}>Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, styles.acceptButton]}
              onPress={handleAccept}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <Text style={styles.buttonText}>Accept</Text>
            </TouchableOpacity>
          </View>
        )}
      </LinearGradient>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#fff',
    paddingBottom: 40,
  },
  gradient: {
    flex: 1,
    padding: 24,
    borderRadius: 0,
  },
  profileHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  name: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1f2937',
    marginBottom: 4,
  },
  college: {
    fontSize: 16,
    color: '#6b7280',
    marginBottom: 8,
  },
  meta: { fontSize: 14, color: '#6b7280', marginBottom: 8 },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 6,
  },
  sectionText: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
  },
  galleryList: {
    gap: 12,
    marginTop: 8,
  },
  galleryImage: {
    width: 90,
    height: 90,
    borderRadius: 12,
    marginRight: 12,
    backgroundColor: '#f3f4f6',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '500',
  },
  buttonRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 32, marginBottom: 16, gap: 16 },
  actionButton: { flex: 1, paddingVertical: 16, borderRadius: 12, alignItems: 'center', elevation: 2 },
  acceptButton: { backgroundColor: '#10b981' },
  declineButton: { backgroundColor: '#ef4444' },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: 'bold', letterSpacing: 1 },
});

export default UserProfileDetailScreen;