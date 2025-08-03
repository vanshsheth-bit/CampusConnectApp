import { registerRootComponent } from 'expo';
import notifee, { EventType } from '@notifee/react-native';

// Register Notifee background event handler at the top level
notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type === EventType.ACTION_PRESS) {
    console.log('[Notifee][BG] ACTION_PRESS', detail);
    // You can add navigation or custom logic here if needed
  }
});

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
