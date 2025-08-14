import api from './api';

/**
 * Save or update the FCM token for the current user in the backend.
 * @param {string} fcmToken - The FCM device token
 * @returns {Promise<boolean>} - True if successful, false otherwise
 */
/**
 * Remove the current user's FCM token from the backend (for logout/account delete).
 * @returns {Promise<boolean>} - True if successful, false otherwise
 */
export async function removeFcmTokenFromBackend(): Promise<boolean> {
  try {
    await api.delete('/users/fcm-token/');
    return true;
  } catch (err) {
    console.error('[FCM] Failed to remove FCM token from backend:', err);
    return false;
  }
}

export async function saveFcmTokenToBackend(fcmToken: string): Promise<boolean> {
  try {
    await api.post('/users/fcm-token/', { fcm_token: fcmToken });
    return true;
  } catch (err) {
    console.error('[FCM] Failed to save FCM token to backend:', err);
    return false;
  }
}
