import messaging from '@react-native-firebase/messaging';
import { Platform, Alert, DeviceEventEmitter } from 'react-native';
import notifee, { AndroidImportance } from '@notifee/react-native';

export async function requestUserPermission() {
  try {
    console.log('[FCM][Permission] Requesting user permission for notifications...');
    const authStatus = await messaging().requestPermission();
    console.log(`[FCM][Permission] Authorization status: ${authStatus}`);
    const enabled =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL;
    if (enabled) {
      console.log('[FCM][Permission] Notifications enabled.');
    } else {
      console.warn('[FCM][Permission] Notifications NOT enabled.');
    }
    return enabled;
  } catch (err) {
    console.error('[FCM][Permission][Error] Failed to request notification permission:', err);
    return false;
  }
}

export async function getFcmToken() {
  const enabled = await requestUserPermission();
  if (!enabled) {
    console.warn('[FCM][Token] Push notifications are disabled.');
    Alert.alert('Push notifications are disabled.');
    return null;
  }
  try {
    const fcmToken = await messaging().getToken();
    if (fcmToken) {
      console.log('[FCM][Token] Device FCM token:', fcmToken);
    } else {
      console.warn('[FCM][Token] No FCM token received!');
    }
    return fcmToken;
  } catch (err) {
    console.error('[FCM][Token][Error] Failed to get FCM token:', err);
    return null;
  }
}

// Register background handler at the TOP LEVEL for RNFirebase
messaging().setBackgroundMessageHandler(async remoteMessage => {
  try {
    console.log('[FCM][BG] Background message received:', remoteMessage);
    if (remoteMessage && remoteMessage.notification) {
      let channelId = 'default';
      if (Platform.OS === 'android') {
        channelId = await notifee.createChannel({
          id: 'default',
          name: 'Default',
          importance: AndroidImportance.HIGH,
        });
        console.log('[FCM][BG] Android notification channel created:', channelId);
      }
      // Prepare notification data with proper type information
      const notificationData = {
        ...remoteMessage.data,
        type: remoteMessage.data?.type || 
              (remoteMessage.data?.match_id ? 'chat_message' : 
               remoteMessage.data?.user_id ? 'like' : 'default')
      };
      console.log('[FCM][BG] Displaying background notification:', {
        title: remoteMessage.notification.title,
        body: remoteMessage.notification.body,
        data: notificationData
      });
      await notifee.displayNotification({
        title: remoteMessage.notification.title,
        body: remoteMessage.notification.body,
        android: {
          channelId,
          pressAction: { id: 'default' },
          importance: AndroidImportance.HIGH,
        },
        data: notificationData,
      });
    } else {
      console.warn('[FCM][BG] RemoteMessage missing notification payload:', remoteMessage);
    }
  } catch (err) {
    console.error('[FCM][BG][Error] Error processing background FCM message:', err, remoteMessage);
  }
});

export function setupNotificationListeners(onMessage: (remoteMessage: any) => void) {
  // Foreground messages
  const unsubscribe = messaging().onMessage(remoteMessage => {
    try {
      console.log('[FCM][FG] Foreground message received:', remoteMessage);
      // Always call user handler
      onMessage(remoteMessage);
      // Custom: If it's a chat message and not in relevant ChatRoom, update badge and show in-app banner
      if (remoteMessage && remoteMessage.data) {
        const { matchId, userId, sender_username, body, title } = remoteMessage.data;
        // Check global.currentChatRoom
        if (!global.currentChatRoom || Number(global.currentChatRoom.matchId) !== Number(matchId) || Number(global.currentChatRoom.userId) !== Number(userId)) {
          console.log('[FCM][FG] Not in current chat room, updating badge and showing in-app banner.');
          // Update chat badge (refresh badge counts)
          DeviceEventEmitter.emit('refreshChatList');
          // Move chat to top in ChatScreen
          DeviceEventEmitter.emit('moveChatToTop', {
            matchId: matchId ? Number(matchId) : undefined,
            userId: userId ? Number(userId) : undefined
          });
          // Show in-app banner
          DeviceEventEmitter.emit('showInAppBanner', {
            title: title || sender_username || 'New Message',
            message: body || remoteMessage.notification?.body || '',
            matchId: matchId ? Number(matchId) : undefined,
            userId: userId ? Number(userId) : undefined
          });
          console.log('[FCM][FG] Emitted refreshChatList, moveChatToTop, showInAppBanner events.');
        } else {
          console.log('[FCM][FG] Message for current chat room, not updating badge or banner.');
        }
      } else {
        console.warn('[FCM][FG] Foreground message missing data:', remoteMessage);
      }
    } catch (err) {
      console.error('[FCM][FG][Error] Error handling foreground FCM message:', err, remoteMessage);
    }
  });

  // Background & quit state handled via setBackgroundMessageHandler
  // Note: This is redundant with the top-level handler but kept for backward compatibility
  messaging().setBackgroundMessageHandler(async remoteMessage => {
    try {
      console.log('[FCM][BG][Listener] Background message received:', remoteMessage);
      if (remoteMessage && remoteMessage.notification) {
        // Create Android channel if needed
        let channelId = 'default';
        if (Platform.OS === 'android') {
          channelId = await notifee.createChannel({
            id: 'default',
            name: 'Default',
            importance: AndroidImportance.HIGH,
          });
          console.log('[FCM][BG][Listener] Android notification channel created:', channelId);
        }
        // Prepare notification data with proper type information
        const notificationData = {
          ...remoteMessage.data,
          // Ensure we have a type field for routing
          type: remoteMessage.data?.type || 
                (remoteMessage.data?.match_id ? 'chat_message' : 
                 remoteMessage.data?.user_id ? 'like' : 'default')
        };
        console.log('[FCM][BG][Listener] Displaying background notification:', {
          title: remoteMessage.notification.title,
          body: remoteMessage.notification.body,
          data: notificationData
        });
        await notifee.displayNotification({
          title: remoteMessage.notification.title,
          body: remoteMessage.notification.body,
          android: {
            channelId,
            pressAction: { id: 'default' },
            importance: AndroidImportance.HIGH,
          },
          data: notificationData,
        });
      } else {
        console.warn('[FCM][BG][Listener] RemoteMessage missing notification payload:', remoteMessage);
      }
    } catch (err) {
      console.error('[FCM][BG][Listener][Error] Error processing background FCM message:', err, remoteMessage);
    }
  });

  return unsubscribe;
}
