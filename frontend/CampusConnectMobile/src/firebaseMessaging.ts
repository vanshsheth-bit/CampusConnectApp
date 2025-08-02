import messaging from '@react-native-firebase/messaging';
import { Platform, Alert, DeviceEventEmitter } from 'react-native';
import notifee, { AndroidImportance } from '@notifee/react-native';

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

// Register background handler at the TOP LEVEL for RNFirebase
messaging().setBackgroundMessageHandler(async remoteMessage => {
  if (remoteMessage && remoteMessage.notification) {
    let channelId = 'default';
    if (Platform.OS === 'android') {
      channelId = await notifee.createChannel({
        id: 'default',
        name: 'Default',
        importance: AndroidImportance.HIGH,
      });
    }
    await notifee.displayNotification({
      title: remoteMessage.notification.title,
      body: remoteMessage.notification.body,
      android: {
        channelId,
        pressAction: { id: 'default' },
        importance: AndroidImportance.HIGH,
      },
      data: remoteMessage.data,
    });
  }
});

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
    // Show notification for background/quit state using Notifee
    if (remoteMessage && remoteMessage.notification) {
      // Create Android channel if needed
      let channelId = 'default';
      if (Platform.OS === 'android') {
        channelId = await notifee.createChannel({
          id: 'default',
          name: 'Default',
          importance: AndroidImportance.HIGH,
        });
      }
      await notifee.displayNotification({
        title: remoteMessage.notification.title,
        body: remoteMessage.notification.body,
        android: {
          channelId,
          pressAction: { id: 'default' },
          importance: AndroidImportance.HIGH,
        },
        data: remoteMessage.data,
      });
    } else {
      console.log('[FCM][BG] RemoteMessage missing notification payload:', remoteMessage);
    }
  });

  return unsubscribe;
}
