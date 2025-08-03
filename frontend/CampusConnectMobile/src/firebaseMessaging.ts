import messaging from '@react-native-firebase/messaging';
import { Platform, Alert, DeviceEventEmitter, AppState } from 'react-native';
import notifee, { AndroidImportance } from '@notifee/react-native';

let foregroundUnsubscribe: (() => void) | null = null;

export async function requestUserPermission() {
  try {
    console.log('[FCM][Permission] Requesting user permission for notifications...');
    const authStatus = await messaging().requestPermission({
      alert: true,
      announcement: false,
      badge: true,
      carPlay: false,
      provisional: false,
      sound: true,
    });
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
      // Always standardize notification data for navigation
      const notificationData = {
        ...remoteMessage.data,
        type: remoteMessage.data?.type || (remoteMessage.data?.match_id ? 'chat_message' : remoteMessage.data?.user_id ? 'like' : 'default'),
        match_id: remoteMessage.data?.match_id || remoteMessage.data?.matchId || '',
        sender_id: remoteMessage.data?.sender_id || remoteMessage.data?.userId || '',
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

export function setupNotificationListeners() {
  // Foreground messages
  const unsubscribe = messaging().onMessage(remoteMessage => {
    try {
      console.log('[FCM][FG][DEBUG] --- Foreground message handler triggered ---');
      console.log('[FCM][FG][DEBUG] Raw remoteMessage:', JSON.stringify(remoteMessage, null, 2));
      
      // Extract notification data for banner
      const title = remoteMessage.notification?.title || remoteMessage.data?.title || 'New Notification';
      const message = remoteMessage.notification?.body || remoteMessage.data?.body || 'You have a new message';
      const matchId = remoteMessage.data?.match_id || remoteMessage.data?.matchId;
      const userId = remoteMessage.data?.sender_id || remoteMessage.data?.userId;
      
      // Always emit DeviceEventEmitter event for in-app banner with correct payload
      console.log('[FCM][FG][DEBUG] Emitting showInAppBanner with:', { title, message, matchId, userId });
      DeviceEventEmitter.emit('showInAppBanner', {
        title,
        message,
        matchId: matchId ? Number(matchId) : undefined,
        userId: userId ? Number(userId) : undefined
      });
      
      // For foreground notifications, we need to display them manually using Notifee
      // since FCM doesn't show them automatically when app is in foreground
      // --- PATCH: Always show Notifee notification for foreground FCM, just like background ---
      if (remoteMessage && remoteMessage.notification) {
        console.log('[FCM][FG][DEBUG] remoteMessage.notification present:', JSON.stringify(remoteMessage.notification, null, 2));
        // Standardize data fields for consistency with background notifications
        const notificationData = {
          ...remoteMessage.data,
          type: remoteMessage.data?.type || (remoteMessage.data?.match_id || remoteMessage.data?.matchId ? 'chat_message' : 
                                           remoteMessage.data?.user_id || remoteMessage.data?.userId ? 'like' : 'default'),
          match_id: remoteMessage.data?.match_id || remoteMessage.data?.matchId || '',
          sender_id: remoteMessage.data?.sender_id || remoteMessage.data?.userId || '',
        };
        console.log('[FCM][FG][DEBUG] Computed notificationData:', JSON.stringify(notificationData, null, 2));
        
        // Display foreground notification using Notifee
        (async () => {
          try {
            let channelId = 'default';
            if (Platform.OS === 'android') {
              channelId = await notifee.createChannel({
                id: 'default',
                name: 'Default',
                importance: AndroidImportance.HIGH,
              });
            }
            
            console.log('[FCM][FG][DEBUG] Displaying notification with Notifee:', {
              title: remoteMessage.notification?.title || 'New Notification',
              body: remoteMessage.notification?.body || 'You have a new notification',
              android: { channelId, pressAction: { id: 'default' }, importance: AndroidImportance.HIGH },
              data: notificationData
            });
            await notifee.displayNotification({
              title: remoteMessage.notification?.title || 'New Notification',
              body: remoteMessage.notification?.body || 'You have a new notification',
              android: {
                channelId,
                pressAction: { id: 'default' },
                importance: AndroidImportance.HIGH,
              },
              data: notificationData,
            });
            
            console.log('[FCM][FG][DEBUG] Successfully displayed foreground notification with Notifee');
          } catch (err) {
            console.error('[FCM][FG][ERROR] Error displaying foreground notification:', err, remoteMessage);
          }
        })();
      }
      
      // Custom: If it's a chat message and not in relevant ChatRoom, update badge and show in-app banner
      if (remoteMessage && remoteMessage.data) {
        console.log('[FCM][FG][DEBUG] remoteMessage.data present:', JSON.stringify(remoteMessage.data, null, 2));
        // Normalize data fields to handle both formats (match_id/matchId and sender_id/userId)
        const matchId = remoteMessage.data.match_id || remoteMessage.data.matchId;
        const userId = remoteMessage.data.sender_id || remoteMessage.data.userId;
        const { sender_username, body, title } = remoteMessage.data;
        
        // Check global.currentChatRoom
        console.log('[FCM][FG][DEBUG] global.currentChatRoom:', JSON.stringify(global.currentChatRoom, null, 2));
        if (!global.currentChatRoom || 
            Number(global.currentChatRoom.matchId) !== Number(matchId) || 
            Number(global.currentChatRoom.userId) !== Number(userId)) {
          console.log('[FCM][FG] Not in current chat room, updating badge and showing in-app banner.');
          
          // Update chat badge (refresh badge counts)
          console.log('[FCM][FG][DEBUG] Emitting DeviceEventEmitter event: refreshChatList');
          DeviceEventEmitter.emit('refreshChatList');
          
          // Move chat to top in ChatScreen
          console.log('[FCM][FG][DEBUG] Emitting DeviceEventEmitter event: moveChatToTop', {
            matchId: matchId ? Number(matchId) : undefined,
            userId: userId ? Number(userId) : undefined
          });
          DeviceEventEmitter.emit('moveChatToTop', {
            matchId: matchId ? Number(matchId) : undefined,
            userId: userId ? Number(userId) : undefined
          });
          
          // Show in-app banner
          console.log('[FCM][FG][DEBUG] Emitting DeviceEventEmitter event: showInAppBanner', {
            title: title || sender_username || 'New Message',
            message: body || remoteMessage.notification?.body || '',
            matchId: matchId ? Number(matchId) : undefined,
            userId: userId ? Number(userId) : undefined
          });
          DeviceEventEmitter.emit('showInAppBanner', {
            title: title || sender_username || 'New Message',
            message: body || remoteMessage.notification?.body || '',
            matchId: matchId ? Number(matchId) : undefined,
            userId: userId ? Number(userId) : undefined
          });
          
          console.log('[FCM][FG][DEBUG] Emitted refreshChatList, moveChatToTop, showInAppBanner events.');
        } else {
          console.log('[FCM][FG][DEBUG] Message is for the current chat room, not updating badge or banner.');
        }
      } else {
        console.warn('[FCM][FG][WARN] Foreground message missing data:', JSON.stringify(remoteMessage, null, 2));
      }
    } catch (err) {
      console.error('[FCM][FG][ERROR] Error handling foreground FCM message:', err, remoteMessage);
    }
  });

  // Background & quit state handled via the top-level setBackgroundMessageHandler only.
  // No duplicate handler here to avoid double notifications and confusion.
  return unsubscribe;
}
