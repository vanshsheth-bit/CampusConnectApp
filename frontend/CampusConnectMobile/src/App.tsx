import { NavigationContainer } from '@react-navigation/native';
import AppNavigator from './navigation/AppNavigator';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationsProvider } from './context/NotificationsContext';

import * as Notifications from 'expo-notifications';
import { useNavigationContainerRef, NavigationContainerRef } from '@react-navigation/native';
import { useEffect, useRef } from 'react';
import type { NotificationResponse } from 'expo-notifications';
import type { RootStackParamList } from './navigation/AppNavigator';

import { DeviceEventEmitter } from 'react-native';

export default function App() {
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const lastNotificationResponse = useRef<NotificationResponse | null>(null);

  useEffect(() => {
    // Listen for forced logout event
    const logoutSub = DeviceEventEmitter.addListener('forceLogout', () => {
      if (navigationRef.isReady()) {
        navigationRef.reset({ index: 0, routes: [{ name: 'Login' }] });
      }
    });

    const subscription = Notifications.addNotificationResponseReceivedListener((response: NotificationResponse) => {
      // Prevent duplicate handling
      if (lastNotificationResponse.current === response) return;
      lastNotificationResponse.current = response;
      const data = response.notification.request.content.data;
      // Defensive: parse matchId and userId as number if possible
      const matchId = typeof data?.matchId === 'string' ? parseInt(data.matchId, 10) : data?.matchId;
      const userId = typeof data?.userId === 'string' ? parseInt(data.userId, 10) : data?.userId;
      if (matchId && userId) {
        navigationRef.navigate('ChatRoom', { matchId, userId } as RootStackParamList['ChatRoom']);
      }
    });
    return () => {
      subscription.remove();
      logoutSub.remove();
    };
  }, []);

  return (
    <ThemeProvider>
      <NotificationsProvider>
        <NavigationContainer ref={navigationRef}>
          <AppNavigator />
        </NavigationContainer>
      </NotificationsProvider>
    </ThemeProvider>
  );
}