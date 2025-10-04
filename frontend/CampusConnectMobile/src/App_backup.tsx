import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import AppNavigator from './navigation/AppNavigator';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationsProvider } from './context/NotificationsContext';

import { useEffect, useState } from 'react';

import type { RootStackParamList } from './navigation/AppNavigator';

import { DeviceEventEmitter, StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import InAppNotificationBanner from './components/InAppNotificationBanner';
import { registerFCMTokenWithBackend, setupNotificationListeners } from './firebaseMessaging';
import { SecureKV, migrateTokensToSecureStore } from './utils/secureStorage';
import { navigationRef } from './utils/navigationRef';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './utils/api';

import { useTheme } from './context/ThemeContext';

export default function App() {
  const [banner, setBanner] = React.useState<{ visible: boolean; title: string; message: string; matchId?: number; userId?: number; photo?: string | null } | null>(null);
  const [initialRoute, setInitialRoute] = React.useState<keyof RootStackParamList>('Login');
  const [bootstrapped, setBootstrapped] = React.useState(false);

  // Use global navigationRef from utils/navigationRef so other modules (e.g., firebaseMessaging.ts)
  // can accurately read the current route for banner suppression and deep links.
  // Removed NotificationResponse reference after expo-notifications migration
// const lastNotificationResponse = useRef<NotificationResponse | null>(null);

  useEffect(() => {
    console.log('[BOOTSTRAP][1] Starting bootstrap...');
    // Bootstrap auth and then start listeners
    const bootstrap = async () => {
      try {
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
        let jwtAccess = await SecureKV.get('@jwt_access');
        let legacyToken = await SecureKV.get('@auth_token');
        console.log('[BOOTSTRAP][7] SecureStore read results:', {
          jwtAccess: jwtAccess ? `EXISTS(len=${jwtAccess.length})` : 'NULL',
          legacyToken: legacyToken ? `EXISTS(len=${legacyToken.length})` : 'NULL'
        });

        // Fallback to AsyncStorage if SecureStore returns null for both
        if (!jwtAccess && !legacyToken) {
          console.log('[BOOTSTRAP][8] No tokens in SecureStore, trying AsyncStorage fallback...');
          const [a, l] = await Promise.all([
            AsyncStorage.getItem('@jwt_access'),
            AsyncStorage.getItem('@auth_token')
          ]);
          console.log('[BOOTSTRAP][9] AsyncStorage read results:', {
            access: a ? `EXISTS(len=${a.length})` : 'NULL',
            legacy: l ? `EXISTS(len=${l.length})` : 'NULL'
          });
          if (a) {
            jwtAccess = a;
            console.log('[BOOTSTRAP][10] Backfilling JWT access to SecureStore...');
            await SecureKV.set('@jwt_access', a); // backfill
          }
          if (l) {
            legacyToken = l;
            console.log('[BOOTSTRAP][11] Backfilling legacy token to SecureStore...');
            await SecureKV.set('@auth_token', l); // backfill
          }
        }

        console.log('[BOOTSTRAP][12] Final token status:', { hasJwt: !!jwtAccess, hasLegacy: !!legacyToken });
        // Set headers and initial route
        if (jwtAccess) {
          console.log('[BOOTSTRAP][13] Setting JWT Authorization header in axios');
          api.defaults.headers.common['Authorization'] = `Bearer ${jwtAccess}`;
          setInitialRoute('Tabs');
          console.log('[BOOTSTRAP][14] Will navigate to Tabs');
        } else if (legacyToken) {
          console.log('[BOOTSTRAP][15] Setting Token Authorization header in axios');
          api.defaults.headers.common['Authorization'] = `Token ${legacyToken}`;
          setInitialRoute('Tabs');
          console.log('[BOOTSTRAP][16] Will navigate to Tabs');
        } else {
          console.log('[BOOTSTRAP][17] No tokens found, will navigate to Login');
          setInitialRoute('Login');
        }
      } catch (e) {
        console.error('[BOOTSTRAP][ERROR] Exception during bootstrap:', e);
        setInitialRoute('Login');
      } finally {
        console.log('[BOOTSTRAP][18] Bootstrap complete, setting bootstrapped=true');
        setBootstrapped(true);
      }
    };

    bootstrap();

    // FCM: Register for push notifications and set up listeners
    registerFCMTokenWithBackend();
    console.log('[App][DEBUG] Setting up notification listeners in root App.tsx');
    const unsubscribeFcm = setupNotificationListeners(remoteMessage => {
      console.log('[src/App][FCM][FG][DEBUG] --- Foreground message handler triggered in src/App.tsx ---', remoteMessage);
      // XP purchase notification: trigger XP/XP history refresh
      if (remoteMessage?.data?.type === 'xp_purchase') {
        console.log('[src/App][FCM][DEBUG] XP purchase notification received, emitting refreshXPData');
        DeviceEventEmitter.emit('refreshXPData');
      }
      // Do not navigate here; show banner via DeviceEventEmitter inside firebaseMessaging.ts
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
      <SafeAreaProvider>
        {/* Theme-aware StatusBar to avoid translucent overlay and match headers */}
        <ThemedStatusBar />
        <NavigationContainer ref={navigationRef}>
          {/* Avoid rendering navigator until bootstrap completes to prevent flashes */}
          {bootstrapped ? (
            <AppNavigator initialRouteName={initialRoute} />
          ) : null}
          <InAppNotificationBanner
            visible={!!banner?.visible}
            title={banner?.title || ''}
            message={banner?.message || ''}
            onPress={async () => {
              if (banner?.matchId && navigationRef.isReady()) {
                try {
                  // Ensure we have fresh user data
                  const currentUserId = await AsyncStorage.getItem('user_id');
                  const jwtAccess = await SecureKV.get('@jwt_access');
                  const legacyToken = await SecureKV.get('@auth_token');
                  if (!currentUserId) {
                    console.warn('No current user ID found');
                    setBanner(null);
                    return;
                  }
                  let chatPartnerId: number | null = null;
                  const userIdRaw = banner.userId;
                  if (userIdRaw && String(userIdRaw) !== String(currentUserId)) {
                    chatPartnerId = Number(userIdRaw);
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
                      userId: chatPartnerId,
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