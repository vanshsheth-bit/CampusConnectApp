import { registerRootComponent } from 'expo';
import notifee, { EventType } from '@notifee/react-native';
import { handleNotificationPress } from './src/utils/notificationNavigation';
import { initializeAdMob } from './src/utils/adMobConfig';

// Register Notifee background event handler at the top level
notifee.onBackgroundEvent(async (event) => {
  console.log('[Notifee][BG] Background event received:', event);
  
  // Handle notification press events for navigation
  if (event.type === EventType.PRESS) {
    console.log('[Notifee][BG] Notification pressed in background');
    // Use the same handler for background and foreground events
    handleNotificationPress(event);
  }
});

// Initialize AdMob SDK
initializeAdMob().then(success => {
  console.log('[AdMob] Initialization completed with status:', success ? 'success' : 'failure');
}).catch(error => {
  console.error('[AdMob] Initialization error:', error);
});

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
