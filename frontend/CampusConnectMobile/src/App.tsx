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
import { registerFCMTokenWithBackend, setupNotificationListeners } from './firebaseMessaging';

export default function App() {
  const [banner, setBanner] = React.useState<{ visible: boolean; title: string; message: string; matchId?: number; userId?: number; photo?: string | null } | null>(null);

  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  // Removed NotificationResponse reference after expo-notifications migration
// const lastNotificationResponse = useRef<NotificationResponse | null>(null);

  useEffect(() => {
    console.log('[src/App][DEBUG] src/App.tsx component mounted');
    
    // FCM: Register for push notifications and set up listeners
    registerFCMTokenWithBackend();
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
        userId: payload.userId,
        photo: payload.photo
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
          if (banner?.matchId && navigationRef.isReady()) {
            // Robustly resolve chat partner ID (never own ID)
            // Helper: get current user ID (implement as in notificationNavigation.ts)
            function getCurrentUserId(): string | number {
              // TODO: Replace with your actual user ID getter (Redux, context, etc)
              return '';
            }
            const senderId = (banner as any).sender_id || (banner as any).senderId;
            const userIdRaw = banner.userId;
            const currentUserId = getCurrentUserId();
            let chatPartnerId = null;
            if (senderId && String(senderId) !== String(currentUserId)) {
              chatPartnerId = senderId;
            } else if (userIdRaw && String(userIdRaw) !== String(currentUserId)) {
              chatPartnerId = userIdRaw;
            }
            if (chatPartnerId) {
              navigationRef.navigate('ChatRoom', {
                matchId: banner.matchId,
                userId: chatPartnerId,
                photo: banner.photo,
                username: banner.title
              });
            }
          }
          setBanner(null);
        }}
        onHide={() => setBanner(null)}
      />
    </NavigationContainer>
  </NotificationsProvider>
</ThemeProvider>
  );
}