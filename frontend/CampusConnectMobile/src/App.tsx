import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import AppNavigator from './navigation/AppNavigator';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationsProvider } from './context/NotificationsContext';


import { useNavigationContainerRef, NavigationContainerRef } from '@react-navigation/native';
import { useEffect, useRef } from 'react';

import type { RootStackParamList } from './navigation/AppNavigator';

import { DeviceEventEmitter } from 'react-native';
import InAppNotificationBanner from './components/InAppNotificationBanner';
import { getFcmToken, setupNotificationListeners } from './firebaseMessaging';
import { saveFcmTokenToBackend } from './utils/fcm-api';

export default function App() {
  const [banner, setBanner] = React.useState<{ visible: boolean; title: string; message: string; matchId?: number; userId?: number } | null>(null);

  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  // Removed NotificationResponse reference after expo-notifications migration
// const lastNotificationResponse = useRef<NotificationResponse | null>(null);

  useEffect(() => {
    console.log('[src/App][DEBUG] src/App.tsx component mounted');
    
    // FCM: Register for push notifications and set up listeners
    // NOTE: This is now handled in the root App.tsx, but keeping for backward compatibility
    getFcmToken().then(token => {
      if (token) {
        console.log('[src/App][FCM][Token] Device FCM token:', token);
        saveFcmTokenToBackend(token);
      }
    });

    // NOTE: This is now handled in the root App.tsx, but keeping for backward compatibility
    console.log('[src/App][DEBUG] Setting up notification listeners in src/App.tsx');
    const unsubscribeFcm = setupNotificationListeners(remoteMessage => {
      console.log('[src/App][FCM][FG][DEBUG] --- Foreground message handler triggered in src/App.tsx ---', remoteMessage);
      // The callback in setupNotificationListeners is redundant since the function already handles
      // emitting showInAppBanner events. This callback is kept for additional logging only.
      console.log('[src/App][FCM][FG][DEBUG] Callback in src/App.tsx executed, but not emitting showInAppBanner here');
      // We don't emit showInAppBanner here because it's already done in firebaseMessaging.ts
    });
    // Listen for in-app notification banner events
    const bannerSub = DeviceEventEmitter.addListener('showInAppBanner', (payload) => {
      console.log('[App][DeviceEventEmitter] Received showInAppBanner event:', payload);
      setBanner({
        visible: true,
        title: payload.title,
        message: payload.message,
        matchId: payload.matchId,
        userId: payload.userId
      });
    });
    // Listen for forced logout event
    const logoutSub = DeviceEventEmitter.addListener('forceLogout', () => {
      if (navigationRef.isReady()) {
        navigationRef.reset({ index: 0, routes: [{ name: 'Login' }] });
      }
    });

    return () => {
      bannerSub.remove();
      logoutSub.remove();
      unsubscribeFcm();
    };
  }, [navigationRef]);

  return (
    <ThemeProvider>
  <NotificationsProvider>
    <NavigationContainer ref={navigationRef}>
      <AppNavigator />
      <InAppNotificationBanner
        visible={!!banner?.visible}
        title={banner?.title || ''}
        message={banner?.message || ''}
        onPress={() => {
          console.log('[src/App][DEBUG] Banner pressed, navigating to chat room if applicable');
          if (banner?.matchId && banner?.userId && navigationRef.isReady()) {
            navigationRef.navigate('ChatRoom', { matchId: banner.matchId, userId: banner.userId });
          }
          // Reset banner state
          setBanner(prev => prev ? {...prev, visible: false} : null);
          // Complete reset after animation
          setTimeout(() => setBanner(null), 300);
        }}
        onHide={() => {
          console.log('[src/App][DEBUG] Banner hide triggered');
          // Reset banner state
          setBanner(prev => prev ? {...prev, visible: false} : null);
          // Complete reset after animation
          setTimeout(() => setBanner(null), 300);
        }}
      />
    </NavigationContainer>
  </NotificationsProvider>
</ThemeProvider>
  );
}