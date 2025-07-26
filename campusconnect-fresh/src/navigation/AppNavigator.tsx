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
// import WhoLikedYouScreen from '../screens/WhoLikedYouScreen'; // Uncomment if using stack navigation

export type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  Profile: undefined; // ✅ Add route name for profile screen
  SwipeScreen: undefined;
  Tabs: undefined; 
  // Chat: undefined; Matches: undefined;
  AdminTools: undefined;
  // WhoLikedYou: undefined; // Uncomment if using stack navigation
  UserProfileDetail: { userId: number; username?: string };
  Chat: { userId: number; username?: string; photo?: string | null };
  ChatRoom: { matchId: number; userId: number; username?: string; photo?: string | null };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  return (
    <Stack.Navigator initialRouteName="Login">
      <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: true }} />
      <Stack.Screen name="Signup" component={SignupScreen} options={{ headerShown: true }} />
      <Stack.Screen name="Profile" component={YourProfileScreen} options={{ headerShown: true, title: "Your Profile" }} />
      <Stack.Screen name="SwipeScreen" component={SwipeScreen} /> 
      <Stack.Screen name="Tabs" component={BottomTabNavigator} options={{ headerShown: false }} />
      <Stack.Screen name="UserProfileDetail" component={UserProfileDetailScreen} options={{ title: 'User Profile' }} />

      <Stack.Screen name="Chat" component={require('../screens/ChatScreen').default} options={{ title: 'Chat' }} />
      <Stack.Screen name="ChatRoom" component={require('../screens/ChatRoomScreen').default} options={{ title: 'Chat Room' }} />
      {/* <Stack.Screen name="WhoLikedYou" component={WhoLikedYouScreen} options={{ title: "Who Liked You" }} /> */}
       {/* ✅ Only show AdminTools in dev */}
      {__DEV__ && (
        <Stack.Screen
          name="AdminTools"
          component={AdminToolsScreen}
          options={{ title: "Admin Tools" }}
        />
      )}


    </Stack.Navigator>
  );
}
