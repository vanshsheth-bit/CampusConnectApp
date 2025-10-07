import 'react-native-gesture-handler'; // must be at top
import React, { useEffect } from 'react';
import mobileAds from 'react-native-google-mobile-ads';
import { NavigationContainer } from '@react-navigation/native';
import { DeviceEventEmitter } from 'react-native';
import AppNavigator from './src/navigation/AppNavigator';
import { BlockProvider } from './src/context/BlockContext';
import { ThemeProvider } from './src/context/ThemeContext';
import { NotificationsProvider } from './src/context/NotificationsContext';
import InAppNotificationBanner from './src/components/InAppNotificationBanner';
import { getFcmToken, setupNotificationListeners } from './src/firebaseMessaging';
import { saveFcmTokenToBackend } from './src/utils/fcm-api';
// Use shared navigationRef so non-component modules (e.g., firebaseMessaging) can read current route
import { navigationRef } from './src/utils/navigationRef';
import type { RootStackParamList } from './src/navigation/AppNavigator';
import notifee, { EventType } from '@notifee/react-native';
import { setNavigationRef, handleNotificationPress, processPendingNotificationNavigation } from './src/utils/notificationNavigation';

import { StatusBar, AppState } from 'react-native';
import { useTheme, ThemeContext } from './src/context/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './src/utils/api';
import { SecureKV, migrateTokensToSecureStore } from './src/utils/secureStorage';
import Splash from './src/components/Splash';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function App() {
  const [banner, setBanner] = React.useState<{ visible: boolean; title: string; message: string; matchId?: number; userId?: number; senderId?: number; photo?: string | null } | null>(null);
  // Using shared navigationRef (no local ref hook)
  const [bootstrapping, setBootstrapping] = React.useState(true);
  const [initialRouteName, setInitialRouteName] = React.useState<keyof RootStackParamList>('Login');
  
  // Initialize Google Mobile Ads SDK
  useEffect(() => {
    mobileAds()
      .initialize()
      .then(adapterStatuses => {
        console.log('[AdMob][DEBUG] SDK initialized successfully:', adapterStatuses);
      })
      .catch(error => {
        console.log('[AdMob][ERROR] SDK initialization failed:', error);
      });
  }, []);
  
  // Set up Notifee foreground event listener
  React.useEffect(() => {
    console.log('[App][DEBUG] Setting up Notifee foreground event listener');
    const unsubscribe = notifee.onForegroundEvent(handleNotificationPress);
    return unsubscribe;
  }, []);

  // Register Notifee background event listener at module/runtime level
  // This ensures taps on system notifications while app is background/killed route correctly
  // Safe to call once; notifee manages single listener internally
  try {
    // Wrap in try to avoid crashing in non-native environments
    // Note: Do not put this inside a component to ensure background press is captured
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    notifee.onBackgroundEvent(async (event) => {
      handleNotificationPress(event);
    });
  } catch {}

  React.useEffect(() => {
    console.log('[App][DEBUG] App component mounted');
    
    // Share the navigation ref with the notification navigation utility
    setNavigationRef(navigationRef);
    
    // Process initial notification tap (cold start) before nav is ready
    (async () => {
      try {
        const initial = await notifee.getInitialNotification();
        if (initial && initial.notification) {
          console.log('[App][DEBUG] Found initial notification, treating as press and deferring navigation');
          // Synthesize a PRESS event matching Notifee's foreground/background event shape
          const synthetic = { type: EventType.PRESS, detail: { notification: initial.notification } } as const;
          handleNotificationPress(synthetic);
        }
      } catch (e) {
        console.log('[App][WARN] getInitialNotification failed:', e);
      }
    })();
    
    // FCM: Register for push notifications and set up listeners
    getFcmToken().then(token => {
      if (token) {
        saveFcmTokenToBackend(token);
      }
    });

    // Set up notification listeners for foreground messages
    console.log('[App][DEBUG] Setting up notification listeners in root App.tsx');
    const unsubscribeFcm = setupNotificationListeners(remoteMessage => {
      console.log('[FCM][FG][DEBUG] --- Foreground message handler triggered in root App.tsx ---', remoteMessage);
      // Optional: trigger XP data refresh for XP purchase notifications
      if (remoteMessage?.data?.type === 'xp_purchase') {
        console.log('[FCM][FG][DEBUG] XP purchase notification received, emitting refreshXPData');
        DeviceEventEmitter.emit('refreshXPData');
      }
      // Emitting showInAppBanner is handled inside firebaseMessaging.ts
    });

    // Listen for in-app notification banner events
    const bannerSub = DeviceEventEmitter.addListener('showInAppBanner', (payload) => {
      console.log('[App][DeviceEventEmitter] Received showInAppBanner event:', payload);
      // Set banner state which controls the InAppNotificationBanner component
      setBanner({
        visible: true,
        title: payload.title || '',
        message: payload.message || '',
        matchId: payload.matchId,
        userId: payload.userId,
        senderId: payload.senderId,
        photo: payload.photo ?? null,
      });
    });

    // Listen for forced logout event
    const logoutSub = DeviceEventEmitter.addListener('forceLogout', () => {
      (async () => {
        try {
          await AsyncStorage.removeItem('@jwt_access');
          await AsyncStorage.removeItem('@jwt_refresh');
          await AsyncStorage.removeItem('@auth_token');
          await AsyncStorage.removeItem('user_id');
        } catch (e) {
          console.log('[App][DEBUG] forceLogout storage cleanup error', e);
        } finally {
          if (navigationRef.isReady()) {
            navigationRef.reset({ index: 0, routes: [{ name: 'Login' }] });
          }
        }
      })();
    });

    // Bootstrap auth state to pick initial route (with token migration and header setup)
  (async () => {
    try {
      console.log('[BOOTSTRAP][1] Starting bootstrap...');
      console.log('[BOOTSTRAP][2] Starting token migration...');
      // CRITICAL: Wait for migration first
      await migrateTokensToSecureStore();
      console.log('[BOOTSTRAP][3] Migration complete');
      // Small delay for SecureStore to stabilize
      console.log('[BOOTSTRAP][4] Waiting 100ms for stabilization...');
      await new Promise(resolve => setTimeout(resolve, 100));
      console.log('[BOOTSTRAP][5] Delay complete');

      // Try SecureStore first
      console.log('[BOOTSTRAP][6] Reading tokens from SecureStore...');
      let access = await SecureKV.get('@jwt_access');
      let legacy = await SecureKV.get('@auth_token');
      console.log('[BOOTSTRAP][7] SecureStore read results:', {
        jwtAccess: access ? `EXISTS(len=${access.length})` : 'NULL',
        legacyToken: legacy ? `EXISTS(len=${legacy.length})` : 'NULL'
      });

      // Fallback to AsyncStorage if SecureStore returns null for both
      if (!access && !legacy) {
        console.log('[BOOTSTRAP][8] No tokens in SecureStore, trying AsyncStorage fallback...');
        const [a2, l2] = await Promise.all([
          AsyncStorage.getItem('@jwt_access'),
          AsyncStorage.getItem('@auth_token'),
        ]);
        console.log('[BOOTSTRAP][9] AsyncStorage read results:', {
          access: a2 ? `EXISTS(len=${a2.length})` : 'NULL',
          legacy: l2 ? `EXISTS(len=${l2.length})` : 'NULL'
        });
        if (a2) {
          access = a2;
          console.log('[BOOTSTRAP][10] Backfilling JWT access to SecureStore...');
          await SecureKV.set('@jwt_access', a2); // backfill
        }
        if (l2) {
          legacy = l2;
          console.log('[BOOTSTRAP][11] Backfilling legacy token to SecureStore...');
          await SecureKV.set('@auth_token', l2); // backfill
        }
      }

      console.log('[BOOTSTRAP][12] Final token status:', { hasJwt: !!access, hasLegacy: !!legacy });
      // Set axios default Authorization header if available
      if (access) {
        console.log('[BOOTSTRAP][13] Setting JWT Authorization header in axios');
        api.defaults.headers.common.Authorization = `Bearer ${access}`;
        console.log('[BOOTSTRAP][14] Will navigate to Tabs');
      } else if (legacy) {
        console.log('[BOOTSTRAP][15] Setting Token Authorization header in axios');
        api.defaults.headers.common.Authorization = `Token ${legacy}`;
        console.log('[BOOTSTRAP][16] Will navigate to Tabs');
      } else {
        console.log('[BOOTSTRAP][17] No tokens found, will navigate to Login');
      }

      // Decide initial route based on token presence only. Avoid network calls here to
      // prevent race conditions that could force-logout during app cold start.
      const authLooksValid = Boolean(access || legacy);
      setInitialRouteName(authLooksValid ? 'Tabs' : 'Login');
    } catch (e) {
      console.error('[BOOTSTRAP][ERROR] Exception during bootstrap:', e);
      setInitialRouteName('Login');
    } finally {
      console.log('[BOOTSTRAP][18] Bootstrap complete, setting bootstrapped=true');
      setBootstrapping(false);
    }
  })();

    return () => {
      console.log('[App][DEBUG] Cleaning up event listeners');
      bannerSub.remove();
      logoutSub.remove();
      try { unsubscribeFcm(); } catch {}
    };
  }, [navigationRef]);

  // Post-splash background initialization for authenticated users
  React.useEffect(() => {
    if (initialRouteName !== 'Tabs') return;
    let cancelled = false;
    (async () => {
      try {
        // 1) Best-effort token verification (do not force logout here)
        try {
          await api.get('/users/profile/');
        } catch (e) {
          // Interceptors handle refresh/fallback. We do not force logout here.
        }

        // 2) FCM registration
        try {
          const token = await getFcmToken();
          if (token) await saveFcmTokenToBackend(token);
        } catch {}

        // 3) Initial data fetch (optional): matches, notifications, etc.
        // Example placeholder (commented to avoid extra calls):
        // try { await api.get('/matching/matches/'); } catch {}
      } finally {
        if (cancelled) return;
      }
    })();
    return () => { cancelled = true; };
  }, [initialRouteName]);

  // Warm the backend and caches on app start and when returning to foreground
  React.useEffect(() => {
    const warm = async () => {
      try {
        await Promise.allSettled([
          api.get('/chat/unread-summary/'),
          api.get('/matching/matches/'),
          api.get('/users/xp/status/'), // adjust if your XP endpoint differs
        ]);
      } catch {}
    };

    warm();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') warm();
    });
    return () => sub.remove();
  }, []);

  // Avoid flicker while deciding initial route
  if (bootstrapping) {
    return <Splash/>;
  }

  return (
    <NotificationsProvider>
      <ThemeProvider>
  <ThemeContext.Consumer>
    {({ theme }) => (
      <StatusBar
        barStyle={theme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme === 'dark' ? '#18181b' : '#f4f4fa'}
      />
    )}
  </ThemeContext.Consumer>
        <BlockProvider>
          <SafeAreaProvider>
          <NavigationContainer 
            ref={navigationRef}
            onReady={() => {
              console.log('[App][DEBUG] Navigation container is ready');
              // Process any pending notification navigation
              processPendingNotificationNavigation();
            }}
          >
            <AppNavigator initialRouteName={initialRouteName} />
            <InAppNotificationBanner
              visible={!!banner?.visible}
              title={banner?.title || ''}
              message={banner?.message || ''}
              photo={banner?.photo ?? null}
              onPress={async () => {
                console.log('[App][DEBUG] Banner pressed, navigating to chat room if applicable');
                try {
                  if (banner?.matchId && navigationRef.isReady()) {
                    let userIdToUse = banner?.userId;
                    try {
                      const myIdStr = await AsyncStorage.getItem('user_id');
                      const myId = myIdStr ? Number(myIdStr) : null;
                      if (myId && userIdToUse && Number(userIdToUse) === myId && banner?.senderId) {
                        // Prevent navigating to self; use senderId as the partner
                        userIdToUse = banner.senderId;
                      }
                    } catch {}
                    if (userIdToUse) {
                      navigationRef.navigate('ChatRoom', {
                        matchId: banner.matchId,
                        userId: Number(userIdToUse),
                        // Use banner title/photo for immediate header render; screen will refresh from API
                        username: banner.title || undefined,
                        photo: banner.photo ?? undefined,
                      });
                    }
                  }
                } finally {
                // Reset banner state
                setBanner(prev => prev ? {...prev, visible: false} : null);
                // Complete reset after animation
                setTimeout(() => setBanner(null), 300);
                }
              }}
              onHide={() => {
                console.log('[App][DEBUG] Banner hide triggered');
                // Reset banner state
                setBanner(prev => prev ? {...prev, visible: false} : null);
                // Complete reset after animation
                setTimeout(() => setBanner(null), 300);
              }}
            />
          </NavigationContainer>
          </SafeAreaProvider>
        </BlockProvider>
      </ThemeProvider>
    </NotificationsProvider>
  );
}
