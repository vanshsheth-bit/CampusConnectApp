import React, { useEffect, useState, useRef } from 'react';
import { DeviceEventEmitter, AppState } from 'react-native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  ActivityIndicator,
  Share,
  TextInput,
  Linking,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import api, { paymentAPI } from '../utils/api';
import { useTheme } from '../context/ThemeContext';
import { RewardedAd, RewardedAdEventType, AdEventType, TestIds } from 'react-native-google-mobile-ads';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Cache } from '../utils/cache';
// Define styles at the top of the file to avoid reference before declaration errors
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9ff',
  },
  header: {
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingVertical: 16,
    top: 20,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e8eaed',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#1a1a2e',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  balanceCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    marginVertical: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  balanceContent: {
    flex: 1,
  },
  balanceLabel: {
    fontSize: 16,
    color: '#6b7280',
    marginBottom: 4,
  },
  balanceAmount: {
    fontSize: 36,
    fontWeight: '800',
    color: '#4f46e5',
    marginBottom: 4,
  },
  balanceTap: {
    fontSize: 14,
    color: '#9ca3af',
  },
  balanceIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fef3c7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  balanceIconText: {
    fontSize: 28,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 16,
  },
  actionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  iconText: {
    fontSize: 20,
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  actionDescription: {
    fontSize: 14,
    color: '#6b7280',
  },
  actionRight: {
    alignItems: 'flex-end',
  },
  xpAmount: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  xpEarn: {
    color: '#10b981',
  },
  xpCost: {
    color: '#ef4444',
  },
  actionButton: {
    backgroundColor: '#4f46e5',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  actionButtonDisabled: {
    backgroundColor: '#d1d5db',
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  actionButtonTextDisabled: {
    color: '#9ca3af',
  },
  historyContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  transactionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  transactionLeft: {
    flex: 1,
  },
  transactionAction: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  transactionDate: {
    fontSize: 14,
    color: '#6b7280',
  },
  transactionTime: {
    fontSize: 14,
    color: '#6b7280',
  },
  transactionRelative: {
    fontSize: 14,
    color: '#6b7280',
  },
  transactionTimeSeparator: {
    fontSize: 12,
    color: '#9ca3af',
    marginHorizontal: 6,
  },
  transactionTimeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: '600',
  },
  transactionEarned: {
    color: '#10b981',
  },
  transactionSpent: {
    color: '#ef4444',
  },
  sectionBlock: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 18,
    marginBottom: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  sectionHeading: {
    fontSize: 20,
    fontWeight: '700',
    color: '#4f46e5',
    marginBottom: 2,
    letterSpacing: 0.2,
  },
  sectionSubheading: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 10,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: '#f3f4f6',
    marginBottom: 12,
    marginTop: 2,
  },
  emptyHistory: {
    color: '#9ca3af',
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: 16,
  },
});

// Dark theme styles defined at the top to avoid reference before declaration errors
const stylesDark = StyleSheet.create({
  ...styles,
  container: { ...styles.container, backgroundColor: '#18181b' },
  header: { ...styles.header, backgroundColor: '#23232b', borderBottomColor: '#23232b' },
  headerTitle: { ...styles.headerTitle, color: '#f3f4f6' },
  scrollView: { ...styles.scrollView, backgroundColor: '#18181b' },
  balanceCard: { ...styles.balanceCard, backgroundColor: '#23232b' },
  balanceLabel: { ...styles.balanceLabel, color: '#a1a1aa' },
  balanceAmount: { ...styles.balanceAmount, color: '#a5b4fc' },
  balanceTap: { ...styles.balanceTap, color: '#6b7280' },
  balanceIcon: { ...styles.balanceIcon, backgroundColor: '#3730a3' },
  sectionBlock: { ...styles.sectionBlock, backgroundColor: '#23232b' },
  sectionHeading: { ...styles.sectionHeading, color: '#a5b4fc' },
  sectionSubheading: { ...styles.sectionSubheading, color: '#a1a1aa' },
  sectionDivider: { ...styles.sectionDivider, backgroundColor: '#23232b' },
  actionCard: { ...styles.actionCard, backgroundColor: '#23232b' },
  actionIcon: { ...styles.actionIcon, backgroundColor: '#3730a3' },
  actionTitle: { ...styles.actionTitle, color: '#f3f4f6' },
  actionDescription: { ...styles.actionDescription, color: '#a1a1aa' },
  actionButton: { ...styles.actionButton, backgroundColor: '#6366f1' },
  actionButtonDisabled: { ...styles.actionButtonDisabled, backgroundColor: '#444' },
  actionButtonText: { ...styles.actionButtonText, color: '#fff' },
  actionButtonTextDisabled: { ...styles.actionButtonTextDisabled, color: '#6b7280' },
  historyContainer: { ...styles.historyContainer, backgroundColor: '#23232b' },
  transactionItem: { ...styles.transactionItem, borderBottomColor: '#23232b' },
  transactionAction: { ...styles.transactionAction, color: '#f3f4f6' },
  transactionDate: { ...styles.transactionDate, color: '#a1a1aa' },
  transactionTime: { ...styles.transactionTime, color: '#a1a1aa' },
  transactionRelative: { ...styles.transactionRelative, color: '#a1a1aa' },
  transactionTimeSeparator: { ...styles.transactionTimeSeparator, color: '#6b7280' },
  transactionTimeContainer: { ...styles.transactionTimeContainer, marginTop: 2 },
  transactionAmount: { ...styles.transactionAmount },
  transactionEarned: { ...styles.transactionEarned, color: '#10b981' },
  transactionSpent: { ...styles.transactionSpent, color: '#ef4444' },
  emptyHistory: { ...styles.emptyHistory, color: '#a1a1aa' },
});

type XPScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;

// AdMob Rewarded Ad Unit ID (real)
const REWARDED_AD_UNIT_ID = 'ca-app-pub-3247932382543944/6392193467';

// Helper to format transaction time in user's local time zone
function formatLocalTime(transaction: any): string {
  // Always use the backend's ISO timestamp if available for safest conversion
  if (transaction.timestamp_iso) {
    try {
      const dt = new Date(transaction.timestamp_iso);
      if (!isNaN(dt.getTime())) {
        // Use user's local time zone
        const dateStr = dt.toLocaleDateString(undefined, {
          year: 'numeric', month: 'short', day: 'numeric',
        });
        const timeStr = dt.toLocaleTimeString(undefined, {
          hour: 'numeric', minute: '2-digit', hour12: true,
        });
        return `${dateStr} • ${timeStr}`;
      }
    } catch (e) {}
  }
  // If ISO not available, fallback to previous logic
  try {
    let dateStr = transaction.date;
    let timeStr = transaction.time;
    if (dateStr && timeStr) {
      const dt = new Date(`${dateStr}T${timeStr}`);
      if (!isNaN(dt.getTime())) {
        const localDate = dt.toLocaleDateString(undefined, {
          year: 'numeric', month: 'short', day: 'numeric',
        });
        const localTime = dt.toLocaleTimeString(undefined, {
          hour: 'numeric', minute: '2-digit', hour12: true,
        });
        return `${localDate} • ${localTime}`;
      }
    }
  } catch (e) {}
  // Fallback to transaction.time
  return transaction.time || '';
}


const PAYMENT_METHODS = [
  { key: 'upi', label: 'UPI', requiresInput: true, inputLabel: 'Enter UPI ID' },
  { key: 'card', label: 'Credit/Debit Card', requiresInput: false },
  { key: 'wallet', label: 'Wallet', requiresInput: false },
];

const XPScreen = () => {
  // XP packs are now fetched dynamically from backend
  const [xpPacks, setXpPacks] = useState<{id:number; xp_amount:number; price:number; display_order:number;}[]>([]);
  const [showBuyXPModal, setShowBuyXPModal] = useState(false);
  const [selectedPack, setSelectedPack] = useState<any>(null);
  const [selectedMethod, setSelectedMethod] = useState<any>(PAYMENT_METHODS[0]);
  const [methodInput, setMethodInput] = useState('');
  const [buyLoading, setBuyLoading] = useState(false);



  // Track how many ads can still be watched today
  const [remainingAdsToday, setRemainingAdsToday] = useState<number>(3);
  const [refreshing, setRefreshing] = useState(false);

  const navigation = useNavigation<XPScreenNavigationProp>();
  const [currentXP, setCurrentXP] = useState<number | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [loading, setLoading] = useState(true);
  const [earnActions, setEarnActions] = useState<any[]>([]);
  const [spendActions, setSpendActions] = useState<any[]>([]);
  const [transactionHistory, setTransactionHistory] = useState<any[]>([]);
  const [actionLoading, setActionLoading] = useState<{[key:string]: boolean}>({});

  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [referralEarnXP, setReferralEarnXP] = useState<number | null>(null);
  const [referralFriendXP, setReferralFriendXP] = useState<number | null>(null);
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  // Track whether we already showed cached snapshot to avoid flicker
  const hasShownCacheRef = useRef(false);

  // Interface for payment in progress tracking
  interface PaymentInProgress {
    inProgress: boolean;
    startTime: number;
    packId: number;
    xpAmount: number;
    payment_session_id: string;
    initialXP: number;
  }

  // Reference to track if a payment is in progress
  const paymentInProgressRef = useRef<PaymentInProgress | null>(null);
  const paymentPollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Rewarded AdMob refs (single preloaded instance per XPScreen mount)
  const rewardedAdRef = useRef<RewardedAd | null>(null);
  const rewardedAdLoadedRef = useRef<boolean>(false);
  const rewardedAdLoadTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const rewardedAdLoadedUnsubRef = useRef<(() => void) | null>(null);
  const rewardedAdEarnedUnsubRef = useRef<(() => void) | null>(null);
  const rewardedAdClosedUnsubRef = useRef<(() => void) | null>(null);
  const rewardedAdErrorUnsubRef = useRef<(() => void) | null>(null);
  const pendingRewardedActionRef = useRef<any | null>(null);

  // Function to handle payment retry
  const handlePaymentRetry = (packId: number) => {
    // Find the pack by ID
    const packToSelect = xpPacks.find(pack => pack.id === packId);
    // ...
    if (packToSelect) {
      setSelectedPack(packToSelect);
      setShowBuyXPModal(true);
    } else {
      // If pack not found, refresh packs first then show modal
      fetchXPData().then(() => {
        const refreshedPack = xpPacks.find(pack => pack.id === packId);
        if (refreshedPack) {
          setSelectedPack(refreshedPack);
          setShowBuyXPModal(true);
        } else {
          Alert.alert('XP Pack Unavailable', 'The selected XP pack is no longer available. Please choose another pack.');
          setShowBuyXPModal(true);
        }
      });
    }
  };

  // Load cached XP snapshot instantly, then fetch fresh and cache
useEffect(() => {
  let mounted = true;
  (async () => {
    try {
      const cached = await AsyncStorage.getItem('@cached_xp_screen');
      if (cached && mounted) {
        const snap = JSON.parse(cached);
        if (Array.isArray(snap.xpPacks)) setXpPacks(snap.xpPacks);
        if (typeof snap.currentXP === 'number') setCurrentXP(snap.currentXP);
        if (typeof snap.remainingAdsToday === 'number') setRemainingAdsToday(snap.remainingAdsToday);
        if (Array.isArray(snap.transactionHistory)) setTransactionHistory(snap.transactionHistory);
        setLoading(false);
        hasShownCacheRef.current = true;
      }
    } catch {}
    // Kick fresh fetch after showing cache
    fetchXPData({ silent: hasShownCacheRef.current });
    fetchReferralCode();
  })();
  return () => { mounted = false; };
}, []);
  
  // Fetch XP status and history on mount and on XP refresh event
  useEffect(() => {
    
    
    // Listen for XP refresh events
    const sub = DeviceEventEmitter.addListener('refreshXPData', () => {
      if (__DEV__) console.log('[XPScreen] refreshXPData event received, refreshing XP');
      fetchXPData({ silent: true });
    });
    
    // Listen for app foreground events to refresh XP data
    const appStateListener = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active') {
        if (__DEV__) console.log('[XPScreen] App came to foreground, refreshing XP data');
        fetchXPData({ silent: hasShownCacheRef.current });
        
        // If there was a payment in progress, check its status
        if (paymentInProgressRef.current && paymentInProgressRef.current.inProgress) {
          if (__DEV__) console.log('[XPScreen] Payment was in progress, checking status');
          
          // Check if this is a long pending payment
          checkLongPendingPayment();
          
          // Check payment status
          checkPendingPayment();
        }
      }
    });
    
    // Cleanup function
    return () => {
      sub.remove();
      appStateListener.remove();
      
      // Clear any pending timers
      if (paymentPollTimerRef.current) {
        clearTimeout(paymentPollTimerRef.current);
        paymentPollTimerRef.current = null;
      }
    };
  }, []);
  
  // Function to check pending payment status
  const checkPendingPayment = async () => {
    try {
      // Only check if we have a payment in progress with a session ID
      if (!paymentInProgressRef.current || !paymentInProgressRef.current.payment_session_id) {
        console.log('[XPScreen] No payment in progress or missing session ID, skipping check');
        return;
      }
      
      console.log('[XPScreen] Checking pending payment status with session ID:', paymentInProgressRef.current.payment_session_id);
      const statusRes = await paymentAPI.getPaymentStatus(paymentInProgressRef.current.payment_session_id);
      
      if (statusRes.data && statusRes.data.latest_paid_xp_purchase) {
        console.log('[XPScreen] Pending payment completed successfully');
        const xpAmount = statusRes.data.latest_paid_xp_purchase.xp_amount || paymentInProgressRef.current.xpAmount;
        paymentInProgressRef.current = null;
        
        // Clear any existing poll timer
        if (paymentPollTimerRef.current) {
          clearTimeout(paymentPollTimerRef.current);
          paymentPollTimerRef.current = null;
        }
        
        // Refresh XP data to show updated balance
        await fetchXPData();
        
        Alert.alert(
          'Payment Success',
          `${xpAmount} XP has been credited to your account!`,
          [{ text: 'Great!', onPress: () => {} }]
        );
        return;
      }
    } catch (err) {
      console.error('[XPScreen] Error checking payment status:', err);
    }
  };

  // Function to check if a payment has been pending for too long
  const checkLongPendingPayment = () => {
    if (!paymentInProgressRef.current) return;
    
    const currentTime = new Date().getTime();
    const startTime = paymentInProgressRef.current.startTime;
    const elapsedMinutes = (currentTime - startTime) / (1000 * 60);
    
    // If payment has been pending for more than 10 minutes
    if (elapsedMinutes > 10) {
      Alert.alert(
        'Payment Status',
        'We noticed you have a payment that has been pending for a while. Would you like to check its status or cancel it?',
        [
          { text: 'Check Status', onPress: () => checkPendingPayment() },
          { text: 'Cancel Payment', onPress: () => handlePaymentCancel() },
          { text: 'Ignore', style: 'cancel' }
        ]
      );
    }
  };

  // Function to cancel payment polling
  const cancelPaymentPolling = () => {
    if (paymentPollTimerRef.current) {
      if (__DEV__) console.log('[XPScreen] Cancelling payment polling');
      clearTimeout(paymentPollTimerRef.current);
      paymentPollTimerRef.current = null;
    }
    paymentInProgressRef.current = null;
  };

  // Function to handle payment cancellation
  const handlePaymentCancel = () => {
    if (__DEV__) console.log('[XP BUY][Payment] Payment cancelled by user');
    
    // Cancel any ongoing polling
    cancelPaymentPolling();
    
    // Reset payment in progress flag
    paymentInProgressRef.current = null;
    
    // Show confirmation to user
    Alert.alert(
      'Payment Cancelled', 
      'Your payment process has been cancelled. You can try again anytime.',
      [{ text: 'OK' }]
    );
  };
  
  // Function to handle component unmount or navigation away
  useEffect(() => {
    return () => {
      // Cleanup any payment polling when component unmounts
      cancelPaymentPolling();
    };
  }, []);

  // Listen for XP changes from anywhere in the app and refresh silently
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('xpChanged', (payload?: { xp?: number; delta?: number }) => {
      if (__DEV__) console.log('[XPScreen] xpChanged event received:', payload);
      // Optimistic local update if a value/delta is provided
      if (typeof payload?.xp === 'number') {
        setCurrentXP(payload.xp);
      } else if (typeof payload?.delta === 'number') {
        const delta = payload.delta; // safely narrowed to number by the typeof check above
        setCurrentXP(prev => Math.max(0, (prev ?? 0) + delta));
      }
      // Silent refresh to sync packs/history/remaining ads, update snapshot
      fetchXPData({ silent: true });
    });
    return () => sub.remove();
  }, []);

  // --- Rewarded AdMob lifecycle: single preloaded instance per XPScreen ---
  const logRewardedError = (context: string, error: any) => {
    const code = (error && (error.code || error.errorCode)) ?? 'UNKNOWN_CODE';
    const message = (error && (error.message || error.errorMessage)) ?? 'Unknown AdMob error';
    console.error('[AdMob][Rewarded][ERROR]', context, {
      code,
      message,
      raw: error,
    });
  };

  const clearRewardedAdListeners = () => {
    if (rewardedAdLoadedUnsubRef.current) {
      rewardedAdLoadedUnsubRef.current();
      rewardedAdLoadedUnsubRef.current = null;
    }
    if (rewardedAdEarnedUnsubRef.current) {
      rewardedAdEarnedUnsubRef.current();
      rewardedAdEarnedUnsubRef.current = null;
    }
    if (rewardedAdClosedUnsubRef.current) {
      rewardedAdClosedUnsubRef.current();
      rewardedAdClosedUnsubRef.current = null;
    }
    if (rewardedAdErrorUnsubRef.current) {
      rewardedAdErrorUnsubRef.current();
      rewardedAdErrorUnsubRef.current = null;
    }
  };

  const clearRewardedAdTimeout = () => {
    if (rewardedAdLoadTimeoutRef.current) {
      clearTimeout(rewardedAdLoadTimeoutRef.current);
      rewardedAdLoadTimeoutRef.current = null;
    }
  };

  const preloadRewardedAd = () => {
    try {
      console.error('[AdMob][Rewarded] Preloading rewarded ad...');
      rewardedAdLoadedRef.current = false;

      if (!rewardedAdRef.current) {
        rewardedAdRef.current = RewardedAd.createForAdRequest(REWARDED_AD_UNIT_ID, {
          requestNonPersonalizedAdsOnly: true,
        });
      }

      const rewarded = rewardedAdRef.current;
      if (!rewarded) {
        console.error('[AdMob][Rewarded][ERROR] RewardedAd instance is null during preload');
        return;
      }

      clearRewardedAdListeners();
      clearRewardedAdTimeout();

      rewardedAdLoadedUnsubRef.current = rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
        console.error('[AdMob][Rewarded] LOADED');
        rewardedAdLoadedRef.current = true;
        clearRewardedAdTimeout();

        // If a user tapped "Watch Ad" while it was loading, show now
        const pending = pendingRewardedActionRef.current;
        if (pending && rewarded) {
          try {
            console.error('[AdMob][Rewarded] Showing rewarded ad after preload for pending action');
            rewarded.show();
          } catch (showErr) {
            logRewardedError('Error calling rewarded.show() after preload', showErr);
            setActionLoading(prev => ({ ...prev, [pending.id]: false }));
            pendingRewardedActionRef.current = null;
            Alert.alert('Ad Unavailable', 'No ads available right now. Please try again later.');
          }
        }
      });

      rewardedAdEarnedUnsubRef.current = rewarded.addAdEventListener(
        RewardedAdEventType.EARNED_REWARD,
        async (reward?: any) => {
          if (__DEV__) console.error('[AdMob][DEBUG] Ad event: EARNED_REWARD', reward);
          const currentAction = pendingRewardedActionRef.current;
          try {
            const res = await api.post('/users/xp/rewarded_ad/');
            if (__DEV__) console.error('[AdMob][DEBUG] Rewarded ad API response');

            // Update XP
            setCurrentXP(res.data.new_xp);
            DeviceEventEmitter.emit('xpChanged', { xp: res.data.new_xp });

            // Refresh transaction history to show the latest activity
            await fetchXPData({ silent: true });

            const xpEarned = res.data.xp_earned || 10;
            const remainingAds = res.data.remaining_ads_today || 0;

            let message = `You earned ${xpEarned} XP by watching an ad!`;
            if (remainingAds > 0) {
              message += `\n\nYou can watch ${remainingAds} more ad${remainingAds > 1 ? 's' : ''} today.`;
            } else {
              message += `\n\nYou've reached your daily limit. Come back tomorrow!`;
            }

            Alert.alert('Success', message);
          } catch (err: any) {
            if (__DEV__) console.error('[AdMob][ERROR] Rewarded ad API error:', err?.response?.data);
            const errorMsg = err?.response?.data?.error;
            if (errorMsg === '3 times done. Come back tomorrow') {
              Alert.alert('Daily Limit Reached', '3 times done. Come back tomorrow');
            } else {
              Alert.alert('Error', errorMsg || 'Failed to earn XP.');
            }
          } finally {
            if (currentAction) {
              setActionLoading(prev => ({ ...prev, [currentAction.id]: false }));
            }
            pendingRewardedActionRef.current = null;
            // After a successful watch, preload the next ad
            preloadRewardedAd();
          }
        },
      );

      rewardedAdClosedUnsubRef.current = rewarded.addAdEventListener(AdEventType.CLOSED, () => {
        console.error('[AdMob][Rewarded] CLOSED');
        const currentAction = pendingRewardedActionRef.current;
        if (currentAction) {
          setActionLoading(prev => ({ ...prev, [currentAction.id]: false }));
        }
        pendingRewardedActionRef.current = null;
        clearRewardedAdTimeout();
        rewardedAdLoadedRef.current = false;
        // Preload the next ad after close
        preloadRewardedAd();
      });

      rewardedAdErrorUnsubRef.current = rewarded.addAdEventListener(AdEventType.ERROR, (error: any) => {
        logRewardedError('Ad event: ERROR', error);
        const currentAction = pendingRewardedActionRef.current;
        if (currentAction) {
          setActionLoading(prev => ({ ...prev, [currentAction.id]: false }));
        }
        pendingRewardedActionRef.current = null;
        clearRewardedAdTimeout();
        rewardedAdLoadedRef.current = false;
        Alert.alert('Ad Unavailable', 'No ads available right now. Please try again later.');
      });

      // Add timeout for ad loading (no user-facing error; just log and reset state)
      rewardedAdLoadTimeoutRef.current = setTimeout(() => {
        logRewardedError('Ad load timeout after 30 seconds', { code: 'LOAD_TIMEOUT', message: 'Rewarded ad load timed out' });
        clearRewardedAdListeners();
        rewardedAdLoadedRef.current = false;
        rewardedAdLoadTimeoutRef.current = null;
        const currentAction = pendingRewardedActionRef.current;
        if (currentAction) {
          setActionLoading(prev => ({ ...prev, [currentAction.id]: false }));
        }
        pendingRewardedActionRef.current = null;
      }, 30000);

      console.error('[AdMob][Rewarded] Calling rewarded.load()');
      rewarded.load();
    } catch (err) {
      logRewardedError('Exception in preloadRewardedAd', err);
    }
  };

  useEffect(() => {
    // Preload rewarded ad on mount
    preloadRewardedAd();

    // Cleanup on unmount
    return () => {
      clearRewardedAdTimeout();
      clearRewardedAdListeners();
      rewardedAdRef.current = null;
      pendingRewardedActionRef.current = null;
    };
  }, []);

  const showRewardedAdAndEarnXP = async (action: any) => {
    if (__DEV__) console.error('[AdMob][DEBUG] showRewardedAdAndEarnXP called');

    // Track which action is currently waiting for the rewarded flow
    pendingRewardedActionRef.current = action;
    setActionLoading((prev: any) => ({ ...prev, [action.id]: true }));

    const rewarded = rewardedAdRef.current;

    try {
      if (rewarded && rewardedAdLoadedRef.current) {
        console.error('[AdMob][Rewarded] Showing preloaded rewarded ad immediately');
        rewarded.show();
        return;
      }

      // If not yet loaded, ensure preload is running and keep the loading state
      console.error('[AdMob][Rewarded] Rewarded ad not yet loaded, (re)starting preload and waiting');
      preloadRewardedAd();
      // When the ad finishes loading, LOADED handler will call rewarded.show()
    } catch (err) {
      logRewardedError('Exception while showing rewarded ad', err);
      setActionLoading((prev: any) => ({ ...prev, [action.id]: false }));
      pendingRewardedActionRef.current = null;
      Alert.alert('Ad Unavailable', 'No ads available right now. Please try again later.');
    }
  };

  // Function to fetch referral code (cache-first + silent network refresh)
  const fetchReferralCode = async () => {
    // 1) Try cached value immediately
    try {
      const cached = await Cache.get<string | null>('@cached_referral_code');
      if (typeof cached === 'string' && cached.length > 0) {
        setReferralCode(cached);
      }
    } catch {}

    // 2) Fetch fresh value and persist
    try {
      const { data } = await api.get('/users/dashboard/');
      const latest = data.referral_code ?? null;
      setReferralCode(latest);
      await Cache.set('@cached_referral_code', latest, 24 * 60 * 60 * 1000); // 24h TTL
    } catch (err: any) {
      // keep cached value on error
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchXPData(), fetchReferralCode()]);
    setRefreshing(false);
  };

  const fetchXPData = async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      if (__DEV__) console.log('[XPScreen][fetchXPData] Fetching XP data...');
      
      // Fetch XP packs first to ensure they're available
      let sortedPacks: any[] = [];        // <-- MOVE it here (outside the inner try)

      try {
        const packsRes = await api.get('/xp/packs/');
        
        if (__DEV__) console.log('[XPScreen][fetchXPData] XP PACKS RESPONSE');
        
        if (__DEV__) console.log('[XPScreen][fetchXPData] XP PACKS typeof:', typeof packsRes.data?.xp_packs, 'instanceof Array:', packsRes.data?.xp_packs instanceof Array);
        if (Array.isArray(packsRes.data?.xp_packs)) {
          // Sort packs by display_order and then by xp_amount
          sortedPacks = [...packsRes.data.xp_packs].sort((a, b) => {
            if (a.display_order !== b.display_order) {
              return a.display_order - b.display_order;
            }
            return a.xp_amount - b.xp_amount;
          });
          
          setXpPacks(sortedPacks);
        } else {
          if (__DEV__) console.error('[XPScreen][fetchXPData] Invalid XP packs data');
          setXpPacks([]);
        }
      } catch (packsError) {
        if (__DEV__) console.error('[XPScreen][fetchXPData] Error fetching XP packs:', packsError);
        setXpPacks([]);
      }
      
      // XP balance
      const xpRes = await api.get('/users/xp/status/');
      if (__DEV__) console.log('[XPScreen][fetchXPData] XP STATUS RESPONSE');
      
      // Track remaining ads today (default 3 if not present)
      setRemainingAdsToday(typeof xpRes.data.remaining_ads_today === 'number' ? xpRes.data.remaining_ads_today : 3);
      
      if (xpRes.data && typeof xpRes.data.xp === 'number') {
        setCurrentXP(xpRes.data.xp);
        if (__DEV__) console.log('[XPScreen][fetchXPData] XP set');
      } else {
        if (__DEV__) console.error('[XPScreen][fetchXPData] Invalid XP data received');
        setCurrentXP(0); // Set to 0 instead of null
      }
      
      setReferralEarnXP(xpRes.data.referral_earn_xp ?? 5); // fallback to 5 if not present
      setReferralFriendXP(xpRes.data.referral_friend_xp ?? 3); // fallback to 3 if not present
      
      // XP history
      // XP history
      const histRes = await api.get('/users/xp/history/');
      if (__DEV__) console.log('[XPScreen][fetchXPData] XP HISTORY RESPONSE');

      let mappedHistory: any[] = [];
      if (histRes.data && histRes.data.history) {
        mappedHistory = (histRes.data.history || []).map((entry: any, idx: number) => ({
          id: idx + 1,
          action: entry.reason,
          amount: entry.amount * (entry.change_type === 'spend' ? -1 : 1),
          date: entry.formatted_date || entry.timestamp.split(' ')[0],
          time: entry.formatted_time || entry.timestamp.split(' ')[1],
          relative_time: entry.relative_time || 'recently',
          type: entry.change_type === 'spend' ? 'spent' : 'earned',
        }));
        setTransactionHistory(mappedHistory);
        if (__DEV__) console.log('✅ XP history set');
      } else {
        if (__DEV__) console.log('❌ Invalid XP history data received');
        setTransactionHistory([]);
      }
      
      // Define earn actions (could be dynamic in future)
      setEarnActions([
        {
          id: 1,
          title: 'Daily Login',
          description: 'Login every day to earn XP',
          xpAmount: 1,
          icon: '🎯',
          available: true,
          backendAction: 'login',
        },
        {
          id: 2,
          title: 'Watch Ad',
          description: 'Watch a short video ad',
          xpAmount: 1,
          icon: '📺',
          available: true,
          backendAction: 'watch_ad',
        },
        {
          id: 3,
          title: 'Refer a Friend',
          description: 'Invite friends to join Flingle',
          xpAmount: 0, // No XP for sharing, XP is earned when code is used
          icon: '👥',
          available: true,
          backendAction: 'refer',
        },
        {
          id: 4,
          title: 'Buy XP',
          description: 'Purchase XP packs instantly with UPI, card, or wallet',
          xpAmount: 0,
          icon: '💎',
          available: true,
          backendAction: 'buy_xp_upi',
        },
      ]);
      setSpendActions([
        {
          id: 2,
          title: 'Boost Profile',
          description: 'Make your profile more visible for 1 hour',
          xpCost: 20,
          icon: '🚀',
          available: true,
          backendAction: 'boost_profile', // Correct action for boosting profile
        },
        {
          id: 3,
          title: 'Refill Swipes',
          description: 'Get 12 additional swipes',
          xpCost: 10,
          icon: '💫',
          available: true,
          backendAction: 'swipe_boost', // Only this uses swipe_boost
        },
      ]);
      // Persist a compact snapshot for instant next open
      try {
        const snapshot = {
          currentXP: (typeof xpRes?.data?.xp === 'number') ? xpRes.data.xp : 0,
          remainingAdsToday: (typeof xpRes?.data?.remaining_ads_today === 'number') ? xpRes.data.remaining_ads_today : 3,
          transactionHistory: mappedHistory,
          xpPacks: sortedPacks || [],
        };
        await AsyncStorage.setItem('@cached_xp_screen', JSON.stringify(snapshot));
      } catch {}
      if (__DEV__) console.log('✅ XP data fetch completed successfully');
    } catch (err: any) {
      if (__DEV__) {
        console.log('XP FETCH ERROR:', err);
        console.log('Error details:', {
          message: err.message,
          response: err.response?.data,
          status: err.response?.status,
          url: err.config?.url
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEarnAction = async (action: any) => {
    if (!action.available) {
      Alert.alert('Not Available', 'This action is not currently available.');
      return;
    }
    
    // Special case for buy XP: open payment modal
    if (action.backendAction === 'buy_xp_upi') {
      setShowBuyXPModal(true);
      return;
    }
    
    // Special case for referral: open share dialog
    if (action.backendAction === 'refer') {
      if (!referralCode) {
        Alert.alert('Referral code not available', 'Please try again later.');
        return;
      }
      Share.share({
        message: `Join me on Flingle! Download the app here: https://play.google.com/store/apps/details?id=com.campusconnect.flingle\n\nUse my referral code during signup: ${referralCode}`
      });
      return;
    }
    
    // Special case: Watch Ad action uses AdMob
    if (action.backendAction === 'watch_ad') {
      if (remainingAdsToday <= 0) {
        Alert.alert('Daily Limit Reached', '3 times done. Come back tomorrow');
        return;
      }
      showRewardedAdAndEarnXP(action);
      return;
    }
    setActionLoading((prev) => ({ ...prev, [action.id]: true }));
    try {
      let payload: any = { action: action.backendAction };
      await earnXPRequest(payload, action);
    } catch (err: any) {
      Alert.alert('Error', 'Failed to perform action.');
    } finally {
      setActionLoading((prev) => ({ ...prev, [action.id]: false }));
    }
  };

  const earnXPRequest = async (payload: any, action: any) => {
    try {
      const res = await api.post('/users/xp/earn/', payload);
      setCurrentXP(res.data.new_xp);
      DeviceEventEmitter.emit('xpChanged', { xp: res.data.new_xp });
      fetchXPData({silent: true});
      Alert.alert('XP Earned!', res.data.message || `You earned XP from ${action.title}`);
    } catch (err: any) {
      // Handle specific error cases
      if (err?.response?.status === 400) {
        const errorMsg = err?.response?.data?.error;
        if (errorMsg?.includes('Already earned XP for login today')) {
          Alert.alert('Already Completed', 'You have already earned XP for logging in today. Come back tomorrow!');
        } else if (errorMsg?.includes('Already watched maximum ads') || errorMsg === '3 times done. Come back tomorrow') {
          Alert.alert('Daily Limit Reached', '3 times done. Come back tomorrow');
        } else if (errorMsg?.includes('already been used')) {
          Alert.alert('Already Used', 'This referral code has already been used.');
        } else {
          Alert.alert('Action Not Available', errorMsg || 'This action is not available right now.');
        }
      } else {
        Alert.alert('Error', err?.response?.data?.error || 'Failed to earn XP.');
      }
    }
  };

  const handleSpendAction = async (action: any) => {
    if (!action.available) {
      Alert.alert('Not Available', 'This action is not currently available.');
      return;
    }
    if (currentXP !== null && currentXP < action.xpCost) {
      Alert.alert('Insufficient XP', 'You dont have enough XP for this action.');
      return;
    }
    setActionLoading((prev) => ({ ...prev, [action.id]: true }));
    try {
      let payload: any = { action: action.backendAction };
      // For hint_reveal, etc., you may need to prompt for a target user id
      if (['hint_reveal', 'half_reveal', 'full_reveal'].includes(action.backendAction)) {
        Alert.prompt('Target User ID', 'Enter the user ID to reveal hint for:', async (targetUserId) => {
          if (!targetUserId) return;
          payload.target_user_id = targetUserId;
          await spendXPRequest(payload, action);
        });
        setActionLoading((prev) => ({ ...prev, [action.id]: false }));
        return;
      }
      await spendXPRequest(payload, action);
    } catch (err: any) {
      Alert.alert('Error', 'Failed to perform action.');
    } finally {
      setActionLoading((prev) => ({ ...prev, [action.id]: false }));
    }
  };

  const spendXPRequest = async (payload: any, action: any) => {
    try {
      const res = await api.post('/users/xp/spend/', payload);
  
      // Emit xpChanged so other screens update instantly
      const newXp = res?.data?.new_xp;
      if (typeof newXp === 'number') {
        DeviceEventEmitter.emit('xpChanged', { xp: newXp });
      } else if (action?.xpCost) {
        DeviceEventEmitter.emit('xpChanged', { delta: -Math.abs(action.xpCost) });
      }
  
      fetchXPData({silent: true});
      Alert.alert('XP Spent!', res.data.message || `You spent XP on ${action.title}`);
    } catch (err: any) {
      // Handle specific error cases
      if (err?.response?.status === 400) {
        const errorMsg = err?.response?.data?.error;
        if (errorMsg?.includes('Insufficient XP')) {
          Alert.alert('Insufficient XP', 'You don\'t have enough XP for this action.');
        } else if (errorMsg?.includes('already used')) {
          Alert.alert('Already Used', 'This action has already been used.');
        } else {
          Alert.alert('Action Not Available', errorMsg || 'This action is not available right now.');
        }
      } else {
        Alert.alert('Error', err?.response?.data?.error || 'Failed to spend XP.');
      }
    }
  };

  const renderActionCard = (action: any, isSpend: boolean = false) => {
    // For spend actions that require a user (reveal hint/half/full), show a guide instead of a button
    const isRevealAction = isSpend && ['hint_reveal', 'half_reveal', 'full_reveal'].includes(action.backendAction);
    if (action.backendAction === 'refer') {
      return (
        <View key={action.id} style={themedStyles.actionCard}>
          <View style={themedStyles.actionIcon}>
            <Text style={themedStyles.iconText}>{action.icon}</Text>
          </View>
          <View style={themedStyles.actionContent}>
            <Text style={themedStyles.actionTitle}>{action.title}</Text>
            <Text style={{ color: '#6b7280', fontSize: 13, marginTop: 4, marginBottom: 2 }}>
              {referralEarnXP ?? 5} XP will be credited to your account and {referralFriendXP ?? 3} XP will be credited in your friend's account.
            </Text>
          </View>
          <View style={themedStyles.actionRight}>
            <TouchableOpacity
              style={themedStyles.actionButton}
              onPress={() => handleEarnAction(action)}
            >
              {actionLoading[action.id] ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={themedStyles.actionButtonText}>Earn</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      );
    }
    return (
      <View key={action.id} style={themedStyles.actionCard}>
        <View style={themedStyles.actionIcon}>
          <Text style={themedStyles.iconText}>{action.icon}</Text>
        </View>
        <View style={themedStyles.actionContent}>
          <Text style={themedStyles.actionTitle}>{action.title}</Text>
          <Text style={themedStyles.actionDescription}>{action.description}</Text>
          {/* Show note for reveal actions */}
          {isRevealAction && (
            <Text style={{ color: '#6b7280', fontSize: 13, marginTop: 4 }}>
              To use this, go to the Liked By tab and reveal users directly from their card.
            </Text>
          )}
        </View>
        <View style={themedStyles.actionRight}>
          {/* Only show XP badge and button if not a reveal action */}
          {!isRevealAction && (
            <>
              {(isSpend || action.xpAmount > 0) && (
                <Text style={[themedStyles.xpAmount, isSpend ? themedStyles.xpCost : themedStyles.xpEarn]}>
                  {isSpend ? `-${action.xpCost}` : `+${action.xpAmount}`} XP
                </Text>
              )}
              <TouchableOpacity
                style={[
                  themedStyles.actionButton,
                  !action.available && themedStyles.actionButtonDisabled,
                  isSpend && currentXP !== null && currentXP < action.xpCost && themedStyles.actionButtonDisabled,
                ]}
                onPress={() => isSpend ? handleSpendAction(action) : handleEarnAction(action)}
                disabled={actionLoading[action.id] || !action.available || (isSpend && currentXP !== null && currentXP < action.xpCost)}
              >
                {actionLoading[action.id] ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={[
                    themedStyles.actionButtonText,
                    (!action.available || (isSpend && currentXP !== null && currentXP < action.xpCost)) && themedStyles.actionButtonTextDisabled,
                  ]}>
                    {isSpend ? 'Spend' : 'Earn'}
                  </Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  };

  const renderTransactionItem = (transaction: any) => (
    <View key={transaction.id} style={themedStyles.transactionItem}>
      <View style={themedStyles.transactionLeft}>
        <Text style={themedStyles.transactionAction}>{transaction.action}</Text>
        <View style={themedStyles.transactionTimeContainer}>
          <Text style={themedStyles.transactionRelative}>{transaction.relative_time}</Text>
        </View>
      </View>
      <Text style={[
        themedStyles.transactionAmount,
        transaction.type === 'earned' ? themedStyles.transactionEarned : themedStyles.transactionSpent,
      ]}>
        {transaction.amount > 0 ? '+' : ''}{transaction.amount} XP
      </Text>
    </View>
  );


  return (
    <SafeAreaView style={themedStyles.container}>
      <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />


      {/* Buy XP Modal */}
      {showBuyXPModal && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000a', justifyContent: 'center', alignItems: 'center', zIndex: 10 }}>
          <View style={{ backgroundColor: '#fff', padding: 24, borderRadius: 18, width: '85%' }}>
            <Text style={{ fontSize: 18, fontWeight: '700', marginBottom: 10 }}>Buy XP Pack</Text>
            {xpPacks.length === 0 ? (
              <Text style={{ color: '#6b7280', textAlign: 'center', marginBottom: 12 }}>No XP packs available right now.</Text>
            ) : (
              <>
                <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 8 }}>Select an XP Pack:</Text>
                {xpPacks.length === 0 ? (
                  <Text style={{ color: 'red', fontWeight: 'bold', marginVertical: 16 }}>No XP packs available. Please try again later.</Text>
                ) : (
                  xpPacks.sort((a, b) => a.display_order - b.display_order).map((pack) => (
                    <TouchableOpacity
                      key={pack.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: 13,
                        borderRadius: 10,
                        marginBottom: 8,
                        borderWidth: selectedPack && selectedPack.id === pack.id ? 2 : 1,
                        borderColor: selectedPack && selectedPack.id === pack.id ? '#6366f1' : '#e5e7eb',
                        backgroundColor: selectedPack && selectedPack.id === pack.id ? '#eef2ff' : '#f3f4f6',
                      }}
                      onPress={() => setSelectedPack(pack)}
                    >
                      <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#18181b' }}>{pack.xp_amount} XP</Text>
                      <Text style={{ fontSize: 16, fontWeight: '600', color: '#6366f1' }}>₹{pack.price}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </>
            )}
            {/* Only show payment methods if a pack is selected */}
            {selectedPack && (
              <>
                <Text style={{ fontSize: 18, fontWeight: '700', marginTop: 10, marginBottom: 10 }}>Select Payment Method</Text>
                {PAYMENT_METHODS.map((method) => (
                  <TouchableOpacity
                    key={method.key}
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 8, backgroundColor: selectedMethod.key === method.key ? '#6366f1' : '#f3f4f6', marginBottom: 8 }}
                    onPress={() => { setSelectedMethod(method); setMethodInput(''); }}
                  >
                    <Text style={{ color: selectedMethod.key === method.key ? '#fff' : '#18181b', fontWeight: '600', fontSize: 16 }}>{method.label}</Text>
                  </TouchableOpacity>
                ))}
              </>
            )}
            {selectedMethod.requiresInput && (
              <View style={{ marginTop: 12 }}>
                <Text style={{ fontSize: 15, marginBottom: 4 }}>{selectedMethod.inputLabel}</Text>
                <TextInput
                  value={methodInput}
                  onChangeText={setMethodInput}
                  placeholder="e.g. testsuccess@gocash"
                  style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 8, fontSize: 16 }}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 }}>
              <TouchableOpacity onPress={() => { setShowBuyXPModal(false); setSelectedMethod(PAYMENT_METHODS[0]); setMethodInput(''); }} style={{ padding: 10, borderRadius: 8, backgroundColor: '#f3f4f6', flex: 1, marginRight: 8 }}>
                <Text style={{ color: '#18181b', fontWeight: '600', textAlign: 'center' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ padding: 10, borderRadius: 8, backgroundColor: (!selectedPack || !selectedPack.id || !selectedMethod || !selectedMethod.key || (selectedMethod.requiresInput && !methodInput) || buyLoading || xpPacks.length === 0) ? '#b3b3b3' : '#6366f1', flex: 1, marginLeft: 8, alignItems: 'center' }}
                disabled={
                  buyLoading ||
                  xpPacks.length === 0 ||
                  !selectedPack ||
                  !selectedPack.id ||
                  !selectedMethod ||
                  !selectedMethod.key ||
                  (selectedMethod.requiresInput && !methodInput)
                }
                onPress={async () => {
                  // Defensive logging
                  console.log('[XP BUY][DEBUG] selectedPack:', selectedPack);
                  console.log('[XP BUY][DEBUG] selectedMethod:', selectedMethod);
                  if (!selectedPack || !selectedPack.id) {
                    Alert.alert('Error', 'Please select a valid XP pack.');
                    setBuyLoading(false);
                    return;
                  }
                  if (!selectedMethod || !selectedMethod.key) {
                    Alert.alert('Error', 'Please select a valid payment method.');
                    setBuyLoading(false);
                    return;
                  }
                  if (selectedMethod.requiresInput && !methodInput) {
                    Alert.alert('Error', 'Please enter a valid UPI ID.');
                    setBuyLoading(false);
                    return;
                  }
                  setBuyLoading(true);
                  try {
                    if (!selectedPack || !selectedPack.id) {
                      Alert.alert('Error', 'Please select a valid XP pack.');
                      setBuyLoading(false);
                      return;
                    }
                    if (!selectedMethod || !selectedMethod.key) {
                      Alert.alert('Error', 'Please select a valid payment method.');
                      setBuyLoading(false);
                      return;
                    }
                    const payload = {
                      xp_pack_id: selectedPack.id,
                      payment_method: selectedMethod.key,
                      ...(selectedMethod.requiresInput && { upi_id: methodInput })
                    };

                    // Use the dedicated payment API function
                    console.log('[XP BUY][Payment] Initiating payment with payload:', payload);
                    const res = await paymentAPI.initiateDodoPayment(payload);
                    console.log('[XP BUY][Payment] Payment initiation response:', res.data);

                    // Store payment details for reference
                    const paymentDetails = {
                      xp_pack_id: selectedPack.id,
                      xp_amount: selectedPack.xp_amount,
                      price: selectedPack.price,
                      payment_method: selectedMethod.key,
                      timestamp: new Date().toISOString(),
                      payment_session_id: res.data.payment_session_id || null
                    };
                    
                    // Reset UI state
                    setShowBuyXPModal(false);
                    setSelectedMethod(PAYMENT_METHODS[0]);
                    setMethodInput('');
                    setSelectedPack(null); // Always clear selectedPack after payment attempt
                    
                    if (res.data && res.data.payment_link) {
                      // Open payment link in browser
                      console.log('[XP BUY][Payment] Opening payment link:', res.data.payment_link);
                      
                      // Store the payment details for potential retry
                      const currentPaymentDetails = { ...paymentDetails };
                      
                      // Open the payment link and handle the case when user returns without completing payment
                      Linking.openURL(res.data.payment_link).catch(err => {
                        console.error('[XP BUY][Payment] Error opening payment link:', err);
                        paymentInProgressRef.current = null;
                        Alert.alert(
                          'Payment Error',
                          'Could not open payment page. Please try again.',
                          [
                            { text: 'Try Again', onPress: () => handlePaymentRetry(currentPaymentDetails.xp_pack_id) },
                            { text: 'Cancel', style: 'cancel' }
                          ]
                        );
                      });
                      
                      // Set payment in progress flag with timestamp and session id
                      paymentInProgressRef.current = {
                        inProgress: true,
                        startTime: new Date().getTime(),
                        packId: selectedPack.id,
                        xpAmount: selectedPack.xp_amount,
                        payment_session_id: paymentDetails.payment_session_id,
                        initialXP: currentXP || 0
                      };

                      // Start polling for payment status with extended timeout
                      let pollCount = 0;
                      const maxPolls = 36; // 3 minutes (36 * 5 seconds) - extended from 2 minutes
                      const pollInterval = 5000; // 5 seconds

                      // Clear any existing timer
                      if (paymentPollTimerRef.current) {
                        clearTimeout(paymentPollTimerRef.current);
                        paymentPollTimerRef.current = null;
                      }

                      const pollPaymentStatus = async () => {
                        try {
                          console.log(`[XP BUY][Payment] Polling payment status (${pollCount+1}/${maxPolls}) [session_id=${paymentDetails.payment_session_id}]`);
                          
                          // First check if XP balance has increased (faster detection)
                          await fetchXPData();
                          const currentXPValue = currentXP || 0;
                          const initialXP = paymentInProgressRef.current?.initialXP || currentXPValue;
                          
                          // If XP increased significantly, likely payment succeeded
                          if (currentXPValue > initialXP && (currentXPValue - initialXP) >= paymentDetails.xp_amount * 0.8) {
                            console.log('[XP BUY][Payment] XP increase detected, payment likely successful!');
                            
                            // Clear timers and reset flags
                            if (paymentPollTimerRef.current) {
                              clearTimeout(paymentPollTimerRef.current);
                              paymentPollTimerRef.current = null;
                            }
                            paymentInProgressRef.current = null;
                            
                            Alert.alert(
                              'Payment Success', 
                              `${currentXPValue - initialXP} XP has been credited to your account!`,
                              [{ text: 'Great!', onPress: () => {} }]
                            );
                            return;
                          }
                          
                          // Use the dedicated payment API function to check status
                          const statusRes = await paymentAPI.getPaymentStatus(paymentDetails.payment_session_id);
                          console.log('[XP BUY][Payment] Status response:', statusRes.data);

                          if (statusRes.data && statusRes.data.latest_paid_xp_purchase) {
                            // Clear any existing poll timer
                            if (paymentPollTimerRef.current) {
                              clearTimeout(paymentPollTimerRef.current);
                              paymentPollTimerRef.current = null;
                            }

                            // Reset payment in progress flag
                            paymentInProgressRef.current = null;

                            console.log('[XP BUY][Payment] Payment confirmed via API!');
                            
                            // Get the XP amount from the response if available, otherwise use the stored value
                            const xpAmount = statusRes.data.latest_paid_xp_purchase.xp_amount || paymentDetails.xp_amount;
                            
                            // Refresh XP data first
                            await fetchXPData();
                            
                            Alert.alert(
                              'Payment Success', 
                              `${xpAmount} XP has been credited to your account!`,
                              [{ text: 'Great!', onPress: () => {} }]
                            );
                            return;
                          }
                        } catch (e) {
                          console.error('[XP BUY][Payment] Error polling payment status:', e);
                        }

                        pollCount++;
                        if (pollCount < maxPolls) {
                          paymentPollTimerRef.current = setTimeout(pollPaymentStatus, pollInterval);
                        } else {
                          // Final check before showing timeout message
                          try {
                            console.log('[XP BUY][Payment] Final XP check before timeout...');
                            await fetchXPData();
                            const finalXPValue = currentXP || 0;
                            const initialXP = paymentInProgressRef.current?.initialXP || 0;
                            
                            if (finalXPValue > initialXP) {
                              // XP increased, payment was successful
                              paymentInProgressRef.current = null;
                              if (paymentPollTimerRef.current) {
                                clearTimeout(paymentPollTimerRef.current);
                                paymentPollTimerRef.current = null;
                              }
                              
                              Alert.alert(
                                'Payment Success', 
                                `${finalXPValue - initialXP} XP has been credited to your account!`,
                                [{ text: 'Great!', onPress: () => {} }]
                              );
                              return;
                            }
                          } catch (e) {
                            console.error('[XP BUY][Payment] Final check error:', e);
                          }

                          // Reset payment in progress flag after max polls
                          paymentInProgressRef.current = null;

                          // Clear any existing poll timer
                          if (paymentPollTimerRef.current) {
                            clearTimeout(paymentPollTimerRef.current);
                            paymentPollTimerRef.current = null;
                          }

                          console.log('[XP BUY][Payment] Polling timed out after', maxPolls * pollInterval / 1000, 'seconds');
                          Alert.alert(
                            'Payment Verification Delayed', 
                            'Your payment may still be processing. Please check your XP balance in a few minutes. If the XP was not credited after 10 minutes, contact support.',
                            [
                              { text: 'Check XP Now', onPress: async () => {
                                console.log('[XP BUY][Payment] Manual XP check initiated by user');
                                await fetchXPData();
                                const latestXPValue = currentXP || 0;
                                const initialXP = paymentInProgressRef.current?.initialXP || 0;
                                if (latestXPValue > initialXP) {
                                  Alert.alert('Payment Found!', `${latestXPValue - initialXP} XP has been credited!`);
                                } else {
                                  Alert.alert('Still Processing', 'Payment may still be processing. Please wait a few more minutes.');
                                }
                              }},
                              { text: 'OK', style: 'cancel' }
                            ]
                          );
                        }
                      };                      
                      // Start the first poll after a short delay to allow the payment to be processed
                      paymentPollTimerRef.current = setTimeout(pollPaymentStatus, 3000);
                      
                      // Set a listener for app coming back to foreground to immediately check payment status
                      const appStateChangeHandler = AppState.addEventListener('change', (nextAppState) => {
                        if (nextAppState === 'active' && paymentInProgressRef.current && paymentInProgressRef.current.inProgress) {
                          console.log('[XP BUY][Payment] App returned to foreground, checking payment status immediately');
                          // Clear existing polling and check immediately
                          if (paymentPollTimerRef.current) {
                            clearTimeout(paymentPollTimerRef.current);
                            paymentPollTimerRef.current = null;
                          }
                          
                          // Check if this is a long pending payment
                          checkLongPendingPayment();
                          
                          // Ask user if they completed the payment or want to cancel
                          Alert.alert(
                            'Payment Status', 
                            'Did you complete the payment?',
                            [
                              { 
                                text: 'Yes, Check Status', 
                                onPress: () => {
                                  console.log('[XP BUY][Payment] User confirmed payment completion, checking status');
                                  pollPaymentStatus();
                                }
                              },
                              { 
                                text: 'No, Cancel', 
                                style: 'cancel',
                                onPress: () => {
                                  console.log('[XP BUY][Payment] User cancelled payment process');
                                  handlePaymentCancel();
                                }
                              }
                            ]
                          );
                          
                          // Remove this listener after it's triggered once
                          appStateChangeHandler.remove();
                        }
                      });
                    } else {
                       // Reset payment in progress flag
                       paymentInProgressRef.current = null;
                       
                       // Store the payment details for potential retry
                       const currentPaymentDetails = { ...paymentDetails };
                       
                       Alert.alert(
                         'Payment Error', 
                         'Failed to get payment link. Please try again.',
                         [
                           { text: 'Try Again', onPress: () => handlePaymentRetry(currentPaymentDetails.xp_pack_id) },
                           { text: 'Cancel', style: 'cancel' }
                         ]
                       );
                    }
                  } catch (err: any) {
                    // Enhanced error logging with detailed information
                    console.error('[XP BUY][Payment] Payment initiation error:', {
                      status: err?.response?.status,
                      data: err?.response?.data,
                      message: err?.message,
                      url: err?.config?.url,
                      fullUrl: err?.config?.baseURL ? 
                        `${err.config.baseURL}/${err.config.url}`.replace(/\/{2,}/g, '/') : 
                        err?.config?.url,
                      headers: err?.config?.headers,
                      hasToken: err?.config?.headers?.Authorization ? 'Yes' : 'No'
                    });
                    
                    // Provide more specific error messages based on HTTP status
                    let errorTitle = 'Payment Failed';
                    let errorMessage = 'Payment initiation failed.';
                    let retryAction = true; // Whether to show retry button
                    
                    if (err?.response) {
                      const status = err.response.status;
                      if (status === 401 || status === 403) {
                        errorTitle = 'Authentication Error';
                        errorMessage = 'Your session has expired. Please log out and log in again.';
                        retryAction = false;
                      } else if (status === 404) {
                        errorTitle = 'Service Unavailable';
                        errorMessage = 'Payment service is currently unavailable. Please try again later.';
                      } else if (status >= 500) {
                        errorTitle = 'Server Error';
                        errorMessage = 'Our payment server is experiencing issues. Please try again later.';
                      } else if (err.response.data?.error) {
                        // Use backend error message if available
                        errorTitle = 'Payment Error';
                        errorMessage = err.response.data.error;
                        
                        // Handle specific error messages
                        if (errorMessage.toLowerCase().includes('invalid upi')) {
                          errorMessage = 'The UPI ID you entered appears to be invalid. Please check and try again.';
                        } else if (errorMessage.toLowerCase().includes('xp pack')) {
                          errorMessage = 'The selected XP pack is no longer available. Please refresh and try again.';
                        }
                      } else {
                        errorTitle = 'Payment Error';
                        errorMessage = `${errorMessage} (Status: ${status})`;
                      }
                    } else if (!err?.response && err?.message) {
                      // Network error
                      if (err.message.includes('Network Error') || err.message.includes('timeout')) {
                        errorTitle = 'Connection Error';
                        errorMessage = 'Unable to connect to payment service. Please check your internet connection and try again.';
                        
                        // Add automatic retry option for network errors
                        if (selectedPack && selectedPack.id) {
                          const packId = selectedPack.id;
                          const retryDelay = 3000; // 3 seconds
                          
                          Alert.alert(
                            errorTitle,
                            `${errorMessage}\n\nWould you like to retry automatically in 3 seconds?`,
                            [
                              { 
                                text: 'Auto Retry', 
                                onPress: () => {
                                  // Show toast or some indication
                                  console.log('[XP BUY][Payment] Auto-retrying payment in 3 seconds...');
                                  setTimeout(() => handlePaymentRetry(packId), retryDelay);
                                }
                              },
                              { text: 'Try Again Now', onPress: () => handlePaymentRetry(packId) },
                              { text: 'Cancel', style: 'cancel' }
                            ]
                          );
                          return; // Skip the default alert
                        }
                      } else {
                        errorTitle = 'Connection Error';
                        errorMessage = `Network error: ${err.message}`;
                      }
                    } else {
                      errorTitle = 'Unknown Error';
                      errorMessage = 'An unexpected error occurred. Please try again.';
                    }
                    
                    // Reset payment in progress flag
                    paymentInProgressRef.current = null;
                    
                    // Show alert with appropriate actions
                    if (retryAction && selectedPack && selectedPack.id) {
                      const packId = selectedPack.id;
                      Alert.alert(
                        errorTitle,
                        errorMessage,
                        [
                          { text: 'Try Again', onPress: () => handlePaymentRetry(packId) },
                          { text: 'Cancel', style: 'cancel' }
                        ]
                      );
                    } else {
                      Alert.alert(errorTitle, errorMessage);
                    }
                  } finally {
                    setBuyLoading(false);
                  }
                }}
              >
                {buyLoading ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Proceed to Pay</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
      <View style={[themedStyles.header, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}> 
        <Text style={themedStyles.headerTitle}>XP & Rewards</Text>
        <TouchableOpacity onPress={handleRefresh} disabled={refreshing} style={{ padding: 4 }}>
          {refreshing ? (
            <ActivityIndicator size="small" color={theme === 'dark' ? '#fff' : '#6366f1'} />
          ) : (
            <Text style={{ color: theme === 'dark' ? '#6366f1' : '#4f46e5', fontSize: 38, fontWeight: 'bold' }}>⟳</Text>
          )}
        </TouchableOpacity>
      </View>
      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#4f46e5" />
        </View>
      ) : (
        <ScrollView style={themedStyles.scrollView} showsVerticalScrollIndicator={false}>
          {/* XP Balance Card */}
          <TouchableOpacity
            style={themedStyles.balanceCard}
            onPress={() => setShowDetails(!showDetails)}
            activeOpacity={0.8}
          >
            <View style={themedStyles.balanceContent}>
              <Text style={themedStyles.balanceLabel}>Current XP</Text>
              <Text style={themedStyles.balanceAmount}>
                {currentXP !== null ? currentXP.toLocaleString() : '0'}
              </Text>
              <Text style={themedStyles.balanceTap}>Tap to {showDetails ? 'hide' : 'view'} XP options</Text>
            </View>
            <View style={themedStyles.balanceIcon}>
              <Text style={themedStyles.balanceIconText}>⭐</Text>
            </View>
          </TouchableOpacity>

          {showDetails && (
            <>
              {/* Earn XP Section */}
              <View style={themedStyles.sectionBlock}>
                <Text style={themedStyles.sectionHeading}>Earn XP</Text>
                <Text style={themedStyles.sectionSubheading}>Complete actions below to earn more XP</Text>
                <View style={themedStyles.sectionDivider} />
                {earnActions.map(action => renderActionCard(action, false))}
              </View>

              {/* Spend XP Section */}
              <View style={themedStyles.sectionBlock}>
                <Text style={themedStyles.sectionHeading}>Spend XP</Text>
                <Text style={themedStyles.sectionSubheading}>Use your XP to unlock features</Text>
                <View style={themedStyles.sectionDivider} />
                {spendActions.map(action => renderActionCard(action, true))}
              </View>

              {/* Transaction History */}
              <View style={themedStyles.sectionBlock}>
                <Text style={themedStyles.sectionHeading}>Recent Activity</Text>
                <Text style={themedStyles.sectionSubheading}>Your latest XP transactions</Text>
                <View style={themedStyles.sectionDivider} />
                <View style={themedStyles.historyContainer}>
                  {transactionHistory.length === 0 ? (
                    <Text style={themedStyles.emptyHistory}>No XP activity yet.</Text>
                  ) : (
                    transactionHistory.map(renderTransactionItem)
                  )}
                </View>
              </View>
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

// Styles are already defined at the top of the file
/*
  container: {
    flex: 1,
    backgroundColor: '#f8f9ff',
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    top: 20,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e8eaed',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#1a1a2e',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  balanceCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    marginVertical: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  balanceContent: {
    flex: 1,
  },
  balanceLabel: {
    fontSize: 16,
    color: '#6b7280',
    marginBottom: 4,
  },
  balanceAmount: {
    fontSize: 36,
    fontWeight: '800',
    color: '#4f46e5',
    marginBottom: 4,
  },
  balanceTap: {
    fontSize: 14,
    color: '#9ca3af',
  },
  balanceIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fef3c7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  balanceIconText: {
    fontSize: 28,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 16,
  },
  actionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  iconText: {
    fontSize: 20,
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  actionDescription: {
    fontSize: 14,
    color: '#6b7280',
  },
  actionRight: {
    alignItems: 'flex-end',
  },
  xpAmount: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  xpEarn: {
    color: '#10b981',
  },
  xpCost: {
    color: '#ef4444',
  },
  actionButton: {
    backgroundColor: '#4f46e5',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  actionButtonDisabled: {
    backgroundColor: '#d1d5db',
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  actionButtonTextDisabled: {
    color: '#9ca3af',
  },
  historyContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  transactionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  transactionLeft: {
    flex: 1,
  },
  transactionAction: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1a1a2e',
    marginBottom: 2,
  },
  transactionDate: {
    fontSize: 14,
    color: '#6b7280',
  },
  transactionTime: {
    fontSize: 14,
    color: '#6b7280',
  },
  transactionRelative: {
    fontSize: 14,
    color: '#6b7280',
  },
  transactionTimeSeparator: {
    fontSize: 12,
    color: '#9ca3af',
    marginHorizontal: 6,
  },
  transactionTimeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: '600',
  },
  transactionEarned: {
    color: '#10b981',
  },
  transactionSpent: {
    color: '#ef4444',
  },
  sectionBlock: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 18,
    marginBottom: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  sectionHeading: {
    fontSize: 20,
    fontWeight: '700',
    color: '#4f46e5',
    marginBottom: 2,
    letterSpacing: 0.2,
  },
  sectionSubheading: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 10,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: '#f3f4f6',
    marginBottom: 12,
    marginTop: 2,
  },
  emptyHistory: {
    color: '#9ca3af',
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: 16,
  },
*/

export default XPScreen;