import { registerRootComponent } from 'expo';
import notifee, { EventType } from '@notifee/react-native';
import { handleNotificationPress } from './src/utils/notificationNavigation';

// Silence verbose logs in production builds while keeping warn/error
if (!__DEV__) {
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  console.log = () => {};
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  console.info = () => {};
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  console.debug = () => {};
}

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

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
