import messaging from '@react-native-firebase/messaging';
import { Platform, Alert } from 'react-native';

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
  const unsubscribe = messaging().onMessage(onMessage);

  // Background & quit state handled via setBackgroundMessageHandler
  messaging().setBackgroundMessageHandler(async remoteMessage => {
    // You can handle background notification logic here
  });

  return unsubscribe;
}
