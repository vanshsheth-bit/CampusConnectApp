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
  console.log('[FCM][BG][DEBUG] Background message received:', remoteMessage);
  
  if (remoteMessage && (remoteMessage.notification || remoteMessage.data)) {
    let channelId = 'default';
    if (Platform.OS === 'android') {
      channelId = await notifee.createChannel({
        id: 'default',
        name: 'Default',
        importance: AndroidImportance.HIGH,
      });
    }
    
    // Extract data for notification
    const { matchId, userId, sender_username, body, title, message, type, media_type } = remoteMessage.data || {};
    
    // Prepare notification data for deep linking
    const notificationData = {
      ...remoteMessage.data,
      // Ensure these fields are present for navigation
      type: type || (message ? 'chat_message' : (typeof title === 'string' && title.includes('liked you')) ? 'like' : 'other'),
      matchId: matchId || undefined,
      userId: userId || undefined
    };
    
    // Customize notification title and body based on type
    // Prefer data.title and data.body for chat_message (WhatsApp-like)
    let notificationTitle = (remoteMessage.data?.type === 'chat_message' && remoteMessage.data?.sender_username)
      ? remoteMessage.data.sender_username
      : (remoteMessage.data?.title || remoteMessage.notification?.title || title || '');
    let notificationBody = (remoteMessage.data?.type === 'chat_message' && remoteMessage.data?.body)
      ? remoteMessage.data.body
      : (remoteMessage.data?.body || remoteMessage.notification?.body || body || message || '');
    
    // For chat messages with media, customize the preview text
    if (type === 'chat_message' && media_type) {
      if (media_type === 'image') {
        notificationBody = '📷 Photo';
      } else if (media_type === 'video') {
        notificationBody = '🎥 Video';
      } else if (media_type === 'file') {
        notificationBody = '📎 File';
      }
    }
    
    // For like notifications, customize if needed
    if (type === 'like' && sender_username && !notificationTitle) {
      notificationTitle = `${sender_username} liked you!`;
      if (!notificationBody) {
        notificationBody = 'Open to see more';
      }
    }
    
    await notifee.displayNotification({
      title: typeof notificationTitle === 'string' ? notificationTitle : String(notificationTitle || ''),
      body: typeof notificationBody === 'string' ? notificationBody : String(notificationBody || ''),
      android: {
        channelId,
        pressAction: { id: 'default' },
        importance: AndroidImportance.HIGH,
      },
      data: {
        type: typeof notificationData.type === 'string' ? notificationData.type : String(notificationData.type || ''),
        matchId: notificationData.matchId ? String(notificationData.matchId) : '',
        userId: notificationData.userId ? String(notificationData.userId) : '',
        ...remoteMessage.data
      },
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
            // Ensure we always have a proper preview for media messages
            const preview = 
              media_type === 'image'
                ? '📷 Photo'
                : media_type === 'video'
                  ? '🎥 Video'
                  : media_type === 'file'
                    ? '📎 File'
                    : (typeof message === 'string' && message.trim() ? message.trim() : 
                       (typeof body === 'string' && body.trim() ? body.trim() : 'New message'));
            
            // Ensure we always have the sender's name
            const senderName = typeof sender_username === 'string' && sender_username.trim() 
              ? sender_username.trim() 
              : (typeof title === 'string' && title.trim() ? title.trim() : 'New Message');
              
            bannerPayload = {
              title: senderName,
              message: preview,
              matchId: matchId ? Number(matchId) : undefined,
              userId: userId ? Number(userId) : undefined,
              type: 'chat_message' // Add type for deep linking
            };
          } else if (type === 'like') {
            bannerPayload = {
              title: sender_username ? `${sender_username} liked you!` : 'Someone liked you!',
              message: 'Open the app to see more.',
              userId: userId ? Number(userId) : undefined, // Add userId for deep linking to WhoLikedYou
              type: 'like' // Add type for deep linking
            };
          } else {
            // Fallback for other notification types
            const preview = 
              typeof message === 'string' && message.trim()
                ? message.trim()
                : (typeof body === 'string' && body.trim() ? body.trim() : 'New message');
            bannerPayload = {
              title: title || sender_username || 'Notification',
              message: preview,
              matchId: matchId ? Number(matchId) : undefined,
              userId: userId ? Number(userId) : undefined,
              type: type || 'other' // Add type for deep linking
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
