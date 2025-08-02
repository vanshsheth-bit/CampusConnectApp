import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import AppNavigator from './navigation/AppNavigator';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationsProvider } from './context/NotificationsContext';


import { useNavigationContainerRef, NavigationContainerRef } from '@react-navigation/native';
import { useEffect, useRef } from 'react';

import type { RootStackParamList } from './navigation/AppNavigator';

import { DeviceEventEmitter, AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import InAppNotificationBanner from './components/InAppNotificationBanner';
import { getFcmToken, setupNotificationListeners } from './firebaseMessaging';
import { saveFcmTokenToBackend } from './utils/fcm-api';
import notifee, { EventType } from '@notifee/react-native';

export default function App() {
  const [banner, setBanner] = React.useState<{ visible: boolean; title: string; message: string; matchId?: number; userId?: number } | null>(null);

  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  // Removed NotificationResponse reference after expo-notifications migration
// const lastNotificationResponse = useRef<NotificationResponse | null>(null);

  // Check for pending notification actions when app starts
  useEffect(() => {
    const checkPendingNotificationActions = async () => {
      try {
        const pendingActionJson = await AsyncStorage.getItem('PENDING_NOTIFICATION_ACTION');
        if (pendingActionJson) {
          const pendingAction = JSON.parse(pendingActionJson);
          const now = Date.now();
          
          // Only process notifications that are less than 1 hour old
          if (pendingAction.timestamp && (now - pendingAction.timestamp < 60 * 60 * 1000)) {
            const data = pendingAction.data;
            
            // Wait for navigation to be ready
            if (navigationRef.isReady()) {
              if (data.type === 'chat_message' && data.match_id && data.sender_id) {
                // Navigate to chat room
                navigationRef.navigate('ChatRoom', { 
                  matchId: Number(data.match_id), 
                  userId: Number(data.sender_id)
                });
              } else if (data.type === 'like' && data.user_id) {
                // Navigate to who liked you screen
                navigationRef.navigate('WhoLikedYou', { 
                  highlightUserId: Number(data.user_id) 
                });
              }
              
              // Clear the pending action after processing
              await AsyncStorage.removeItem('PENDING_NOTIFICATION_ACTION');
            }
          } else {
            // Clear old pending actions
            await AsyncStorage.removeItem('PENDING_NOTIFICATION_ACTION');
          }
        }
      } catch (error) {
        console.error('Error checking pending notification actions:', error);
      }
    };
    
    // Check for pending actions when the app becomes active
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        checkPendingNotificationActions();
      }
    };
    
    // Initial check when component mounts
    checkPendingNotificationActions();
    
    // Subscribe to app state changes
    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
    
    return () => {
      appStateSubscription.remove();
    };
  }, [navigationRef]);

  // Handle notification press when app is in foreground
  useEffect(() => {
    // Set up foreground event handler for Notifee
    const unsubscribeForeground = notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.PRESS) {
        console.log('[Notifee][FG] Notification pressed:', detail);
        // Handle navigation based on notification data
        if (detail.notification && detail.notification.data) {
          const data = detail.notification.data as any;
          if (data.type === 'chat_message' && data.match_id && data.sender_id) {
            // Navigate to chat room
            if (navigationRef.isReady()) {
              navigationRef.navigate('ChatRoom', { 
                matchId: Number(data.match_id), 
                userId: Number(data.sender_id)
              });
            }
          } else if (data.type === 'like' && data.user_id) {
            // Navigate to who liked you screen
            if (navigationRef.isReady()) {
              navigationRef.navigate('WhoLikedYou', { 
                highlightUserId: Number(data.user_id) 
              });
            }
          }
        }
      }
    });
    
    // Return cleanup function
    return () => {
      if (unsubscribeForeground) {
        unsubscribeForeground();
      }
    };

    // FCM: Register for push notifications and set up listeners
    getFcmToken().then(token => {
      if (token) {
        saveFcmTokenToBackend(token);
        console.log('FCM Token:', token);
      }
    });

    const unsubscribeFcm = setupNotificationListeners(remoteMessage => {
      // Show foreground notification as in-app banner
      if (remoteMessage && remoteMessage.notification) {
        DeviceEventEmitter.emit('showInAppBanner', {
          title: remoteMessage.notification.title || 'Notification',
          message: remoteMessage.notification.body || '',
          matchId: remoteMessage.data?.match_id ? Number(remoteMessage.data.match_id) : undefined,
          userId: remoteMessage.data?.sender_id ? Number(remoteMessage.data.sender_id) : undefined
        });
      }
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
    
    // Return cleanup function
    return () => {
      // Clean up all event listeners
      unsubscribeFcm();
      bannerSub.remove();
      logoutSub.remove();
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
          if (banner?.matchId && banner?.userId && navigationRef.isReady()) {
            navigationRef.navigate('ChatRoom', { matchId: banner.matchId, userId: banner.userId });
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