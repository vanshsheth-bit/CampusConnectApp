import React, { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, ActivityIndicator, ScrollView, FlatList, Alert, TouchableOpacity, Modal, Dimensions, DeviceEventEmitter, SafeAreaView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { RouteProp, useRoute, useNavigation, useFocusEffect } from '@react-navigation/native';
import type { RootStackParamList } from '../navigation/AppNavigator';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import api, { API_BASE_URL } from '../utils/api';
import { getProfileImageSource, getImageUrl } from '../utils/imageUtils';
import { swipeAPI } from '../utils/swipe-api';
import { Ionicons } from '@expo/vector-icons';
import { useBlock } from '../context/BlockContext';
import { useTheme } from '../context/ThemeContext';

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
  is_blocked_by_me?: boolean;
  has_blocked_me?: boolean;
  year?: string | null;
  branch?: string | null;
}

const SCREEN_WIDTH = Dimensions.get('window').width;

function getAbsoluteUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('http')) return url;
  if (url.startsWith('/media/')) return API_BASE_URL + url;
  return url;
}

const USER_PROFILE_CACHE_KEY_PREFIX = 'user_profile_cache_v1_';

const UserProfileDetailScreen: React.FC = () => {
  const route = useRoute<RouteProp<RootStackParamList, 'UserProfileDetail'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { userId, username, fromWhoLikedYou, likeId } = route.params as any;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [skeleton, setSkeleton] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [blockLoading, setBlockLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [isBlockedByMe, setIsBlockedByMe] = useState(false);
  const [hasBlockedMe, setHasBlockedMe] = useState(false);
  const [isRevealedLiker, setIsRevealedLiker] = useState(false);
  const [isMatched, setIsMatched] = useState(false);
  const { state: blockState, dispatch } = useBlock();
  const blockStatus = blockState[String(userId)] || { isBlockedByMe: false, hasBlockedMe: false };
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;
  const [modalVisible, setModalVisible] = useState(false);
  const [modalImage, setModalImage] = useState<string | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      let isActive = true;
      const cacheKey = USER_PROFILE_CACHE_KEY_PREFIX + String(userId);
      // 1. Try to load cached profile instantly
      AsyncStorage.getItem(cacheKey).then(cached => {
        if (cached && isActive) {
          try {
            const parsed = JSON.parse(cached);
            setProfile(parsed);
            setLoading(false);
          } catch {
            setSkeleton(true);
          }
        } else {
          setSkeleton(true);
        }
      });
      // 2. Fetch fresh profile in background
      const fetchProfile = async () => {
        try {
          const res = await api.get(`/users/profile/${userId}/`);
          if (!isActive) return;
          setProfile(res.data);
          AsyncStorage.setItem(cacheKey, JSON.stringify(res.data));
          setLoading(false);
          setSkeleton(false);
          dispatch({
            type: 'SET_BLOCK_STATUS',
            userId: String(userId),
            isBlockedByMe: res.data.is_blocked_by_me || false,
            hasBlockedMe: res.data.has_blocked_me || false,
          });
        } catch (err: any) {
          if (!isActive) return;
          console.log('Profile fetch error:', err.response);
          if (err.response && err.response.status === 403) {
            dispatch({
              type: 'SET_BLOCK_STATUS',
              userId: String(userId),
              isBlockedByMe: err.response.data.is_blocked_by_me || false,
              hasBlockedMe: err.response.data.has_blocked_me || false,
            });
            setProfile(null);
          } else {
            Alert.alert('Error', 'Unable to load user profile.');
          }
        } finally {
          if (isActive) setLoading(false);
        }
      };
      setLoading(true);
      fetchProfile();
      return () => {
        isActive = false;
      };
    }, [userId])
  );

  useEffect(() => {
    // Check if user is already blocked (optional: implement endpoint or logic)
    setIsBlocked(false);
    // Fetch revealed likers and matches
    const fetchRevealAndMatchStatus = async () => {
      try {
        // Get revealed likers
        const detailRes = await swipeAPI.getWhoLikedYouDetail();
        const revealed = (detailRes.data.likes || []).filter((l: any) => l.is_revealed);
        setIsRevealedLiker(revealed.some((l: any) => l.liker === userId));
        // Get matches
        const matchRes = await api.get('/matching/matches/');
        setIsMatched((matchRes.data.matches || []).some((m: any) => m.user_id === userId));
      } catch (e) {
        setIsRevealedLiker(false);
        setIsMatched(false);
      }
    };
    fetchRevealAndMatchStatus();
  }, [userId]);

  const handleAccept = async () => {
    setSubmitting(true);
    try {
      await swipeAPI.acceptLike(userId);
      const photo = profile?.profile_photo || profile?.college_id_photo || null;
      navigation.navigate('Chat', { userId, username: profile?.username, photo });
    } catch (error: any) {
      Alert.alert("Error", error?.response?.data?.error || "Failed to accept like.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecline = async () => {
    try {
      setSubmitting(true);
      // Use likeId if available, otherwise fallback to userId
      await swipeAPI.declineLike(likeId ?? userId, { likeId, userId });
      DeviceEventEmitter.emit('refreshAfterDecline');
      navigation.goBack();
    } catch (err) {
      navigation.goBack();
    } finally {
      setSubmitting(false);
    }
  };

  const handleBlock = async () => {
    Alert.alert(
      'Block User',
      'Are you sure you want to block this user? You will no longer be able to chat or interact with them.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block', style: 'destructive', onPress: async () => {
            setBlockLoading(true);
            try {
              await api.post('/users/block/', { blocked_user_id: userId });
              dispatch({ type: 'SET_BLOCK_STATUS', userId: String(userId), isBlockedByMe: true, hasBlockedMe: false });
              Alert.alert('Blocked', 'User has been blocked.');
              DeviceEventEmitter.emit('refreshAfterBlock');
              navigation.goBack();
            } catch (err) {
              Alert.alert('Error', 'Failed to block user.');
            } finally {
              setBlockLoading(false);
            }
          }
        }
      ]
    );
  };

  const handleUnblock = async () => {
    setBlockLoading(true);
    try {
      await api.post('/users/unblock/', { blocked_user_id: userId });
      dispatch({ type: 'SET_BLOCK_STATUS', userId: String(userId), isBlockedByMe: false, hasBlockedMe: false });
      Alert.alert('Unblocked', 'User has been unblocked.');
      navigation.replace('UserProfileDetail', { userId, username, ...(fromWhoLikedYou !== undefined ? { fromWhoLikedYou } : {}) });
    } catch (err) {
      Alert.alert('Error', 'Failed to unblock user.');
    } finally {
      setBlockLoading(false);
    }
  };

  // const handleReport = async () => {
  //   // For simplicity, use a fixed reason. You can add a modal for custom reason.
  //   setReportLoading(true);
  //   try {
  //     await api.post('/report/', { reported_user_id: userId, reason: 'Inappropriate', message: '' });
  //     Alert.alert('Reported', 'User has been reported.');
  //   } catch (err) {
  //     Alert.alert('Error', 'Failed to report user.');
  //   } finally {
  //     setReportLoading(false);
  //   }
  // };

  if (loading) {
    return (
      <View style={themedStyles.loadingContainer}>
        <ActivityIndicator size="large" color="#ec4899" />
        <Text style={themedStyles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  if (blockStatus.isBlockedByMe || blockStatus.hasBlockedMe) {
    return (
      <View style={themedStyles.loadingContainer}>
        <Ionicons name="lock-closed-outline" size={48} color="#ef4444" style={{ marginBottom: 16 }} />
        <Text style={themedStyles.loadingText}>You cannot view this profile.</Text>
      </View>
    );
  }

  // Accept/Decline only if user is a revealed liker and not matched, and not blocked
  const showAcceptDecline = isRevealedLiker && !isMatched && !blockStatus.isBlockedByMe && !blockStatus.hasBlockedMe;

  if (!profile) {
    return (
      <View style={themedStyles.loadingContainer}>
        <Text style={themedStyles.loadingText}>Profile not found.</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      {/* Header */}
      <View style={themedStyles.headerContainer}>
        <View style={themedStyles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={themedStyles.headerIcon} activeOpacity={0.85}>
            <Ionicons name="chevron-back" size={26} color={theme === 'dark' ? '#f3f4f6' : '#1f2937'} />
          </TouchableOpacity>
          <Text style={themedStyles.headerTitle}>Profile</Text>
          <View style={themedStyles.headerIcon} />
        </View>
      </View>
      {/* Main content */}
    <ScrollView contentContainerStyle={themedStyles.container} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={theme === 'dark' ? ['#23232b', '#18181b'] : ["#fff", "#f8fafc"]} style={themedStyles.gradient}>
        <View style={themedStyles.profileHeader}>
            <TouchableOpacity
              onPress={() => {
                const img = getProfileImageSource(profile.profile_photo || profile.college_id_photo);
                const url = typeof img === 'string' ? img : (img && img.uri ? img.uri : null);
                console.log('Profile modal image URL:', url);
                setModalImage(url);
                setModalVisible(true);
              }}
              activeOpacity={0.85}
            >
          <Image
            source={getProfileImageSource(profile.profile_photo || profile.college_id_photo) || require('../assets/placeholder-profile.png')}
            style={themedStyles.avatar}
            defaultSource={require('../assets/placeholder-profile.png')}
          />
            </TouchableOpacity>
          <Text style={themedStyles.name}>{profile.username}</Text>
          {profile.college_name && <Text style={themedStyles.college}>{profile.college_name}</Text>}
          {/* Meta and intent chips */}
          <View style={themedStyles.chipsRow}>
            {!!profile.intent && (
              <View style={[themedStyles.pill, { borderColor: '#a21caf' }]}>
                <Text style={[themedStyles.pillText, { color: '#a21caf' }]}>{profile.intent}</Text>
              </View>
            )}
            {!!profile.gender && (
              <View style={[themedStyles.pill, { borderColor: '#6b7280' }]}>
                <Text style={[themedStyles.pillText, { color: theme === 'dark' ? '#a1a1aa' : '#6b7280' }]}>{profile.gender}</Text>
              </View>
            )}
            {(profile.year || profile.branch) && (
              <View style={[themedStyles.pill, { borderColor: '#a78bfa' }]}>
                <Text style={[themedStyles.pillText, { color: '#7c3aed' }]}>
                  {profile.year ?? ''}{profile.year && profile.branch ? ' • ' : ''}{profile.branch ?? ''}
                </Text>
              </View>
            )}
          </View>
        </View>
        {profile.bio && (
          <View style={themedStyles.section}>
            <Text style={themedStyles.sectionTitle}>Bio</Text>
            <Text style={themedStyles.sectionText}>{profile.bio}</Text>
          </View>
        )}
        {profile.hobbies && (
          <View style={themedStyles.section}>
            <Text style={themedStyles.sectionTitle}>Hobbies</Text>
            <Text style={themedStyles.sectionText}>{profile.hobbies}</Text>
          </View>
        )}
        {profile.extra_photos && profile.extra_photos.length > 0 && (
          <View style={themedStyles.section}>
            <Text style={themedStyles.sectionTitle}>Gallery</Text>
            <FlatList
              data={profile.extra_photos}
              keyExtractor={(item) => item.image}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingVertical: 4 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => {
                    setModalImage(getImageUrl(item.image) || null);
                    setModalVisible(true);
                  }}
                  activeOpacity={0.85}
                  style={{ marginBottom: 18 }}
                >
                  <Image
                    source={getImageUrl(item.image) ? { uri: getImageUrl(item.image) } : require('../assets/placeholder-profile.png')}
                    style={themedStyles.galleryImageLarge}
                    defaultSource={require('../assets/placeholder-profile.png')}
                  />
                </TouchableOpacity>
              )}
            />
          </View>
        )}
        {/* Accept/Decline Buttons */}
        {showAcceptDecline && (
          <View style={themedStyles.buttonRow}>
            <TouchableOpacity
              style={[themedStyles.actionButton, themedStyles.declineButton]}
              onPress={handleDecline}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <Text style={themedStyles.buttonText}>Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[themedStyles.actionButton, themedStyles.acceptButton]}
              onPress={handleAccept}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <Text style={themedStyles.buttonText}>Accept</Text>
            </TouchableOpacity>
          </View>
        )}
      </LinearGradient>
      {/* Block/Unblock/Report Buttons */}
      {!blockStatus.isBlockedByMe && !blockStatus.hasBlockedMe && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, marginBottom: 24, gap: 12, paddingHorizontal: 24 }}>
          {blockStatus.isBlockedByMe ? (
            <TouchableOpacity style={[themedStyles.actionButton, { backgroundColor: '#fbbf24' }]} onPress={handleUnblock} disabled={blockLoading}>
              <Ionicons name="remove-circle-outline" size={22} color="#fff" />
              <Text style={themedStyles.buttonText}>Unblock</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={[themedStyles.actionButton, { backgroundColor: '#ef4444' }]} onPress={handleBlock} disabled={blockLoading}>
              <Ionicons name="close-circle-outline" size={22} color="#fff" />
              <Text style={themedStyles.buttonText}>Block</Text>
            </TouchableOpacity>
          )}
          {/*
          <TouchableOpacity style={[themedStyles.actionButton, { backgroundColor: '#6366f1' }]} onPress={handleReport} disabled={reportLoading}>
            <Ionicons name="flag-outline" size={22} color="#fff" />
            <Text style={themedStyles.buttonText}>Report</Text>
          </TouchableOpacity>
          */}
        </View>
      )}
    </ScrollView>
      {/* Enhanced debug modal at root level */}
      <Modal 
        visible={modalVisible} 
        transparent 
        animationType="fade" 
        onRequestClose={() => {
          setModalVisible(false);
        }}
        onShow={() => console.log('Modal is now visible')}
      >
        <View style={{ 
          flex: 1, 
          backgroundColor: 'rgba(0,0,0,0.9)', 
          justifyContent: 'center', 
          alignItems: 'center' 
        }}>
          {modalImage ? (
            <Image 
              source={{ uri: modalImage }} 
              style={{ width: 300, height: 300, borderRadius: 16 }} 
              resizeMode="contain"
              onLoad={() => console.log('Modal image loaded successfully')}
              onError={(error) => console.log('Modal image error:', error)}
            />
          ) : (
            <Image 
              source={require('../assets/placeholder-profile.png')} 
              style={{ width: 300, height: 300, borderRadius: 16 }} 
              resizeMode="contain" 
            />
          )}
          <TouchableOpacity 
            onPress={() => {
              setModalVisible(false);
            }} 
            style={{ 
              marginTop: 24,
              padding: 10,
              backgroundColor: 'rgba(255,255,255,0.2)',
              borderRadius: 8
            }}
          >
            <Text style={{ color: '#fff', fontSize: 18 }}>Close</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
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
  headerContainer: {
    paddingTop: 8,
    paddingBottom: 12,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#f3e8ff',
    backgroundColor: '#ffffff',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#1f2937' },
  headerIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  chipsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, backgroundColor: '#fff' },
  pillText: { fontSize: 12, fontWeight: '600' },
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
    paddingLeft: 4,
    paddingRight: 4,
  },
  galleryThumb: {
    width: SCREEN_WIDTH * 0.5,
    height: SCREEN_WIDTH * 0.64,
    borderRadius: 16,
    marginRight: 12,
    backgroundColor: '#f3f4f6',
  },
  galleryImageLarge: {
    width: SCREEN_WIDTH - 48,
    height: (SCREEN_WIDTH - 48) * 1.25,
    borderRadius: 18,
    alignSelf: 'center',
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalImageContainer: {
    width: SCREEN_WIDTH * 0.92,
    height: SCREEN_WIDTH * 1.1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalImage: {
    width: '100%',
    height: '100%',
    borderRadius: 18,
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 40,
    right: 24,
    zIndex: 10,
  },
});

const stylesDark = StyleSheet.create({
  ...styles,
  container: { ...styles.container, backgroundColor: '#18181b' },
  gradient: { ...styles.gradient, backgroundColor: 'transparent' },
  loadingContainer: { ...styles.loadingContainer, backgroundColor: '#18181b' },
  loadingText: { ...styles.loadingText, color: '#a1a1aa' },
  name: { ...styles.name, color: '#f3f4f6' },
  college: { ...styles.college, color: '#a1a1aa' },
  meta: { ...styles.meta, color: '#a1a1aa' },
  sectionTitle: { ...styles.sectionTitle, color: '#f3f4f6' },
  sectionText: { ...styles.sectionText, color: '#a1a1aa' },
  galleryImageLarge: { ...styles.galleryImageLarge, backgroundColor: '#23232b' },
  modalBackdrop: { ...styles.modalBackdrop },
  modalImageContainer: { ...styles.modalImageContainer },
  modalImage: { ...styles.modalImage },
  modalCloseBtn: { ...styles.modalCloseBtn },
  buttonRow: { ...styles.buttonRow },
  actionButton: { ...styles.actionButton },
  acceptButton: { ...styles.acceptButton },
  declineButton: { ...styles.declineButton },
  buttonText: { ...styles.buttonText },
});

export default UserProfileDetailScreen; 