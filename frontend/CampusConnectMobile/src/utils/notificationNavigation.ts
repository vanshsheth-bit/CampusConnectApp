import { EventType } from '@notifee/react-native';
import { DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { webSocketPool } from '../services/WebSocketPool';

// Robustly get current user id from AsyncStorage (used for notification navigation)
async function getCurrentUserId(): Promise<string | number | null> {
  try {
    const id = await AsyncStorage.getItem('user_id');
    return id ? Number(id) : null;
  } catch (err) {
    console.warn('[notificationNavigation] Failed to get current user id from AsyncStorage:', err);
    return null;
  }
}

// This is a reference to the root navigation object
// It will be set by App.tsx
let navigationRef: any = null;

/**
 * Set the navigation reference for use in deep linking
 * @param ref The navigation reference from App.tsx
 */
export function setNavigationRef(ref: any) {
  navigationRef = ref;
}

/**
 * Handle notification press events and navigate to the appropriate screen
 * @param event The notification event from Notifee
 */
export function handleNotificationPress(event: any) {
  // --- DEBUG LOGGING ---
  if (__DEV__) {
    console.log('[NOTIF] Handling notification press');
    console.log('[NotificationNavigation] Handling notification press');
  }
  
  // Extract type and detail from the event object
  const type = event.type;
  const detail = event.detail;
  
  // Only handle press events
  if (type !== EventType.PRESS) {
    return;
  }

  try {
    // Extract data from the notification
    const data = detail.notification?.data || {};
    if (__DEV__) {
      console.log('[NOTIF] tapped payload (omitted)');
      console.log('[NotificationNavigation] Notification data (omitted)');
    }
    
    // Extract relevant fields for navigation
    const { type: notificationType, matchId, userId } = data;
    
    // Ensure navigation ref is ready
    if (!navigationRef || !navigationRef.isReady()) {
      console.log('[NotificationNavigation] Navigation ref not ready, storing intent for later');
      // Store the navigation intent for when the app is ready
      DeviceEventEmitter.emit('pendingNotificationNavigation', { notificationType, matchId, userId });
      return;
    }
    
    // Navigate based on notification type
    if (
      notificationType === 'like' ||
      data.title?.toLowerCase().includes('liked you') ||
      notificationType === 'unlock' ||
      notificationType === 'hint_reveal' ||
      notificationType === 'half_reveal'
    ) {
      if (__DEV__) console.log('[NotificationNavigation] Navigating to WhoLikedYou screen');
      // If we have a specific user ID, highlight that user
      if (userId) {
        navigationRef.navigate('WhoLikedYou', { highlightUserId: Number(userId) });
      } else {
        navigationRef.navigate('WhoLikedYou');
      }
    } else if (notificationType === 'chat_message' || matchId || userId) {
      // Robustly extract matchId and userId from all possible casings
      const resolvedMatchId = data.matchId || data.matchid || data.match_id;
      // Robustly determine chat partner's ID (prefer explicit userId, never own ID)
      const partnerId = data.userId || data.user_id || data.partner_id || data.sender_id || data.senderId || data.id;
      if (__DEV__) console.log('[NOTIF] extracted partnerId');
      const matchIdRaw = data.matchId || data.matchid || data.match_id;
      // Get current user ID asynchronously, then decide chat partner
      (async () => {
        const currentUserId = await getCurrentUserId();
        if (__DEV__) {
          console.log('[NOTIF] currentUserId (from auth)');
          console.log('[NotificationNavigation][DEBUG] Resolved params for ChatRoom navigation');
        }
        let chatPartnerId = null;
        if (partnerId && String(partnerId) !== String(currentUserId)) {
          chatPartnerId = partnerId;
        }
        if (__DEV__) console.log('[NotificationNavigation][DEBUG] Decided chatPartnerId');
        if (matchIdRaw && chatPartnerId) {
          const username = data.sender_username || data.title || 'Chat';
          const photo = data.sender_photo || null;
          try { await webSocketPool.preconnect(Number(matchIdRaw)); } catch {}
          navigationRef.navigate('ChatRoom', {
            matchId: Number(matchIdRaw),
            userId: Number(chatPartnerId),
            username,
            photo,
            fromNotification: true
          });
        } else if (userId) {
          // If we only have userId but no matchId, navigate to user profile
          navigationRef.navigate('UserProfileDetail', { userId: Number(userId) });
        }
      })();
    } else {
      // Default to notifications screen if we can't determine the type
      if (__DEV__) console.log('[NotificationNavigation] Navigating to Notifications screen (default)');
      navigationRef.navigate('Notifications');
    }
  } catch (error) {
    if (__DEV__) console.error('[NotificationNavigation] Error handling notification press:', error);
  }
}

/**
 * Process any pending notification navigation
 * This is called when the app is ready to navigate
 */
export function processPendingNotificationNavigation() {
  if (__DEV__) console.log('[NotificationNavigation] Checking for pending notification navigation');
  
  // Listen for the one-time event with the pending navigation
  const subscription = DeviceEventEmitter.addListener(
    'pendingNotificationNavigation', 
    async (data) => {
      if (__DEV__) console.log('[NotificationNavigation] Processing pending navigation');
      
      // Clean up the listener
      subscription.remove();
      
      // Only proceed if navigation ref is ready
      if (!navigationRef || !navigationRef.isReady()) {
        if (__DEV__) console.log('[NotificationNavigation] Navigation ref still not ready');
        return;
      }
      
      const { notificationType, matchId, userId } = data;
      
      // Navigate based on notification type
      if (
        notificationType === 'like' ||
        data.title?.toLowerCase().includes('liked you') ||
        notificationType === 'unlock' ||
        notificationType === 'hint_reveal' ||
        notificationType === 'half_reveal'
      ) {
        if (userId) {
          navigationRef.navigate('WhoLikedYou', { highlightUserId: Number(userId) });
        } else {
          navigationRef.navigate('WhoLikedYou');
        }
      } else if (notificationType === 'match') {
        // Match notification: navigate to ChatRoom
        const matchIdRaw = data.matchId || data.matchid || data.match_id;
        const userIdRaw = data.userId || data.userid || data.user_id;
        const username = data.sender_username || data.title || 'Match';
        const photo = data.sender_photo || data.photo || null;
        if (matchIdRaw && userIdRaw) {
          try { await webSocketPool.preconnect(Number(matchIdRaw)); } catch {}
          navigationRef.navigate('ChatRoom', {
            matchId: Number(matchIdRaw),
            userId: Number(userIdRaw),
            username,
            photo
          });
        } else {
          navigationRef.navigate('Notifications');
        }
      } else if (notificationType === 'chat_message' || matchId || userId) {
        if (matchId && userId) {
          // Extract username and photo if available
          const username = data.sender_username || data.title || 'Chat';
          const photo = data.sender_photo || null;
          try { await webSocketPool.preconnect(Number(matchId)); } catch {}
          navigationRef.navigate('ChatRoom', { 
            matchId: Number(matchId), 
            userId: Number(userId),
            username,
            photo
          });
        } else if (userId) {
          // If we only have userId but no matchId, navigate to user profile
          navigationRef.navigate('UserProfileDetail', { userId: Number(userId) });
        }
      } else {
        navigationRef.navigate('Notifications');
      }
    }
  );
}