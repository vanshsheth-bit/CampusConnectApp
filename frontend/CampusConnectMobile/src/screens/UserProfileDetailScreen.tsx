import React, { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, ActivityIndicator, ScrollView, FlatList, Alert, TouchableOpacity, Modal, Dimensions, DeviceEventEmitter, SafeAreaView, StatusBar } from 'react-native';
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
// import { BlurView } from 'expo-blur';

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
    <SafeAreaView style={themedStyles.container}>
      <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      
      {/* Header with back button */}
      <View style={themedStyles.header}>
        <TouchableOpacity 
          style={themedStyles.backButton} 
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={24} color={theme === 'dark' ? '#fff' : '#000'} />
        </TouchableOpacity>
        <TouchableOpacity 
          style={themedStyles.moreButton}
          onPress={() => {}}
          activeOpacity={0.7}
        >
          <Ionicons name="ellipsis-horizontal" size={24} color={theme === 'dark' ? '#fff' : '#000'} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        style={themedStyles.scrollView}
        contentContainerStyle={themedStyles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Image Section */}
        <View style={themedStyles.heroSection}>
          <TouchableOpacity
            onPress={() => {
              const img = getProfileImageSource(profile.profile_photo || profile.college_id_photo);
              const url = typeof img === 'string' ? img : (img && img.uri ? img.uri : null);
              setModalImage(url);
              setModalVisible(true);
            }}
            activeOpacity={0.9}
          >
            <Image
              source={getProfileImageSource(profile.profile_photo || profile.college_id_photo) || require('../assets/placeholder-profile.png')}
              style={themedStyles.heroImage}
              defaultSource={require('../assets/placeholder-profile.png')}
            />
            
            {/* Gradient overlay for text readability */}
            <LinearGradient
              colors={['transparent', 'rgba(0,0,0,0.7)']}
              style={themedStyles.heroOverlay}
            >
              <View style={themedStyles.heroTextContainer}>
                <Text style={themedStyles.heroName}>{profile.username}</Text>
                {profile.college_name && (
                  <Text style={themedStyles.heroCollege}>{profile.college_name}</Text>
                )}
                <View style={themedStyles.heroChips}>
                  {!!profile.intent && (
                    <View style={themedStyles.heroChip}>
                      <Text style={themedStyles.heroChipText}>{profile.intent}</Text>
                    </View>
                  )}
                  {!!profile.gender && (
                    <View style={themedStyles.heroChip}>
                      <Text style={themedStyles.heroChipText}>{profile.gender}</Text>
                    </View>
                  )}
                  {(profile.year || profile.branch) && (
                    <View style={themedStyles.heroChip}>
                      <Text style={themedStyles.heroChipText}>
                        {profile.year ?? ''}{profile.year && profile.branch ? ' • ' : ''}{profile.branch ?? ''}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Content Card */}
        <View style={themedStyles.contentCard}>
          {/* Bio Section */}
          {profile.bio && (
            <View style={themedStyles.infoSection}>
              <View style={themedStyles.sectionHeader}>
                <Ionicons name="person-outline" size={20} color="#ec4899" />
                <Text style={themedStyles.sectionTitle}>About</Text>
              </View>
              <Text style={themedStyles.bioText}>{profile.bio}</Text>
            </View>
          )}

          {/* Hobbies Section */}
          {profile.hobbies && (
            <View style={themedStyles.infoSection}>
              <View style={themedStyles.sectionHeader}>
                <Ionicons name="heart-outline" size={20} color="#ec4899" />
                <Text style={themedStyles.sectionTitle}>Interests</Text>
              </View>
              <View style={themedStyles.hobbiesContainer}>
                {profile.hobbies.split(',').map((hobby, index) => (
                  <View key={index} style={themedStyles.hobbyTag}>
                    <Text style={themedStyles.hobbyText}>{hobby.trim()}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Gallery Section */}
          {profile.extra_photos && profile.extra_photos.length > 0 && (
            <View style={themedStyles.infoSection}>
              <View style={themedStyles.sectionHeader}>
                <Ionicons name="images-outline" size={20} color="#ec4899" />
                <Text style={themedStyles.sectionTitle}>Photos</Text>
              </View>
              <View style={themedStyles.galleryGrid}>
                {profile.extra_photos.map((item, index) => (
                  <TouchableOpacity
                    key={index}
                    onPress={() => {
                      setModalImage(getImageUrl(item.image) || null);
                      setModalVisible(true);
                    }}
                    activeOpacity={0.8}
                    style={themedStyles.galleryItem}
                  >
                    <Image
                      source={getImageUrl(item.image) ? { uri: getImageUrl(item.image) } : require('../assets/placeholder-profile.png')}
                      style={themedStyles.galleryImage}
                      defaultSource={require('../assets/placeholder-profile.png')}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Fixed Bottom Actions */}
      <View style={themedStyles.bottomActions}>
        {/* Accept/Decline Buttons */}
        {showAcceptDecline && (
          <View style={themedStyles.primaryButtonRow}>
            <TouchableOpacity
              style={[themedStyles.primaryButton, themedStyles.declineButton]}
              onPress={handleDecline}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <Ionicons name="close" size={24} color="#fff" />
              <Text style={themedStyles.primaryButtonText}>Pass</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[themedStyles.primaryButton, themedStyles.acceptButton]}
              onPress={handleAccept}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <Ionicons name="heart" size={24} color="#fff" />
              <Text style={themedStyles.primaryButtonText}>Like</Text>
            </TouchableOpacity>
          </View>
        )}
        
        {/* Block/Unblock Actions */}
        {!blockStatus.isBlockedByMe && !blockStatus.hasBlockedMe && (
          <View style={themedStyles.secondaryButtonRow}>
            {blockStatus.isBlockedByMe ? (
              <TouchableOpacity 
                style={[themedStyles.secondaryButton, themedStyles.unblockButton]} 
                onPress={handleUnblock} 
                disabled={blockLoading}
              >
                <Ionicons name="remove-circle-outline" size={18} color="#fbbf24" />
                <Text style={[themedStyles.secondaryButtonText, { color: '#fbbf24' }]}>Unblock</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity 
                style={[themedStyles.secondaryButton, themedStyles.blockButton]} 
                onPress={handleBlock} 
                disabled={blockLoading}
              >
                <Ionicons name="ban-outline" size={18} color="#ef4444" />
                <Text style={[themedStyles.secondaryButtonText, { color: '#ef4444' }]}>Block</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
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
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    position: 'absolute',
    top: 50,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    zIndex: 10,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  moreButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 140,
  },
  heroSection: {
    height: SCREEN_WIDTH * 1.2,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  heroOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '60%',
    justifyContent: 'flex-end',
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  heroTextContainer: {
    alignItems: 'flex-start',
  },
  heroName: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 4,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  heroCollege: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 12,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  heroChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroChip: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  heroChipText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  headerContainer: {
    paddingTop: 8,
    paddingBottom: 12,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#f3e8ff',
    backgroundColor: '#ffffff',
  },
  contentCard: {
    backgroundColor: '#fff',
    marginTop: -20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 24,
    paddingHorizontal: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
    minHeight: 300,
  },
  infoSection: {
    marginBottom: 28,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1f2937',
  },
  bioText: {
    fontSize: 16,
    color: '#4b5563',
    lineHeight: 24,
    letterSpacing: 0.2,
  },
  hobbiesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  hobbyTag: {
    backgroundColor: '#fef3f4',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#fce7e8',
  },
  hobbyText: {
    color: '#ec4899',
    fontSize: 14,
    fontWeight: '600',
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  galleryItem: {
    width: (SCREEN_WIDTH - 72) / 2,
    aspectRatio: 0.75,
  },
  galleryImage: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
  },
  // Fixed bottom actions container
  bottomActions: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    backgroundColor: 'transparent',
  },
  // Primary action buttons (Pass / Like)
  primaryButtonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  // Secondary actions (Block / Unblock)
  secondaryButtonRow: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.02)',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  unblockButton: {
    backgroundColor: 'rgba(251,191,36,0.08)',
    borderColor: 'rgba(251,191,36,0.35)',
  },
  blockButton: {
    backgroundColor: 'rgba(239,68,68,0.08)',
    borderColor: 'rgba(239,68,68,0.35)',
  },
  secondaryButtonText: {
    color: '#6b7280',
    fontSize: 14,
    fontWeight: '700',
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
  loadingContainer: { ...styles.loadingContainer, backgroundColor: '#18181b' },
  loadingText: { ...styles.loadingText, color: '#a1a1aa' },
  sectionTitle: { ...styles.sectionTitle, color: '#f3f4f6' },
  bioText: { ...styles.bioText, color: '#a1a1aa' },
  contentCard: { ...styles.contentCard, backgroundColor: '#0f172a' },
  hobbyTag: { ...styles.hobbyTag, backgroundColor: '#27272a', borderColor: '#3f3f46' },
  hobbyText: { ...styles.hobbyText, color: '#f472b6' },
  galleryImage: { ...styles.galleryImage, backgroundColor: '#23232b' },
  backButton: { ...styles.backButton, backgroundColor: 'rgba(0,0,0,0.4)' },
  moreButton: { ...styles.moreButton, backgroundColor: 'rgba(0,0,0,0.4)' },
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