import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from "@react-navigation/native";
import LoginScreen from '../screens/LoginScreen';
import SignupScreen from '../screens/SignupScreen';
import YourProfileScreen from '../screens/YourProfileScreen'; // ✅ Make sure path is correct
import SwipeScreen from "../screens/SwipeScreen"
import AdminToolsScreen from '../screens/AdminToolsScreen';
import BottomTabNavigator from './BottomTabNavigator';
import UserProfileDetailScreen from '../screens/UserProfileDetailScreen';
import SettingsScreen from '../screens/SettingsScreen';
import BlockedUsersScreen from '../screens/BlockedUsersScreen';
import ReferredUsersScreen from '../screens/ReferredUsersScreen';
import PaymentHistoryScreen from '../screens/PaymentHistoryScreen';
import XpHistoryScreen from '../screens/XpHistoryScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import LegalDocScreen from '../screens/LegalDocScreen';
import FaqScreen from '../screens/FaqScreen';

import { useTheme } from '../context/ThemeContext';
// import WhoLikedYouScreen from '../screens/WhoLikedYouScreen'; // Uncomment if using stack navigation

export type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  Profile: undefined; // ✅ Add route name for profile screen
  SwipeScreen: undefined;
  Tabs: undefined; 
  // Chat: undefined; Matches: undefined;
  AdminTools: undefined;
  Settings: undefined;
  // WhoLikedYou: undefined; // Uncomment if using stack navigation
  UserProfileDetail: { userId: number; username?: string };
  Chat: { userId: number; username?: string; photo?: string | null };
  ChatRoom: { matchId: number; userId: number; username?: string; photo?: string | null };
  BlockedUsers: undefined;
  ReferredUsers: { referredUsers: string[] };
  PaymentHistory: undefined;
  XpHistory: undefined;
  Notifications: undefined;
  WhoLikedYou: { highlightUserId?: number };
  LegalDoc: { documentType: 'terms' | 'privacy' | 'guidelines' | 'deletion' };
  Faq: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

type AppNavigatorProps = {
  initialRouteName?: keyof RootStackParamList;
};

export default function AppNavigator({ initialRouteName = 'Login' }: AppNavigatorProps) {
  const { theme } = useTheme();
  const headerCommon = {
    headerStyle: {
      backgroundColor: theme === 'dark' ? '#23232b' : '#fff',
    },
    headerTitleStyle: {
      color: theme === 'dark' ? '#f3f4f6' : '#1f2937',
    },
    headerTintColor: theme === 'dark' ? '#f3f4f6' : '#1f2937',
  };
  return (
    <Stack.Navigator initialRouteName={initialRouteName}>
      <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: true, ...headerCommon }} />
      <Stack.Screen name="Signup" component={SignupScreen} options={{ headerShown: true, ...headerCommon }} />
      <Stack.Screen name="Profile" component={YourProfileScreen} options={{ headerShown: true, title: "Your Profile", ...headerCommon }} />
      <Stack.Screen name="SwipeScreen" component={SwipeScreen} options={headerCommon} />
      <Stack.Screen name="Tabs" component={BottomTabNavigator} options={{ headerShown: false }} />
      <Stack.Screen name="UserProfileDetail" component={UserProfileDetailScreen} options={{ title: 'User Profile', ...headerCommon }} />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings', ...headerCommon }} />
      <Stack.Screen name="BlockedUsers" component={BlockedUsersScreen} options={{ title: 'Blocked Users', ...headerCommon }} />
      <Stack.Screen name="ReferredUsers" component={ReferredUsersScreen} options={{ title: 'Users You Referred', ...headerCommon }} />
      <Stack.Screen name="PaymentHistory" component={PaymentHistoryScreen} options={{ title: 'Payment History', ...headerCommon }} />
      <Stack.Screen name="XpHistory" component={XpHistoryScreen} options={{ title: 'XP History', ...headerCommon }} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications', ...headerCommon }} />
      <Stack.Screen name="Chat" component={require('../screens/ChatScreen').default} options={{ title: 'Chat', ...headerCommon }} />
      <Stack.Screen name="ChatRoom" component={require('../screens/ChatRoomScreen').default} options={{ headerShown: false, title: '' }} />
      <Stack.Screen name="LegalDoc" component={LegalDocScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Faq" component={FaqScreen} options={{ headerShown: false }} />
      
      {/* <Stack.Screen name="WhoLikedYou" component={WhoLikedYouScreen} options={{ title: "Who Liked You", ...headerCommon }} /> */}
       {/* ✅ Only show AdminTools in dev */}
      {__DEV__ && (
        <Stack.Screen
          name="AdminTools"
          component={AdminToolsScreen}
          options={{ title: "Admin Tools", ...headerCommon }}
        />
      )}


    </Stack.Navigator>
  );
}
