import messaging from '@react-native-firebase/messaging';
import api from './utils/api';
import { Platform, Alert, DeviceEventEmitter } from 'react-native';
import notifee, { AndroidImportance, AndroidStyle } from '@notifee/react-native';
import * as FileSystem from 'expo-file-system';
import { navigationRef } from './utils/navigationRef';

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
  if (remoteMessage && (remoteMessage.notification || remoteMessage.data)) {
    let channelId = 'default';
    if (Platform.OS === 'android') {
      channelId = await notifee.createChannel({
        id: 'default',
        name: 'Default',
        importance: AndroidImportance.HIGH,
      });
    }
    const data: any = remoteMessage.data || {};
    const senderPhoto = (data.sender_photo as string | undefined) || undefined;
    const titleStr = typeof remoteMessage.notification?.title === 'string'
      ? remoteMessage.notification?.title
      : (typeof data.title === 'string' ? data.title : 'New Message');
    const bodyStr = typeof remoteMessage.notification?.body === 'string'
      ? remoteMessage.notification?.body
      : (typeof data.body === 'string' ? data.body : '');

    // Try to cache the sender avatar locally for reliable Android rendering
    let largeIconPath: string | undefined = undefined;
    if (Platform.OS === 'android' && senderPhoto && senderPhoto.startsWith('http')) {
      try {
        const fileName = `sender_${(data.sender_id || data.user_id || 'u')}.png`;
        const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
        // If not cached or stale, download. Simple strategy: overwrite each time safely.
        await FileSystem.downloadAsync(senderPhoto, fileUri).catch(() => null);
        // Verify file exists
        const info = await FileSystem.getInfoAsync(fileUri);
        if (info.exists) {
          largeIconPath = fileUri;
        }
      } catch {}
    }

    // Optional: if message indicates an image, show BigPicture with same avatar (or future media preview)
    const mediaType = (data.media_type as string) || '';
    const useBigPicture = Platform.OS === 'android' && (mediaType === 'image');
    await notifee.displayNotification({
      title: titleStr,
      body: bodyStr,
      android: {
        channelId,
        pressAction: { id: 'default' },
        importance: AndroidImportance.HIGH,
        // Show sender avatar like WhatsApp/Instagram using cached file when available
        largeIcon: largeIconPath || senderPhoto || undefined,
        style: useBigPicture && (largeIconPath || senderPhoto) ? {
          type: AndroidStyle.BIGPICTURE,
          picture: largeIconPath || (senderPhoto as string),
        } : undefined,
      },
      // iOS rich attachment for avatar
      ios: senderPhoto ? { attachments: [{ url: senderPhoto }] } : undefined,
      data: data,
    });
  }
});

// Register FCM token with backend at startup
export async function registerFCMTokenWithBackend() {
  try {
    // Ensure permissions (Android 13+ requires runtime notif permission)
    const enabled = await requestUserPermission();
    if (!enabled) {
      if (__DEV__) console.log('[FCM][WARN] Notification permission not granted; skipping token registration');
      return;
    }
    const token = await messaging().getToken();
    if (token) {
      await api.post('/users/fcm-token/', { fcm_token: token });
      if (__DEV__) console.log('[FCM][DEBUG] Registered FCM token with backend: [REDACTED]');
    }
  } catch (err) {
    if (__DEV__) console.log('[FCM][ERROR] Failed to register FCM token with backend:', err);
  }
}

// Listen for token refresh and update backend
messaging().onTokenRefresh(async (token) => {
  try {
    await api.post('/users/fcm-token/', { fcm_token: token });
    if (__DEV__) console.log('[FCM][DEBUG] Refreshed FCM token registered with backend: [REDACTED]');
  } catch (err) {
    if (__DEV__) console.log('[FCM][ERROR] Failed to update refreshed FCM token with backend:', err);
  }
});

export const setupNotificationListeners = (onMessage: (remoteMessage: any) => void) => {
  if (__DEV__) console.log('[FCM][DEBUG] Setting up notification listeners');
  // Ensure auto init is on
  messaging().setAutoInitEnabled(true);
  // Android 13+ permission (Notifee) to ensure notifications can display when needed
  try {
    if (Platform.OS === 'android') {
      // No-op on <13; on 13+ this requests POST_NOTIFICATIONS
      // It is safe to call; it resolves immediately if already granted
      // @ts-ignore
      notifee.requestPermission?.();
    }
  } catch (e) {
    if (__DEV__) console.log('[FCM][WARN] Notifee requestPermission failed or unavailable:', e);
  }
  
  // Foreground messages
  const unsubscribe = messaging().onMessage(async (remoteMessage) => {
    if (__DEV__) console.log('[FCM][FG][DEBUG] Foreground message received');
    onMessage(remoteMessage);
    
    // Custom: If it's a chat message and not in relevant ChatRoom, update badge and show in-app banner
    if (remoteMessage && remoteMessage.data) {
      if (__DEV__) console.log('[FCM][FG][DEBUG] Processing message data');
      // Extract matchId and userId from both camelCase and snake_case variants
      const matchId = remoteMessage.data.matchId || remoteMessage.data.match_id || remoteMessage.data.matchID || remoteMessage.data.matchid;
      const userId = remoteMessage.data.userId || remoteMessage.data.user_id || remoteMessage.data.userid || remoteMessage.data.userID;
      const { sender_username, body, title, sender_photo } = remoteMessage.data;
      const senderId = remoteMessage.data.sender_id || remoteMessage.data.senderId;
      // Skip in-app banner if already in the same chat
      try {
        const currentRoute = navigationRef.isReady() ? navigationRef.getCurrentRoute() : null;
        if (currentRoute?.name === 'ChatRoom') {
          const curMatchId = (currentRoute.params as any)?.matchId;
          if (curMatchId && matchId && Number(curMatchId) === Number(matchId)) {
            if (__DEV__) console.log('[FCM][FG][DEBUG] Already in ChatRoom for this match, skipping banner');
            return; // do not emit banner
          }
        }
      } catch (e) {}
      
      // Check global.currentChatRoom
      if (!global.currentChatRoom || 
          (matchId && Number(global.currentChatRoom.matchId) !== Number(matchId)) || 
          (userId && Number(global.currentChatRoom.userId) !== Number(userId))) {
        
        if (__DEV__) console.log('[FCM][FG][DEBUG] User not in relevant chat room, showing notification');
        
        // Update chat badge (refresh badge counts)
        DeviceEventEmitter.emit('refreshChatList');
        
        // Move chat to top in ChatScreen
        DeviceEventEmitter.emit('moveChatToTop', {
          matchId: matchId ? Number(matchId) : undefined,
          userId: userId ? Number(userId) : undefined
        });
        
        // Show in-app banner
        if (__DEV__) console.log('[FCM][FG][DEBUG] Emitting showInAppBanner');
        
        DeviceEventEmitter.emit('showInAppBanner', {
          title: title || sender_username || 'New Message',
          message: body || remoteMessage.notification?.body || '',
          matchId: matchId ? Number(matchId) : undefined,
          userId: userId ? Number(userId) : undefined,
          senderId: senderId ? Number(senderId) : undefined,
          photo: sender_photo || null
        });
      } else {
        if (__DEV__) console.log('[FCM][FG][DEBUG] User already in chat room, skipping notification');
      }
    } else if (remoteMessage && remoteMessage.notification) {
      // Handle notifications without data payload
      if (__DEV__) console.log('[FCM][FG][DEBUG] Processing notification without data payload');
      // Optionally skip if on a specific screen; leave default behavior
      if (__DEV__) console.log('[FCM][FG][DEBUG] Emitting showInAppBanner');
      
      DeviceEventEmitter.emit('showInAppBanner', {
        title: remoteMessage.notification.title || 'Notification',
        message: remoteMessage.notification.body || ''
      });
    }
  });

  // Background message handling is already set up at the module level
  // No need to set it up again here
  if (__DEV__) console.log('[FCM][DEBUG] Background message handler already configured at module level');

  return unsubscribe;
}
