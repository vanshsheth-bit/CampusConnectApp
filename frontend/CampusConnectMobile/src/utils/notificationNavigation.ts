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

// Store pending notification navigation data to survive cold start races
// We avoid relying on DeviceEventEmitter before listeners are attached.
let pendingNotificationData: any | null = null;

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
      // Store the navigation intent locally to be processed when nav is ready
      pendingNotificationData = { notificationType, matchId, userId, raw: data };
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
      // Robustly extract matchId and ids from all possible casings
      const matchIdRaw = data.matchId || data.matchid || data.match_id;
      const userIdRaw = data.userId || data.user_id || data.userid || data.userID;
      const senderIdRaw = data.sender_id || data.senderId;
      const partnerCandidate = userIdRaw ?? data.partner_id ?? senderIdRaw ?? data.id;
      if (__DEV__) console.log('[NotificationNavigation][DEBUG] Raw ids:', { matchIdRaw, userIdRaw, senderIdRaw, partnerCandidate });
      // Decide chat partner never equal to current user
      (async () => {
        const currentUserId = await getCurrentUserId();
        let chatPartnerId: any = partnerCandidate;
        if (currentUserId && chatPartnerId && String(chatPartnerId) === String(currentUserId)) {
          // Prefer senderId as the other user if userId points to self
          if (senderIdRaw && String(senderIdRaw) !== String(currentUserId)) {
            chatPartnerId = senderIdRaw;
          } else {
            // As a last resort, null it so we don't navigate with self
            chatPartnerId = null;
          }
        }
        if (__DEV__) console.log('[NotificationNavigation][DEBUG] Decided chatPartnerId:', chatPartnerId, 'currentUserId:', currentUserId);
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
        } else if (userIdRaw) {
          // If we only have userId but no matchId, navigate to user profile
          navigationRef.navigate('UserProfileDetail', { userId: Number(userIdRaw) });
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

  // Only proceed if navigation is ready
  if (!navigationRef || !navigationRef.isReady()) {
    if (__DEV__) console.log('[NotificationNavigation] Navigation ref not ready when processing pending');
    return;
  }

  const data = pendingNotificationData?.raw || pendingNotificationData;
  if (!pendingNotificationData || !data) {
    if (__DEV__) console.log('[NotificationNavigation] No pending notification navigation');
    return;
  }

  if (__DEV__) console.log('[NotificationNavigation] Processing pending navigation');

  const { notificationType } = pendingNotificationData;
  // Clear pending before navigating to avoid re-entry
  pendingNotificationData = null;

  // Navigate based on notification type
  if (
    notificationType === 'like' ||
    data.title?.toLowerCase?.().includes('liked you') ||
    notificationType === 'unlock' ||
    notificationType === 'hint_reveal' ||
    notificationType === 'half_reveal'
  ) {
    // Derive highlight user id from raw payload now
    const highlightUserRaw = data.userId || data.user_id || data.userid || data.userID;
    if (highlightUserRaw) {
      navigationRef.navigate('WhoLikedYou', { highlightUserId: Number(highlightUserRaw) });
    } else {
      navigationRef.navigate('WhoLikedYou');
    }
  } else if (notificationType === 'match') {
    // Match notification: navigate to ChatRoom
    (async () => {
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
    })();
  } else if (notificationType === 'chat_message' || data.matchId || data.match_id || data.userId || data.user_id) {
    (async () => {
      // Robustly normalize identifiers from RAW payload now (cold start safe)
      const matchIdRaw = data.matchId || data.matchid || data.match_id;
      const userIdRaw = data.userId || data.user_id || data.userid || data.userID;
      const senderIdRaw = data.sender_id || data.senderId;
      let partnerCandidate: any = userIdRaw ?? data.partner_id ?? senderIdRaw ?? data.id;

      // Never navigate with current user's own ID
      const currentUserId = await getCurrentUserId();
      if (currentUserId && partnerCandidate && String(partnerCandidate) === String(currentUserId)) {
        if (senderIdRaw && String(senderIdRaw) !== String(currentUserId)) {
          partnerCandidate = senderIdRaw;
        } else {
          partnerCandidate = null;
        }
      }

      const username = data.sender_username || data.title || 'Chat';
      const photo = data.sender_photo || data.photo || null;

      if (matchIdRaw && partnerCandidate) {
        try { await webSocketPool.preconnect(Number(matchIdRaw)); } catch {}
        navigationRef.navigate('ChatRoom', {
          matchId: Number(matchIdRaw),
          userId: Number(partnerCandidate),
          username,
          photo,
          fromNotification: true
        });
      } else if (partnerCandidate) {
        // If we only have userId but no matchId, go to profile
        navigationRef.navigate('UserProfileDetail', { userId: Number(partnerCandidate) });
      } else {
        navigationRef.navigate('Notifications');
      }
    })();
  } else {
    navigationRef.navigate('Notifications');
  }
}