import { getProfileImageSource } from '../utils/imageUtils'; // Adjust import path
import React, { useState, useEffect } from "react";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNotifications } from '../context/NotificationsContext';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  ActivityIndicator,
  SafeAreaView,
  Dimensions,
  Image,
  DeviceEventEmitter,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { swipeAPI, type WhoLikedYouResponse, type WhoLikedYouDetailResponse } from "../utils/swipe-api";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../navigation/AppNavigator';
import api, { fetchBlockedUsers, unlockHint, halfRevealHint, API_BASE_URL, paymentAPI } from '../utils/api';
import { useTheme } from '../context/ThemeContext';
import { useRef } from 'react';

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const HINT_REVEAL_XP_COST = 5;
const HALF_REVEAL_XP_COST = 20;

const WHO_LIKED_YOU_CACHE_KEY = 'who_liked_you_cache_v1';

const WhoLikedYouScreen: React.FC = () => {
  const [unlockPrice, setUnlockPrice] = useState<number>(499);

  useEffect(() => {
    paymentAPI.fetchUnlockPrice().then(res => {
      if (res.data && typeof res.data.amount === 'number') {
        setUnlockPrice(res.data.amount);
      }
    }).catch(() => {});
  }, []);

  // ...existing state and hooks...

  // Payment unlock handler
  const handleUnlockPayment = async (likeId: number) => {
    try {
      setRevealing(true);
      const resp = await paymentAPI.likedByUnlockPayment(likeId);
      const paymentUrl = resp.data.payment_url;
      const paymentSessionId = resp.data.payment_session_id;
      if (!paymentUrl) {
        Alert.alert('Error', 'Could not get payment link.');
        setRevealing(false);
        return;
      }
      // Open payment URL in browser
      // @ts-ignore
      const Linking = require('react-native').Linking;
      Linking.openURL(paymentUrl);
      // Poll for payment status
      let attempts = 0;
      const maxAttempts = 20; // ~60s
      const poll = async () => {
        attempts++;
        try {
          const statusResp = await paymentAPI.getPaymentStatus(paymentSessionId);
          
          if (statusResp.data.status === 'completed') {
            // Check if this is a WhoLikedYou unlock payment
            if (statusResp.data.payment_type === 'who_liked_you_unlock') {
              // Refresh data
              await Promise.all([
                fetchWhoLikedYou(),
                refreshPaymentHistory(),
                refreshNotifications()
              ]);
              
              Alert.alert('Success', 'Like unlocked!');
              setRevealing(false);
              return;
            } else {
              // Handle XP purchase or other payment types
              Alert.alert('Success', 'Payment completed!');
              fetchWhoLikedYou();
              setRevealing(false);
              return;
            }
          } else if (statusResp.data.status === 'failed') {
            Alert.alert('Payment Failed', 'Payment was not successful.');
            setRevealing(false);
            return;
          }
        } catch (e) {
          // ignore errors during polling
          console.log('[WhoLikedYouScreen] Payment status poll error:', e);
        }
        
        if (attempts < maxAttempts) {
          setTimeout(poll, 3000);
        } else {
          Alert.alert('Timeout', 'Payment could not be confirmed. Please check your payment history.');
          setRevealing(false);
        }
      };
      
      // Start polling after a short delay
      setTimeout(poll, 3000);
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Failed to initiate payment.');
      setRevealing(false);
    }
  };
  
  // Function to refresh payment history
  const refreshPaymentHistory = async () => {
    try {
      // Emit an event that the PaymentHistoryScreen can listen for
      const { DeviceEventEmitter } = require('react-native');
      DeviceEventEmitter.emit('refreshPaymentHistory');
    } catch (error) {
      console.error('[WhoLikedYouScreen] Error refreshing payment history:', error);
    }
  };
  
  // Function to refresh notifications
  const refreshNotifications = async () => {
    try {
      // Emit an event that the NotificationsScreen can listen for
      const { DeviceEventEmitter } = require('react-native');
      DeviceEventEmitter.emit('refreshNotifications');
    } catch (error) {
      console.error('[WhoLikedYouScreen] Error refreshing notifications:', error);
    }
  };

  const [loading, setLoading] = useState(true);
  const [skeleton, setSkeleton] = useState(false);
  const [currentXP, setCurrentXP] = useState<number | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [summary, setSummary] = useState<WhoLikedYouResponse | null>(null);
  const [details, setDetails] = useState<WhoLikedYouDetailResponse | null>(null);
  const [spending, setSpending] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<number[]>([]);
  const [hintInfo, setHintInfo] = useState<{ year?: string; branch?: string } | null>(null);
  const [halfInfo, setHalfInfo] = useState<{ initial?: string; blurred_profile_photo?: string } | null>(null);
  const [modalType, setModalType] = useState<'hint' | 'half' | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'revealed' | 'hidden'>('all');
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'WhoLikedYou'>>();
  const highlightUserId = route.params?.highlightUserId;
  const flatListRef = useRef<any>(null);
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  const { setUnreadLikedByCount, refreshBadgeCounts } = useNotifications();

  // Navigation focus listener to always refresh badge counts
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', async () => {
      try {
        console.log('[WhoLikedYouScreen] Screen focused, refreshing badge counts');
        await refreshBadgeCounts();
        console.log('[WhoLikedYouScreen] Badge counts refreshed on focus');
      } catch (err) {
        console.error('[WhoLikedYouScreen] Error refreshing badge counts on focus:', err);
      }
    });
    return unsubscribe;
  }, [navigation, refreshBadgeCounts]);

  useEffect(() => {
    let isMounted = true;
    // 1. Try to load cached likes instantly
    AsyncStorage.getItem(WHO_LIKED_YOU_CACHE_KEY).then(cached => {
      if (cached && isMounted) {
        try {
          const parsed: { summary: WhoLikedYouResponse | null, details: WhoLikedYouDetailResponse | null } = JSON.parse(cached);
          setSummary(parsed.summary || null);
          setDetails(parsed.details || null);
          setLoading(false);
        } catch {
          setSkeleton(true);
        }
      } else {
        setSkeleton(true);
      }
    });
    // 2. Fetch fresh data in background
    const fetchAll = async () => {
      await fetchWhoLikedYou();
      fetchBlocked();
      fetchXPData();
    };
    fetchAll().then(() => {
      if (isMounted) {
        setSkeleton(false);
      }
    });
    const sub1 = DeviceEventEmitter.addListener('refreshAfterUnblock', () => {
      fetchWhoLikedYou();
      fetchBlocked();
    });
    const sub2 = DeviceEventEmitter.addListener('refreshAfterBlock', () => {
      fetchWhoLikedYou();
      fetchBlocked();
    });
    const sub3 = DeviceEventEmitter.addListener('refreshAfterDecline', () => {
      fetchWhoLikedYou();
    });
    return () => { isMounted = false; sub1.remove(); sub2.remove(); sub3.remove(); };
  }, []);

  useEffect(() => {
    if (highlightUserId && details?.likes) {
      const idx = details.likes.findIndex((item: any) => item.liker === highlightUserId);
      if (idx >= 0 && flatListRef.current) {
        flatListRef.current.scrollToIndex({ index: idx, animated: true });
      }
    }
  }, [highlightUserId, details?.likes]);

  const fetchBlocked = async () => {
    try {
      const users = await fetchBlockedUsers();
      setBlockedUsers(users.map((u: any) => u.id));
    } catch (e) {
      setBlockedUsers([]);
    }
  };

  const fetchWhoLikedYou = async () => {
    setLoading(true);
    try {
      const summaryResponse = await swipeAPI.getWhoLikedYou();
      const detailsResponse = await swipeAPI.getWhoLikedYouDetail();
      setSummary(summaryResponse.data);
      setDetails(detailsResponse.data);
      // Update cache
      AsyncStorage.setItem(WHO_LIKED_YOU_CACHE_KEY, JSON.stringify({summary: summaryResponse.data, details: detailsResponse.data}));
    } catch (err: any) {
      setSummary(null);
      setDetails(null);
    } finally {
      setLoading(false);
    }
  };

  const fetchXPData = async () => {
    try {
      const xpRes = await api.get('/users/xp/status/');
      if (xpRes.data && typeof xpRes.data.xp === 'number') {
        setCurrentXP(xpRes.data.xp);
      } else {
        setCurrentXP(0);
      }
    } catch {
      setCurrentXP(0);
    }
  };

  const handleRevealSingle = async (likeId: number, unlockMethod: 'xp' | 'payment') => {
    try {
      setRevealing(true);
      const response = await swipeAPI.revealWhoLikedYou(likeId, unlockMethod);

      Alert.alert("Success", response.data.message);
      DeviceEventEmitter.emit('refreshAfterReveal');
      fetchWhoLikedYou(); // Refresh data
    } catch (error: any) {
      console.error("Error revealing like:", error);
      if (error?.response?.status === 401 || error?.response?.status === 403) {
        Alert.alert('Session Expired', 'Please log in again to reveal likes.', [
          { text: 'OK', onPress: () => navigation.reset({ index: 0, routes: [{ name: 'Login' }] }) }
        ]);
        return;
      }
      Alert.alert("Error", error.response?.data?.error || "Failed to reveal like.");
    } finally {
      setRevealing(false);
    }
  };

  const handleRevealAll = async (unlockMethod: 'xp' | 'payment') => {
    if (!summary?.hidden_count) {
      Alert.alert("No hidden likes", "You don't have any hidden likes to reveal.");
      return;
    }

    const method = unlockMethod === 'xp' ? 'XP' : 'Payment';
    const cost = unlockMethod === 'xp' ? `${summary.xp_cost} XP` : `$${summary.payment_cost}`;

    Alert.alert(
      `Reveal All Likes`,
      `This will reveal all ${summary.hidden_count} hidden likes using ${method} (${cost}). Continue?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reveal All",
          style: "destructive",
          onPress: async () => {
            try {
              setRevealing(true);
              const response = await swipeAPI.revealAllWhoLikedYou(unlockMethod);

              Alert.alert("Success", response.data.message);
              DeviceEventEmitter.emit('refreshAfterReveal');
              fetchWhoLikedYou(); // Refresh data
            } catch (error: any) {
              console.error("Error revealing all likes:", error);
              if (error?.response?.status === 401 || error?.response?.status === 403) {
                Alert.alert('Session Expired', 'Please log in again to reveal likes.', [
                  { text: 'OK', onPress: () => navigation.reset({ index: 0, routes: [{ name: 'Login' }] }) }
                ]);
                return;
              }
              Alert.alert("Error", error.response?.data?.error || "Failed to reveal likes.");
            } finally {
              setRevealing(false);
            }
          },
        },
      ]
    );
  };

  // Spend XP for reveal actions
  const handleSpendXP = async (action: 'hint_reveal' | 'half_reveal' | 'full_reveal', targetUserId: number, username: string) => {
    setSpending(true);
    try {
      const res = await api.post('/users/xp/spend/', {
        action,
        target_user_id: targetUserId,
      });
      Alert.alert('Success', res.data.message || `Revealed info for ${username}`);
      fetchXPData(); // Refresh XP
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Failed to spend XP.');
    } finally {
      setSpending(false);
    }
  };

  const handleHintReveal = async (targetUserId: number, item?: any) => {
    if (!targetUserId || isNaN(Number(targetUserId))) {
      console.log('DEBUG invalid targetUserId for hint reveal:', targetUserId, item);
      Alert.alert('Error', 'Invalid user for hint reveal.');
      return;
    }
    try {
      setSpending(true);
      const res = await unlockHint(targetUserId);
      setHintInfo({ year: res.data.year, branch: res.data.branch });
      setModalType('hint');
      fetchXPData(); // Refresh XP
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Failed to reveal hint.');
    } finally {
      setSpending(false);
    }
  };
  const handleHalfReveal = async (targetUserId: number, item?: any) => {
    if (!targetUserId || isNaN(Number(targetUserId))) {
      console.log('DEBUG invalid targetUserId for half reveal:', targetUserId, item);
      Alert.alert('Error', 'Invalid user for half reveal.');
      return;
    }
    try {
      setSpending(true);
      const res = await halfRevealHint(targetUserId);
      console.log('DEBUG half reveal response:', res.data);
      
      // Handle both possible property names from backend
      const blurredPhoto = res.data.blurred_profile_photo || res.data.blurred_photo_url;
      
      setHalfInfo({ 
        initial: res.data.initial, 
        blurred_profile_photo: blurredPhoto 
      });
      setModalType('half');
      fetchXPData(); // Refresh XP
    } catch (err: any) {
      console.error('DEBUG half reveal error:', err);
      Alert.alert('Error', err?.response?.data?.error || 'Failed to half reveal.');
    } finally {
      setSpending(false);
    }
  };

  const handlePaymentReveal = (likeId: number, liker: number, username?: string) => {
    // Payment functionality removed - Cashfree integration removed
    Alert.alert('Payment Unavailable', 'Payment functionality is currently unavailable.');
  };

  // Add handlers for stats card clicks
  const handleScrollToFirst = (type: 'hidden' | 'revealed' | 'all') => {
    if (!details?.likes || !flatListRef.current) return;
    if (type === 'all') {
      flatListRef.current.scrollToOffset({ offset: 0, animated: true });
      return;
    }
    const idx = details.likes.findIndex((item: any) =>
      type === 'hidden' ? !item.is_revealed : item.is_revealed
    );
    if (idx >= 0) {
      flatListRef.current.scrollToIndex({ index: idx, animated: true });
    }
  };

  // 1. Add the decline handler
  const handleDecline = async (likeId: number) => {
    try {
      await swipeAPI.declineLike(likeId);
      // Remove the declined user from the local details.likes list
      setDetails((prev) => prev && {
      ...prev,
      likes: prev.likes.filter((item: any) => item.id !== likeId)
    });
    Alert.alert('Declined', 'User removed from your liked by list.');
    // Update badge count immediately after decline
    await refreshBadgeCounts();
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Failed to decline user.');
    }
  };

  const renderHiddenLike = ({ item }: { item: any }) => (
    <View style={themedStyles.hiddenLikeCard}>
  {/* User XP Display */}
  {/*<View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6, justifyContent: 'flex-end' }}>
    <Ionicons name="diamond" size={18} color="#f59e42" style={{ marginRight: 4 }} />
    <Text style={{ color: '#f59e42', fontWeight: 'bold', fontSize: 16 }}>Your XP: {currentXP !== null ? currentXP : '--'}</Text>
  </View>*/}
      <View style={themedStyles.hiddenLikeContent}>
        <View style={themedStyles.mysteryIconContainer}>
          <Ionicons name="person" size={40} color="#9ca3af" />
          <View style={themedStyles.questionMark}>
            <Text style={themedStyles.questionMarkText}>?</Text>
          </View>
        </View>
        <View style={themedStyles.hiddenLikeInfo}>
          <Text style={themedStyles.hiddenLikeTitle}>Someone liked you!</Text>
          <Text style={themedStyles.hiddenLikeSubtitle}>
            {new Date(item.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })}
          </Text>
          {/* Show hint if revealed */}
          {/*{item.hint_revealed && (
            <View style={{ marginTop: 8, backgroundColor: '#eef2ff', borderRadius: 8, padding: 8 }}>
              <Text style={{ color: '#6366f1', fontWeight: 'bold' }}>Hint Unlocked!</Text>
              <Text style={{ color: '#374151' }}>Year: {item.year || 'N/A'}</Text>
              <Text style={{ color: '#374151' }}>Branch: {item.branch || 'N/A'}</Text>
        </View>
          )}*/}
      </View>
      </View>
      <View style={themedStyles.unlockOptions}>
        <TouchableOpacity
          style={[themedStyles.unlockButton, themedStyles.xpUnlockButton]}
          onPress={() => handleRevealSingle(item.id, 'xp')}
          disabled={revealing}
        >
          <Ionicons name="diamond" size={16} color="#ffffff" />
          <Text style={themedStyles.unlockButtonText}>
            {summary?.xp_cost} XP
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[themedStyles.unlockButton, themedStyles.paymentUnlockButton]}
          onPress={() => handleUnlockPayment(item.id)}
          disabled={revealing}
        >
          <Ionicons name="card" size={16} color="#ffffff" />
          <Text style={themedStyles.unlockButtonText}>
            ₹{unlockPrice}
          </Text>
        </TouchableOpacity>
      </View>
      {/* Add XP spend actions for hidden users only */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
        <TouchableOpacity
          style={[themedStyles.spendXPButton, { backgroundColor: '#6366f1' }]}
          onPress={() => handleHintReveal(item.liker, item)}
          disabled={spending}
        >
          <Text style={themedStyles.spendXPButtonText}>Reveal Hint ({HINT_REVEAL_XP_COST} XP)</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[themedStyles.spendXPButton, { backgroundColor: '#f59e42' }]}
          onPress={() => handleHalfReveal(item.liker, item)}
          disabled={spending}
        >
          <Text style={themedStyles.spendXPButtonText}>Half Reveal ({HALF_REVEAL_XP_COST} XP)</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[themedStyles.spendXPButton, { backgroundColor: '#10b981' }]}
          onPress={() => handleRevealSingle(item.id, 'xp')}
          disabled={spending}
        >
          <Text style={themedStyles.spendXPButtonText}>Full Reveal ({summary?.xp_cost ?? '--'} XP)</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderRevealedLike = ({ item }: { item: any }) => {
    console.log('DEBUG revealed:', item.liker_username, item.liker_profile_photo);
    return (
      <View style={themedStyles.revealedLikeCard}>
        <View style={themedStyles.revealedLikeHeader}>
          <View style={themedStyles.profileSection}>
            <TouchableOpacity
  style={themedStyles.profileImageContainer}
  onPress={() => {
    if (item.liker && item.liker > 0) {
      navigation.navigate('UserProfileDetail', { userId: item.liker, username: item.liker_username, fromWhoLikedYou: false, likeId: item.id } as any);
    }
  }}
  activeOpacity={0.8}
>
  {(() => {
    const imageSource = getProfileImageSource(item.liker_profile_photo);
    
    if (imageSource) {
      return (
        <Image 
          source={imageSource}
          style={themedStyles.profileImage}
          onError={() => {
            // Optional: Handle image load errors
            console.log('Failed to load profile image for:', item.liker_username);
          }}
        />
      );
    } else {
      return (
        <View style={themedStyles.defaultProfileImage}>
          <Ionicons name="person" size={24} color="#9ca3af" />
        </View>
      );
    }
  })()}
</TouchableOpacity>
            <View style={themedStyles.profileInfoInline}>
              <View style={themedStyles.profileInfoTextRow}>
                <Text style={themedStyles.profileName}>{item.liker_username}</Text>
                {/* Removed small profile pic next to username */}
              </View>
              <Text style={themedStyles.profileCollege}>{item.liker_college_name}</Text>
              <View style={themedStyles.unlockMethodBadge}>
                <Ionicons 
                  name={item.unlock_method === 'xp' ? 'diamond' : 'card'} 
                  size={12} 
                  color="#ffffff" 
                />
                <Text style={themedStyles.unlockMethodText}>
                  {item.unlock_method === 'xp' ? 'XP Unlock' : 'Payment Unlock'}
                </Text>
              </View>
            </View>
          </View>
          <Text style={themedStyles.likeDate}>
            {new Date(item.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric'
            })}
          </Text>
        </View>
        {(item.liker_bio || item.liker_hobbies) && (
          <View style={themedStyles.profileDetails}>
            {item.liker_bio && (
              <View style={themedStyles.detailItem}>
                <Text style={themedStyles.detailLabel}>Bio</Text>
                <Text style={themedStyles.detailText}>{item.liker_bio}</Text>
              </View>
            )}
            {item.liker_hobbies && (
              <View style={themedStyles.detailItem}>
                <Text style={themedStyles.detailLabel}>Hobbies</Text>
                <Text style={themedStyles.detailText}>{item.liker_hobbies}</Text>
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderLikeItem = ({ item }: { item: any }) => {
    console.log('DEBUG hidden like item:', item);
    return item.is_revealed ? renderRevealedLike({ item }) : renderHiddenLike({ item });
  };

  // Filter likes for FlatList based on filterMode
  const filteredLikes = (details?.likes || []).filter((item: any) => {
    if (blockedUsers.includes(item.liker)) return false;
    if (filterMode === 'revealed') return item.is_revealed;
    if (filterMode === 'hidden') return !item.is_revealed;
    return true;
  });

  function getAbsoluteUrl(url: string | null | undefined): string | undefined {
    if (!url) return undefined;
    let result = url;
    if (typeof result === 'string') {
      result = result.trim();
      if (result.startsWith('http://')) {
        result = result.replace(/^http:\/\//i, 'https://');
      } else if (result.startsWith('https://')) {
        // already fine
      } else if (result.startsWith('/media/')) {
        let fullUrl = API_BASE_URL + result;
        if (fullUrl.startsWith('http://')) {
          fullUrl = fullUrl.replace(/^http:\/\//i, 'https://');
        }
        result = fullUrl;
      }
    }
    return result;
  }

  const Skeleton = () => (
    <View style={{padding: 24}}>
      {[1,2,3,4].map(i => (
        <View key={i} style={{height: 82, backgroundColor: '#e5e7eb', borderRadius: 16, marginBottom: 16, opacity: 0.6}} />
      ))}
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={themedStyles.container}>
        <LinearGradient colors={theme === 'dark' ? ['#18181b', '#23232b'] : ["#ffffff", "#f8fafc"]} style={themedStyles.gradient}>
          {skeleton ? (
            <Skeleton />
          ) : (
            <View style={themedStyles.loadingContainer}>
              <ActivityIndicator size="large" color="#6366f1" />
              <Text style={themedStyles.loadingText}>Loading likes...</Text>
            </View>
          )}
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={themedStyles.container}>
      <LinearGradient colors={theme === 'dark' ? ['#18181b', '#23232b'] : ["#ffffff", "#f8fafc"]} style={themedStyles.gradient}>
        {/* Header */}
        <View style={themedStyles.header}>
          <View style={themedStyles.headerContent}>
            <Text style={themedStyles.headerTitle}>Who Liked You</Text>
            <Text style={themedStyles.headerSubtitle}>
              {summary?.total_likes || 0} people are interested in you
            </Text>
          </View>
          <TouchableOpacity style={themedStyles.refreshButton} onPress={fetchWhoLikedYou}>
            <Ionicons name="refresh" size={20} color={theme === 'dark' ? '#a1a1aa' : '#6b7280'} />
          </TouchableOpacity>
        </View>
        {/* Stats Cards */}
        <View style={themedStyles.statsContainer}>
          <TouchableOpacity style={[themedStyles.statCard, filterMode === 'all' && { borderColor: '#6C63FF', borderWidth: 2 }]} onPress={() => setFilterMode('all')} activeOpacity={0.85}>
            <View style={themedStyles.statIconContainer}>
              <Ionicons name="heart" size={20} color="#ec4899" />
            </View>
            <Text style={themedStyles.statNumber}>{summary?.total_likes || 0}</Text>
            <Text style={themedStyles.statLabel}>Total Likes</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[themedStyles.statCard, filterMode === 'revealed' && { borderColor: '#10b981', borderWidth: 2 }]} onPress={() => setFilterMode('revealed')} activeOpacity={0.85}>
            <View style={themedStyles.statIconContainer}>
              <Ionicons name="eye" size={20} color="#10b981" />
            </View>
            <Text style={themedStyles.statNumber}>{summary?.revealed_count || 0}</Text>
            <Text style={themedStyles.statLabel}>Revealed</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[themedStyles.statCard, filterMode === 'hidden' && { borderColor: '#f59e0b', borderWidth: 2 }]} onPress={() => setFilterMode('hidden')} activeOpacity={0.85}>
            <View style={themedStyles.statIconContainer}>
              <Ionicons name="lock-closed" size={20} color="#f59e0b" />
            </View>
            <Text style={themedStyles.statNumber}>{summary?.hidden_count || 0}</Text>
            <Text style={themedStyles.statLabel}>Hidden</Text>
              </TouchableOpacity>
            </View>
        {/* Empty State */}
        {(!details?.likes || details.likes.length === 0) && (
          <View style={[themedStyles.emptyState, { paddingBottom: insets.bottom + 90 }]}> {/* Add extra bottom padding for nav */}
            <View style={themedStyles.emptyIconContainer}>
              <Ionicons name="heart-outline" size={60} color={theme === 'dark' ? '#444' : '#d1d5db'} />
            </View>
            <Text style={themedStyles.emptyTitle}>No likes yet</Text>
            <Text style={themedStyles.emptySubtitle}>
              Start swiping to get likes from other users!
            </Text>
          </View>
        )}
        {/* Likes List */}
        {filteredLikes.length > 0 && (
          <FlatList
            ref={flatListRef}
            data={filteredLikes}
            renderItem={({ item }) => (
              <View style={item.liker === highlightUserId ? themedStyles.highlighted : undefined}>
                {item.is_revealed ? renderRevealedLike({ item }) : renderHiddenLike({ item })}
              </View>
            )}
            keyExtractor={(item) => item.id.toString()}
            style={themedStyles.list}
            contentContainerStyle={[themedStyles.listContent, { paddingBottom: insets.bottom + 90 }]}
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={themedStyles.separator} />}
          />
        )}
        {/* Loading Overlay */}
        {revealing && (
          <View style={themedStyles.overlay}>
            <View style={themedStyles.overlayContent}>
              <ActivityIndicator size="large" color="#ffffff" />
              <Text style={themedStyles.overlayText}>Revealing identity...</Text>
            </View>
          </View>
        )}
      </LinearGradient>
      {/* Modal for hint/half reveal */}
      {modalType === 'hint' && hintInfo && (
        <View style={themedStyles.overlay}>
          <View style={themedStyles.overlayContent}>
            <Text style={themedStyles.overlayText}>Year: {hintInfo.year || 'N/A'}</Text>
            <Text style={themedStyles.overlayText}>Branch: {hintInfo.branch || 'N/A'}</Text>
            <TouchableOpacity onPress={() => setModalType(null)} style={{ marginTop: 16 }}>
              <Text style={{ color: '#ec4899', fontWeight: 'bold', fontSize: 16 }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      {modalType === 'half' && halfInfo && (
        <View style={themedStyles.overlay}>
          <View style={themedStyles.overlayContent}>
            <Text style={themedStyles.overlayText}>Initial: {halfInfo.initial || '?'}</Text>
            {halfInfo.blurred_profile_photo ? (
  (() => {
    // Always use getAbsoluteUrl and log for debugging
    const absoluteUrl = getAbsoluteUrl(halfInfo.blurred_profile_photo);
    console.log('[HalfRevealModal] Rendering blurred_profile_photo:', halfInfo.blurred_profile_photo, 'absoluteUrl:', absoluteUrl);
    if (absoluteUrl) {
      return (
        <Image
          source={{ uri: absoluteUrl }}
          style={{ width: 100, height: 100, borderRadius: 50, marginVertical: 12 }}
          onError={(e) => {
            console.log('[HalfRevealModal] Failed to load blurred_profile_photo:', halfInfo.blurred_profile_photo, 'absoluteUrl:', absoluteUrl, 'error:', e.nativeEvent);
          }}
          resizeMode="cover"
          defaultSource={require('../assets/placeholder-profile.png')}
        />
      );
    } else {
      console.log('[HalfRevealModal] No valid URL for blurred_profile_photo:', halfInfo.blurred_profile_photo);
      return (
        <View style={{ width: 100, height: 100, borderRadius: 50, marginVertical: 12, backgroundColor: '#f3f4f6', justifyContent: 'center', alignItems: 'center' }}>
          <Ionicons name="person" size={40} color={theme === 'dark' ? '#444' : '#9ca3af'} />
        </View>
      );
    }
  })()
) : (
  <View style={{ width: 100, height: 100, borderRadius: 50, marginVertical: 12, backgroundColor: '#f3f4f6', justifyContent: 'center', alignItems: 'center' }}>
    <Ionicons name="person" size={40} color={theme === 'dark' ? '#444' : '#9ca3af'} />
  </View>
)}
            <TouchableOpacity onPress={() => setModalType(null)} style={{ marginTop: 16 }}>
              <Text style={{ color: '#ec4899', fontWeight: 'bold', fontSize: 16 }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  gradient: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 16,
    paddingHorizontal: 24,
    marginTop: 30,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 11,
  },
  headerSubtitle: {
    fontSize: 14,
    color: "#6b7280",
    fontWeight: "500",
  },
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#f3f4f6",
    justifyContent: "center",
    alignItems: "center",
  },
  statsContainer: {
    flexDirection: "row",
    paddingHorizontal: 24,
    marginBottom: 20,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  statIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#fef3c7",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: "#6b7280",
    fontWeight: "500",
  },
  revealAllSection: {
    marginHorizontal: 24,
    marginBottom: 24,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  revealAllHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  revealAllTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginLeft: 8,
  },
  revealAllSubtitle: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 16,
  },
  revealAllButtons: {
    flexDirection: "row",
    gap: 12,
  },
  revealAllButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
  },
  xpRevealAllButton: {
    backgroundColor: "#ec4899",
  },
  paymentRevealAllButton: {
    backgroundColor: "#10b981",
  },
  revealAllButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 100, // Space for bottom tab
  },
  separator: {
    height: 12,
  },
  hiddenLikeCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  hiddenLikeContent: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  mysteryIconContainer: {
    position: "relative",
    marginRight: 16,
  },
  questionMark: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#ec4899",
    justifyContent: "center",
    alignItems: "center",
  },
  questionMarkText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "bold",
  },
  hiddenLikeInfo: {
    flex: 1,
  },
  hiddenLikeTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 4,
  },
  hiddenLikeSubtitle: {
    fontSize: 14,
    color: "#6b7280",
  },
  unlockOptions: {
    flexDirection: "row",
    gap: 12,
  },
  unlockButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    gap: 6,
  },
  xpUnlockButton: {
    backgroundColor: "#ec4899",
  },
  paymentUnlockButton: {
    backgroundColor: "#10b981",
  },
  unlockButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  revealedLikeCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  revealedLikeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  profileSection: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  profileImageContainer: {
    marginRight: 12,
  },
  profileImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  defaultProfileImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#f3f4f6",
    justifyContent: "center",
    alignItems: "center",
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 2,
  },
  profileCollege: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 6,
  },
  unlockMethodBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ec4899",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: "flex-start",
    gap: 4,
  },
  unlockMethodText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "600",
  },
  likeDate: {
    fontSize: 12,
    color: "#9ca3af",
  },
  profileDetails: {
    gap: 12,
  },
  detailItem: {
    gap: 4,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6b7280",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  detailText: {
    fontSize: 14,
    color: "#374151",
    lineHeight: 20,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  emptyIconContainer: {
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    color: "#6b7280",
    textAlign: "center",
    lineHeight: 22,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#6b7280",
    fontWeight: "500",
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  overlayContent: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  overlayText: {
    color: "#1f2937",
    fontSize: 16,
    fontWeight: "600",
    marginTop: 12,
  },
  profileInfoRow: { flexDirection: 'row', alignItems: 'center' },
  profilePicSmall: { width: 28, height: 28, borderRadius: 14, marginRight: 8 },
  profileInfoInline: { flex: 1, justifyContent: 'center' },
  profileInfoTextRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  spendXPButton: {
    flex: 1,
    marginHorizontal: 4,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spendXPButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  highlighted: {
    borderWidth: 2,
    borderColor: '#f59e42',
    borderRadius: 16,
  },
});

const stylesDark = StyleSheet.create({
  ...styles,
  container: { flex: 1, backgroundColor: '#18181b' },
  gradient: { flex: 1 },
  headerTitle: { ...styles.headerTitle, color: '#f3f4f6' },
  headerSubtitle: { ...styles.headerSubtitle, color: '#a1a1aa' },
  refreshButton: { ...styles.refreshButton, backgroundColor: '#23232b' },
  statCard: { ...styles.statCard, backgroundColor: '#23232b' },
  statNumber: { ...styles.statNumber, color: '#f3f4f6' },
  statLabel: { ...styles.statLabel, color: '#a1a1aa' },
  statIconContainer: { ...styles.statIconContainer, backgroundColor: '#44403c' },
  revealAllSection: { ...styles.revealAllSection, backgroundColor: '#23232b' },
  revealAllTitle: { ...styles.revealAllTitle, color: '#f3f4f6' },
  revealAllSubtitle: { ...styles.revealAllSubtitle, color: '#a1a1aa' },
  revealAllButton: { ...styles.revealAllButton },
  xpRevealAllButton: { ...styles.xpRevealAllButton },
  paymentRevealAllButton: { ...styles.paymentRevealAllButton },
  revealAllButtonText: { ...styles.revealAllButtonText },
  hiddenLikeCard: { ...styles.hiddenLikeCard, backgroundColor: '#23232b' },
  hiddenLikeTitle: { ...styles.hiddenLikeTitle, color: '#f3f4f6' },
  hiddenLikeSubtitle: { ...styles.hiddenLikeSubtitle, color: '#a1a1aa' },
  unlockOptions: { ...styles.unlockOptions },
  unlockButton: { ...styles.unlockButton },
  xpUnlockButton: { ...styles.xpUnlockButton },
  paymentUnlockButton: { ...styles.paymentUnlockButton },
  unlockButtonText: { ...styles.unlockButtonText },
  spendXPButton: { ...styles.spendXPButton },
  spendXPButtonText: { ...styles.spendXPButtonText },
  revealedLikeCard: { ...styles.revealedLikeCard, backgroundColor: '#23232b' },
  revealedLikeHeader: { ...styles.revealedLikeHeader },
  profileSection: { ...styles.profileSection },
  profileImageContainer: { ...styles.profileImageContainer },
  profileImage: { ...styles.profileImage },
  defaultProfileImage: { ...styles.defaultProfileImage, backgroundColor: '#23232b' },
  profileInfoInline: { ...styles.profileInfoInline },
  profileInfoTextRow: { ...styles.profileInfoTextRow },
  profileName: { ...styles.profileName, color: '#f3f4f6' },
  profileCollege: { ...styles.profileCollege, color: '#a1a1aa' },
  unlockMethodBadge: { ...styles.unlockMethodBadge, backgroundColor: '#6366f1' },
  unlockMethodText: { ...styles.unlockMethodText },
  likeDate: { ...styles.likeDate, color: '#a1a1aa' },
  profileDetails: { ...styles.profileDetails },
  detailItem: { ...styles.detailItem },
  detailLabel: { ...styles.detailLabel, color: '#a1a1aa' },
  detailText: { ...styles.detailText, color: '#f3f4f6' },
  emptyState: { ...styles.emptyState },
  emptyIconContainer: { ...styles.emptyIconContainer, backgroundColor: '#23232b' },
  emptyTitle: { ...styles.emptyTitle, color: '#f3f4f6' },
  emptySubtitle: { ...styles.emptySubtitle, color: '#a1a1aa' },
  loadingContainer: { ...styles.loadingContainer },
  loadingText: { ...styles.loadingText, color: '#a1a1aa' },
  overlay: { ...styles.overlay, backgroundColor: 'rgba(0,0,0,0.7)' },
  overlayContent: { ...styles.overlayContent, backgroundColor: '#23232b' },
  overlayText: { ...styles.overlayText, color: '#f3f4f6' },
});

export default WhoLikedYouScreen;
