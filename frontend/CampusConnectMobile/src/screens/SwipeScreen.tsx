import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Dimensions, TouchableOpacity, Alert, Switch, Animated, PanResponder, DeviceEventEmitter, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import SwipeCard from '../components/SwipeCard';
import ActionButtons from '../components/ActionButtons';
import LoadingSpinner from '../components/LoadingSpinner';
import { useTheme } from '../context/ThemeContext';
import { useNavigation } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { swipeAPI, mapSwipeResponseToProfile } from '../utils/swipe-api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Cache } from '../utils/cache';
import api from '../utils/api';
import { useNotifications } from '../context/NotificationsContext';
import type { SwipeProfile } from '../types/profile';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';

const { width } = Dimensions.get('window');

const SwipeScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;
  const { unreadCount } = useNotifications();

  const [currentProfile, setCurrentProfile] = useState<SwipeProfile | null>(null);
  const [nextProfiles, setNextProfiles] = useState<SwipeProfile[]>([]); // queue of up to 2 upcoming profiles
  const [loading, setLoading] = useState(true);
  const [noMoreProfiles, setNoMoreProfiles] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // const [filterSameCollege, setFilterSameCollege] = useState<boolean | null>(null);
  // const [toggleLoading, setToggleLoading] = useState(false);

  // Animation
  const pan = useRef(new Animated.ValueXY()).current;
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    // Load cached current profile instantly (if any), then refresh from backend.
    (async () => {
      let hadCached = false;
      try {
        const cached = await Cache.get<SwipeProfile | null>('@cache_swipe_current_profile');
        if (cached) {
          setCurrentProfile(cached);
          setNoMoreProfiles(false);
          setLoading(false); // show card immediately without spinner
          hadCached = true;
        }
      } catch {}

      // If no cached profile, show the loading spinner only for the very first fetch
      if (!hadCached) {
        setLoading(true);
      }
      try {
        await fetchNextProfile();
      } finally {
        if (!hadCached) {
          setLoading(false);
        }
      }
    })();
    // Listen for filter changes – just refresh profiles in background without spinner
    const sub = DeviceEventEmitter.addListener('refreshSwipeFilters', () => {
      fetchNextProfile();
    });
    return () => sub.remove();
  }, []);

  const fetchNextProfile = async () => {
  try {
    // Read filter preferences
    let filterGender = await AsyncStorage.getItem('filter_gender');
    const filterIntent = await AsyncStorage.getItem('filter_intent');
    const filterCollegeId = await AsyncStorage.getItem('filter_college_id');
    const filterYear = await AsyncStorage.getItem('filter_year');
    // Patch: Default gender to opposite for DATING if unset
    if ((!filterGender || filterGender === 'ALL') && filterIntent === 'DATING') {
      const userGender = await AsyncStorage.getItem('user_gender');
      if (userGender === 'F') filterGender = 'M';
      else if (userGender === 'M') filterGender = 'F';
      else filterGender = 'ALL';
    }
    let params: any = {};
    if (filterGender && filterGender !== 'ALL') params.gender = filterGender;
    if (filterIntent && filterIntent !== 'ALL') params.intent = filterIntent;
    if (filterCollegeId) params.college_id = Number(filterCollegeId);
    if (filterYear) params.year = filterYear;
    let response;
    try {
      if (Object.keys(params).length > 0) {
        response = await swipeAPI.getNextProfile(params);
      } else {
        response = await swipeAPI.getNextProfile();
      }
    } catch (err: any) {
      // If backend returns 404 (no user), set noMoreProfiles
      if (err?.response?.status === 404) {
        setCurrentProfile(null);
        setNoMoreProfiles(true);
        return false;
      } else {
        throw err;
      }
    }
    if (response.data && response.data.user_id) {
      const mapped = mapSwipeResponseToProfile(response.data);
      if (!currentProfile) {
        // If we don't have a current profile yet, use this as current
        setCurrentProfile(mapped);
        setNoMoreProfiles(false);
        pan.setValue({ x: 0, y: 0 });
        // Persist the primary card in cache
        try { await Cache.set('@cache_swipe_current_profile', mapped, 10 * 60 * 1000); } catch {}
      } else {
        // We already have a current card; append to prefetch queue (max length 2)
        setNextProfiles(prev => {
          if (prev.find(p => p.id === mapped.id)) return prev; // avoid duplicates
          if (prev.length >= 2) return prev; // already have 2 prefetched
          return [...prev, mapped];
        });
        setNoMoreProfiles(false);
      }
      return true;
    } else {
      setCurrentProfile(null);
      setNextProfiles([]);
      setNoMoreProfiles(true);
      try { await Cache.remove('@cache_swipe_current_profile'); } catch {}
      return false;
    }
  } catch (error: any) {
    // Only set noMoreProfiles for explicit 404, otherwise show error
    Alert.alert('Error', 'Failed to load profiles. Please try again.');
    return false;
  }
};
  // const fetchCollegeFilter = async () => {
  //   try {
  //     const { data } = await api.get('/users/dashboard/');
  //     setFilterSameCollege(data.filter_same_college);
  //   } catch (err) {
  //     setFilterSameCollege(null);
  //   }
  // };


  // const handleToggleCollegeFilter = async () => {
  //   if (filterSameCollege === null) return;
  //   try {
  //     setToggleLoading(true);
  //     const newValue = !filterSameCollege;
  //     await api.patch('/users/toggle-college-filter/', { filter_same_college: newValue });
  //     // Clear UI and reset before fetching
  //     setCurrentProfile(null);
  //     setNoMoreProfiles(false);
  //     setFilterSameCollege(newValue);
  //     await fetchNextProfile();
  //   } catch (err) {
  //     Alert.alert('Error', 'Failed to update college filter.');
  //   } finally {
  //     setToggleLoading(false);
  //   }
  // };


  const submitSwipeAction = async (action: 'like' | 'pass') => {
    if (!currentProfile) return;

    const swipedProfileId = currentProfile.id;

    // Instantly advance to the next profile from the queue, if available
    if (nextProfiles.length > 0) {
      setCurrentProfile(nextProfiles[0]);
      setNextProfiles(prev => prev.slice(1));
      pan.setValue({ x: 0, y: 0 });
    } else if (noMoreProfiles) {
      // We already know there are no more profiles, so hide the last card immediately
      setCurrentProfile(null);
    } else {
      // Fallback: no prefetched card and we don't yet know if more profiles exist.
      // Hide current card and show loader while backend decides.
      setCurrentProfile(null);
      setLoading(true);
    }

    try {
      await swipeAPI.submitSwipeAction({ profile_id: swipedProfileId, action });
    } catch (error) {
      console.error('Error submitting swipe:', error);
      Alert.alert('Error', 'Failed to submit action. Please try again.');
      pan.setValue({ x: 0, y: 0 });
    } finally {
      // Refill prefetch queue (or currentProfile if it was empty)
      try {
        await fetchNextProfile();
      } finally {
        // Ensure loader is turned off once network work is done
        setLoading(false);
      }
    }
  };

  // Swipe animation
  const animateSwipe = (direction: 'left' | 'right', callback: () => void) => {
    if (isAnimating) return;
    setIsAnimating(true);
    const toValue = direction === 'left' ? -width * 1.2 : width * 1.2;
    Animated.timing(pan.x, { toValue, duration: 120, useNativeDriver: true }).start(() => {
      callback();
      pan.setValue({ x: 0, y: 0 });
      setIsAnimating(false);
    });
  };

  const handleLike = () => animateSwipe('right', () => submitSwipeAction('like'));
  const handlePass = () => animateSwipe('left', () => submitSwipeAction('pass'));

  // PanResponder for drag
  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dx) > 10,
    onPanResponderMove: (_, gestureState) => {
      pan.setValue({ x: gestureState.dx, y: 0 });
    },
    onPanResponderRelease: (_, gestureState) => {
      const threshold = width * 0.22;
      if (gestureState.dx > threshold) {
        animateSwipe('right', () => submitSwipeAction('like'));
      } else if (gestureState.dx < -threshold) {
        animateSwipe('left', () => submitSwipeAction('pass'));
      } else {
        Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true }).start();
      }
    },
  });

  return (
    <SafeAreaView style={themedStyles.safe} edges={['top']}> 
      {/* Header */}
      <View style={[themedStyles.header, { paddingTop: 8 }]}> 
        <View style={themedStyles.headerRow}>
          <Text style={themedStyles.headerTitle}>Flingle</Text>
          <TouchableOpacity style={themedStyles.headerIcon} onPress={() => navigation.navigate('Notifications')}>
            <Ionicons name="notifications-outline" size={26} color={'#a21caf'} />
            {unreadCount > 0 && <View style={themedStyles.notificationDot} />}
          </TouchableOpacity>
        </View>
        <Text style={themedStyles.headerSubtitleLeft}>Swipe to connect with others</Text>
      </View>
      {/* College Filter Toggle */}
      {/**
      <View style={themedStyles.toggleRow}>
        <Text style={themedStyles.toggleLabel}>Show only users from my college</Text>
        <Switch
          value={!!filterSameCollege}
          onValueChange={handleToggleCollegeFilter}
          disabled={toggleLoading || filterSameCollege === null}
          thumbColor={filterSameCollege ? '#a21caf' : '#ccc'}
          trackColor={{ false: '#e5e7eb', true: '#fbcfe8' }}
        />
      </View>
      **/}

      {/* Main Card Container (Scrollable content + fixed action buttons) */}
      <View style={themedStyles.main}>
        <ScrollView contentContainerStyle={themedStyles.scrollContainer} showsVerticalScrollIndicator={false}>
          <View style={themedStyles.main}>
            {loading ? (
              <LoadingSpinner />
            ) : noMoreProfiles ? (
              <View style={themedStyles.emptyContainer}>
                <View style={themedStyles.emptyIconContainer}>
                  <Ionicons name="heart-outline" size={48} color="#ec4899" />
                </View>
                <Text style={themedStyles.emptyTitle}>No More Profiles</Text>
                <Text style={themedStyles.emptySubtitle}>You've seen all the profiles in your area. Check back later for more!</Text>
                <TouchableOpacity style={themedStyles.expandBtn} onPress={fetchNextProfile}>
                  <Text style={themedStyles.expandBtnText}>Refresh</Text>
                </TouchableOpacity>
              </View>
            ) : currentProfile ? (
              <Animated.View style={[themedStyles.animatedCard, { transform: [{ translateX: pan.x }], zIndex: 10 }]} {...panResponder.panHandlers}>
                <SwipeCard user={{
                  id: currentProfile.id.toString(),
                  name: currentProfile.name,
                  age: 18, // fallback value, or map if available
                  college: currentProfile.college_name,
                  year: (currentProfile as any).year,
                  branch: (currentProfile as any).branch,
                  intent: { type: (['Dating','Friend','Study'].includes(currentProfile.intent) ? currentProfile.intent : 'Dating') as 'Dating' | 'Friend' | 'Study', emoji: '' },
                  bio: currentProfile.bio,
                  interests: currentProfile.hobbies ? currentProfile.hobbies.split(',').map((s: string) => s.trim()) : [],
                  photos: [currentProfile.profile_photo, ...(currentProfile.extra_photos || [])].filter(Boolean) as string[],
                }}
                isVisible={true}
                zIndex={10}
                onSwipe={() => {}}
                />
              </Animated.View>
            ) : null}
            {/* Action Buttons (now scrollable, not fixed) */}
            {!loading && !noMoreProfiles && currentProfile && (
              <ActionButtons onLike={handleLike} onPass={handlePass} />
            )}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    paddingTop: 36,
    paddingBottom: 12,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#fbcfe8',
    zIndex: 10,
    backgroundColor: '#ffffff',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    fontFamily: 'System',
  },
  headerIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    position: 'relative',
  },
  notificationDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ef4444',
    borderWidth: 2,
    borderColor: '#fff',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 8,
    marginBottom: 26, // increased for more space before SwipeCard
  },
  toggleLabel: {
    fontSize: 16,
    color: '#1a1a2e',
    fontWeight: '500',
  },
  main: { flex: 1, position: 'relative' },
  animatedCard: {
    width: '100%',
    maxWidth: 400,
    height: '85%',
    alignSelf: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyIconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#fbcfe8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#a21caf',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#a78bfa',
    textAlign: 'center',
    marginBottom: 12,
  },
  expandBtn: {
    backgroundColor: '#ec4899',
    borderRadius: 24,
    paddingHorizontal: 32,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#ec4899',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
  },
  expandBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
    letterSpacing: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 120,
  },
  headerSubtitleLeft: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'left',
    alignSelf: 'flex-start',
    marginTop: 2,
    marginLeft: 4,
  },
});

const stylesDark = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#18181b' },
  header: {
    paddingBottom: 12,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#23232b',
    zIndex: 10,
    backgroundColor: '#18181b',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontSize: 24, fontWeight: 'bold', fontFamily: 'System', color: '#f3f4f6' },
  headerIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, position: 'relative' },
  notificationDot: { position: 'absolute', top: 2, right: 2, width: 10, height: 10, borderRadius: 5, backgroundColor: '#ef4444', borderWidth: 2, borderColor: '#23232b' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 8, marginBottom: 26 },
  toggleLabel: { fontSize: 16, color: '#f3f4f6', fontWeight: '500' },
  main: { flex: 1, position: 'relative', backgroundColor: '#18181b' },
  animatedCard: { width: '100%', maxWidth: 400, height: '85%', alignSelf: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyIconContainer: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#23232b', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  emptyTitle: { fontSize: 22, fontWeight: 'bold', color: '#a5b4fc', marginBottom: 6 },
  emptySubtitle: { fontSize: 16, color: '#a1a1aa', textAlign: 'center', marginBottom: 12 },
  expandBtn: { backgroundColor: '#6366f1', borderRadius: 24, paddingHorizontal: 32, paddingVertical: 12, alignItems: 'center', marginTop: 8, shadowColor: '#6366f1', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 8, elevation: 6 },
  expandBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16, letterSpacing: 1 },
  scrollContainer: { flexGrow: 1, justifyContent: 'center', paddingBottom: 120 },
  headerSubtitleLeft: { fontSize: 16, color: '#a1a1aa', textAlign: 'left', alignSelf: 'flex-start', marginTop: 2, marginLeft: 4 },
});

export default SwipeScreen;


