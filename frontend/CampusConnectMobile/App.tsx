import 'react-native-gesture-handler'; // must be at top
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import AppNavigator from './src/navigation/AppNavigator';
import BottomTabNavigator from "./src/navigation/BottomTabNavigator"; // Create this next
import { BlockProvider } from './src/context/BlockContext';
import { ThemeProvider } from './src/context/ThemeContext';
import { NotificationsProvider } from './src/context/NotificationsContext';

export default function App() {
  return (
    <NotificationsProvider>
      <ThemeProvider>
        <BlockProvider>
          <NavigationContainer>
            <AppNavigator />
          </NavigationContainer>
        </BlockProvider>
      </ThemeProvider>
    </NotificationsProvider>
  );
}
