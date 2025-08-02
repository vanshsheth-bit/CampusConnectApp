import { registerRootComponent } from 'expo';
import notifee, { EventType } from '@notifee/react-native';
import { AppRegistry } from 'react-native';

// Register Notifee background event handler at the top level
notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type === EventType.ACTION_PRESS) {
    console.log('[Notifee][BG] ACTION_PRESS', detail);
    
    // Handle navigation based on notification data
    if (detail.notification && detail.notification.data) {
      const data = detail.notification.data as any;
      
      // Store navigation data in AsyncStorage to be used when app opens
      const { AsyncStorage } = require('@react-native-async-storage/async-storage');
      await AsyncStorage.setItem('PENDING_NOTIFICATION_ACTION', JSON.stringify({
        timestamp: Date.now(),
        data: data
      }));
      
      // Launch the app if it's not already running
      if (data.type === 'chat_message') {
        // For chat messages, we'll navigate to the chat room when app opens
        AppRegistry.registerComponent('main', () => require('./App').default);
      } else if (data.type === 'like') {
        // For likes, we'll navigate to the who liked you screen when app opens
        AppRegistry.registerComponent('main', () => require('./App').default);
      }
    }
  }
});

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
