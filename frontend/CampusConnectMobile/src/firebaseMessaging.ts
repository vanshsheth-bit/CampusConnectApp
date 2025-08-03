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
  console.log('[FCM][DEBUG] Setting up notification listeners');
  
  // Foreground messages
  const unsubscribe = messaging().onMessage(remoteMessage => {
    console.log('[FCM][FG][DEBUG] --- Foreground message handler triggered ---', remoteMessage);
    
    // Always call user handler
    onMessage(remoteMessage);
    
    try {
      // Custom: If it's a chat message and not in relevant ChatRoom, update badge and show in-app banner
      if (remoteMessage && remoteMessage.data) {
        console.log('[FCM][FG][DEBUG] Processing message data:', remoteMessage.data);
        const { matchId, userId, sender_username, body, title, message, type, media_type } = remoteMessage.data;
        
        // Check global.currentChatRoom
        if (!global.currentChatRoom || 
            (matchId && Number(global.currentChatRoom.matchId) !== Number(matchId)) || 
            (userId && Number(global.currentChatRoom.userId) !== Number(userId))) {
          
          console.log('[FCM][FG][DEBUG] User not in relevant chat room, showing notification');
          
          // Update chat badge (refresh badge counts)
          DeviceEventEmitter.emit('refreshChatList');
          
          // Move chat to top in ChatScreen
          DeviceEventEmitter.emit('moveChatToTop', {
            matchId: matchId ? Number(matchId) : undefined,
            userId: userId ? Number(userId) : undefined
          });
          
          // --- Banner Payload Construction ---
          let bannerPayload;
          if (type === 'chat_message') {
            let preview = message || body || '';
            if (media_type === 'image') {
              preview = '📷 Photo';
            } else if (media_type === 'file') {
              preview = '📎 File';
            } else if (media_type === 'video') {
              preview = '🎥 Video';
            }
            bannerPayload = {
              title: sender_username || title || 'New Message',
              message: preview,
              matchId: matchId ? Number(matchId) : undefined,
              userId: userId ? Number(userId) : undefined
            };
          } else if (type === 'like') {
            bannerPayload = {
              title: sender_username ? `${sender_username} liked you!` : 'Someone liked you!',
              message: 'Open the app to see more.',
              // Add more fields if needed
            };
          } else {
            // Fallback for other notification types
            bannerPayload = {
              title: title || sender_username || 'Notification',
              message: message || body || remoteMessage.notification?.body || '',
              matchId: matchId ? Number(matchId) : undefined,
              userId: userId ? Number(userId) : undefined
            };
          }
          
          console.log('[FCM][FG][DEBUG] Emitting showInAppBanner with:', bannerPayload);
          
          // Use setTimeout to ensure this runs after the current execution context
          setTimeout(() => {
            console.log('[FCM][FG][DEBUG] Executing delayed showInAppBanner emit');
            DeviceEventEmitter.emit('showInAppBanner', bannerPayload);
          }, 0);
        } else {
          console.log('[FCM][FG][DEBUG] User already in chat room, skipping notification');
        }
      } else if (remoteMessage && remoteMessage.notification) {
        // Handle notifications without data payload
        console.log('[FCM][FG][DEBUG] Processing notification without data payload');
        
        const bannerPayload = {
          title: remoteMessage.notification.title || 'Notification',
          message: remoteMessage.notification.body || ''
        };
        
        console.log('[FCM][FG][DEBUG] Emitting showInAppBanner with:', bannerPayload);
        
        // Use setTimeout to ensure this runs after the current execution context
        setTimeout(() => {
          console.log('[FCM][FG][DEBUG] Executing delayed showInAppBanner emit');
          DeviceEventEmitter.emit('showInAppBanner', bannerPayload);
        }, 0);
      }
    } catch (error) {
      console.error('[FCM][FG][ERROR] Error processing foreground message:', error);
    }
  });

  // Background message handling is already set up at the module level
  // No need to set it up again here
  console.log('[FCM][DEBUG] Background message handler already configured at module level');

  return unsubscribe;
}
