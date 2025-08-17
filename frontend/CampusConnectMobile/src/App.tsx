import 'react-native-gesture-handler';
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import AppNavigator from './navigation/AppNavigator';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationsProvider } from './context/NotificationsContext';


import { useNavigationContainerRef, NavigationContainerRef } from '@react-navigation/native';
import { useEffect, useRef } from 'react';

import type { RootStackParamList } from './navigation/AppNavigator';

import { DeviceEventEmitter, StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import InAppNotificationBanner from './components/InAppNotificationBanner';
import { registerFCMTokenWithBackend, setupNotificationListeners } from './firebaseMessaging';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './utils/api';
import { useTheme } from './context/ThemeContext';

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
      // XP purchase notification: trigger XP/XP history refresh
      if (remoteMessage?.data?.type === 'xp_purchase') {
        console.log('[src/App][FCM][DEBUG] XP purchase notification received, emitting refreshXPData');
        DeviceEventEmitter.emit('refreshXPData');
      }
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
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
  <NotificationsProvider>
    <SafeAreaProvider>
      {/* Theme-aware StatusBar to avoid translucent overlay and match headers */}
      <ThemedStatusBar />
      <NavigationContainer ref={navigationRef}>
        <AppNavigator />
        <InAppNotificationBanner
        visible={!!banner?.visible}
        title={banner?.title || ''}
        message={banner?.message || ''}
        onPress={async () => {
          if (banner?.matchId && navigationRef.isReady()) {
            try {
              // Ensure we have fresh user data
              const currentUserId = await AsyncStorage.getItem('user_id');
              const jwtAccess = await AsyncStorage.getItem('@jwt_access');
              const legacyToken = await AsyncStorage.getItem('@auth_token');
              if (!currentUserId) {
                console.warn('No current user ID found');
                setBanner(null);
                return;
              }
              let chatPartnerId = null;
              const userIdRaw = banner.userId;
              if (userIdRaw && String(userIdRaw) !== String(currentUserId)) {
                chatPartnerId = userIdRaw;
              }
              if (chatPartnerId) {
                // Refresh API client auth before navigation (if you use auth headers)
                if (api?.defaults?.headers) {
                  if (jwtAccess) {
                    api.defaults.headers.common['Authorization'] = `Bearer ${jwtAccess}`;
                  } else if (legacyToken) {
                    api.defaults.headers.common['Authorization'] = `Token ${legacyToken}`;
                  }
                }
                navigationRef.navigate('ChatRoom', {
                  matchId: banner.matchId as number,
                  userId: Number(chatPartnerId),
                  photo: banner.photo ?? undefined,
                  username: banner.title
                });
              }
            } catch (error) {
              console.error('Error handling foreground notification:', error);
            }
          }
          setBanner(null);
        }}
        onHide={() => setBanner(null)}
        />
      </NavigationContainer>
    </SafeAreaProvider>
  </NotificationsProvider>
</ThemeProvider>
    </GestureHandlerRootView>
  );
}

function ThemedStatusBar() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  return (
    <StatusBar
      translucent={false}
      backgroundColor={isDark ? '#18181b' : '#ffffff'}
      barStyle={isDark ? 'light-content' : 'dark-content'}
    />
  );
}