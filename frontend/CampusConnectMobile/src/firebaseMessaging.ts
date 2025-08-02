import messaging from '@react-native-firebase/messaging';
import { Platform, Alert, DeviceEventEmitter } from 'react-native';

export async function requestUserPermission() {
  const authStatus = await messaging().requestPermission();
  const enabled =
    authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
    authStatus === messaging.AuthorizationStatus.PROVISIONAL;
  return enabled;
}

export async function getFcmToken() {
  const enabled = await requestUserPermission();
  if (!enabled) {
    Alert.alert('Push notifications are disabled.');
    return null;
  }
  const fcmToken = await messaging().getToken();
  return fcmToken;
}

export function setupNotificationListeners(onMessage: (remoteMessage: any) => void) {
  // Foreground messages
  const unsubscribe = messaging().onMessage(remoteMessage => {
    // Always call user handler
    onMessage(remoteMessage);
    // Custom: If it's a chat message and not in relevant ChatRoom, update badge and show in-app banner
    if (remoteMessage && remoteMessage.data) {
      const { matchId, userId, sender_username, body, title } = remoteMessage.data;
      // Check global.currentChatRoom
      if (!global.currentChatRoom || Number(global.currentChatRoom.matchId) !== Number(matchId) || Number(global.currentChatRoom.userId) !== Number(userId)) {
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
      }
    }
  });

  // Background & quit state handled via setBackgroundMessageHandler
  messaging().setBackgroundMessageHandler(async remoteMessage => {
    // Show notification for background/quit state
    if (remoteMessage && remoteMessage.notification) {
      // For Android, display notification using messaging().displayNotification (if available)
      // For iOS, fallback to Alert (system notification should be handled by OS if configured)
      if (Platform.OS === 'android') {
        // If using react-native-push-notification or similar, integrate here
        // Otherwise, try to use messaging().displayNotification if implemented (not in all versions)
        // Fallback: rely on FCM data/payload to show notification
        // Optionally: use Notifee or PushNotification for custom notification
        // For now, use Headless JS or log for debug
        console.log('[FCM][BG] Received background notification:', remoteMessage);
      } else if (Platform.OS === 'ios') {
        // iOS: system notification should show automatically if payload is correct
        // Optionally: show Alert as fallback
        // Alert.alert(remoteMessage.notification.title || 'Notification', remoteMessage.notification.body || '');
        console.log('[FCM][BG] Received background notification (iOS):', remoteMessage);
      }
    } else {
      console.log('[FCM][BG] RemoteMessage missing notification payload:', remoteMessage);
    }
  });

  return unsubscribe;
}
