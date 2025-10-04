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

import { StatusBar } from 'react-native';
import { useTheme, ThemeContext } from './src/context/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './src/utils/api';
import { SecureKV, migrateTokensToSecureStore } from './src/utils/secureStorage';
import Splash from './src/components/Splash';

export default function App() {
  const [banner, setBanner] = React.useState<{ visible: boolean; title: string; message: string; matchId?: number; userId?: number } | null>(null);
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

  React.useEffect(() => {
    console.log('[App][DEBUG] App component mounted');
    
    // Share the navigation ref with the notification navigation utility
    setNavigationRef(navigationRef);
    
    // FCM: Register for push notifications and set up listeners
    getFcmToken().then(token => {
      if (token) {
        console.log('[FCM][Token] Device FCM token:', token);
        saveFcmTokenToBackend(token);
      }
    });

    // Set up notification listeners for foreground messages
    console.log('[App][DEBUG] Setting up notification listeners in root App.tsx');
    const unsubscribeFcm = setupNotificationListeners(remoteMessage => {
      console.log('[FCM][FG][DEBUG] --- Foreground message handler triggered in root App.tsx ---', remoteMessage);
      // The callback in setupNotificationListeners is redundant since the function already handles
      // emitting showInAppBanner events. This callback is kept for additional logging only.
      console.log('[FCM][FG][DEBUG] Callback in root App.tsx executed, but not emitting showInAppBanner here');
      // We don't emit showInAppBanner here because it's already done in firebaseMessaging.ts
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
        userId: payload.userId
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
      console.log('[App][Bootstrap] Starting auth bootstrap...');
      // CRITICAL: Wait for migration first
      await migrateTokensToSecureStore();
      // Small delay for SecureStore to stabilize
      await new Promise(resolve => setTimeout(resolve, 100));

      // Try SecureStore first
      let access = await SecureKV.get('@jwt_access');
      let legacy = await SecureKV.get('@auth_token');

      // Fallback to AsyncStorage if SecureStore returns null for both
      if (!access && !legacy) {
        const [a2, l2] = await Promise.all([
          AsyncStorage.getItem('@jwt_access'),
          AsyncStorage.getItem('@auth_token'),
        ]);
        if (a2) {
          access = a2;
          await SecureKV.set('@jwt_access', a2); // backfill
        }
        if (l2) {
          legacy = l2;
          await SecureKV.set('@auth_token', l2); // backfill
        }
      }

      // Set axios default Authorization header if available
      if (access) {
        api.defaults.headers.common.Authorization = `Bearer ${access}`;
        console.log('[App][Bootstrap] Authorization set to JWT');
      } else if (legacy) {
        api.defaults.headers.common.Authorization = `Token ${legacy}`;
        console.log('[App][Bootstrap] Authorization set to DRF Token');
      }

      // Decide initial route based on token presence only. Avoid network calls here to
      // prevent race conditions that could force-logout during app cold start.
      const authLooksValid = Boolean(access || legacy);
      setInitialRouteName(authLooksValid ? 'Tabs' : 'Login');
    } catch (e) {
      console.log('[App][Bootstrap] Error during auth bootstrap; defaulting to Login', e);
      setInitialRouteName('Login');
    } finally {
      setBootstrapping(false);
    }
  })();

    return () => {
      console.log('[App][DEBUG] Cleaning up event listeners');
      bannerSub.remove();
      logoutSub.remove();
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
              onPress={() => {
                console.log('[App][DEBUG] Banner pressed, navigating to chat room if applicable');
                if (banner?.matchId && banner?.userId && navigationRef.isReady()) {
                  navigationRef.navigate('ChatRoom', { matchId: banner.matchId, userId: banner.userId });
                }
                // Reset banner state
                setBanner(prev => prev ? {...prev, visible: false} : null);
                // Complete reset after animation
                setTimeout(() => setBanner(null), 300);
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
        </BlockProvider>
      </ThemeProvider>
    </NotificationsProvider>
  );
}
