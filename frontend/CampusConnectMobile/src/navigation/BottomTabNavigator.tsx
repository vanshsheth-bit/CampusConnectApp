// src/navigation/BottomTabNavigator.tsx

import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import SwipeScreen from "../screens/SwipeScreen";
import MatchesScreen from "../screens/MatchesScreen";
import ChatScreen from "../screens/ChatScreen";
import YourProfileScreen from "../screens/YourProfileScreen";
import WhoLikedYouScreen from "../screens/WhoLikedYouScreen";
import XPScreen from "../screens/XPScreen";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationsContext';
import { View, StyleSheet, Platform, Text } from 'react-native';

// Define the type for the tab navigator's param list
type TabParamList = {
  Home: undefined;
  Chat: undefined;
  WhoLikedYou: undefined;
  XP: undefined;
  Profile: undefined;
  Matches: undefined; // Included but commented out in the navigator
};

const Tab = createBottomTabNavigator<TabParamList>();

const ORANGE = '#FF6B00';

const tabBarBgGradient = [
  { color: '#fff', offset: '0%' },
  { color: '#fce7f3', offset: '100%' }
];

const CustomTabBarBackground = () => (
  <View style={styles.tabBarBg} />
);

const BottomTabNavigator = () => {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { unreadChatUsersCount, unreadLikedByCount } = useNotifications();
  
  // Custom tab bar icon with badge
  const renderTabBarIcon = (route: {name: keyof TabParamList}, { focused, color, size }: {focused: boolean, color: string, size: number}) => {
    let iconName = "home-outline";
    if (route.name === "Home") iconName = "home";
    else if (route.name === "Chat") iconName = "chatbubble-ellipses-outline";
    else if (route.name === "Profile") iconName = "person-outline";
    else if (route.name === "WhoLikedYou") iconName = "eye-outline";
    else if (route.name === "XP") iconName = "star-outline";
    
    return (
      <View style={{ width: 24, height: 24, alignItems: 'center' }}>
        <Ionicons name={iconName} size={size} color={focused ? '#a21caf' : color} />
        {route.name === "Chat" && unreadChatUsersCount > 0 && (
          <View style={{
            position: 'absolute',
            right: -6,
            top: -5,
            backgroundColor: '#ef4444',
            borderRadius: 10,
            width: unreadChatUsersCount > 9 ? 20 : 16,
            height: 16,
            justifyContent: 'center',
            alignItems: 'center',
            borderWidth: 1.5,
            borderColor: theme === 'dark' ? '#23232b' : '#fff',
          }}>
            <Text style={{
              color: '#fff',
              fontSize: 10,
              fontWeight: 'bold',
            }}>
              {unreadChatUsersCount > 9 ? '9+' : unreadChatUsersCount}
            </Text>
          </View>
        )}
        {route.name === "WhoLikedYou" && unreadLikedByCount > 0 && (
          <View style={{
            position: 'absolute',
            right: -6,
            top: -5,
            backgroundColor: '#ef4444',
            borderRadius: 10,
            width: unreadLikedByCount > 9 ? 20 : 16,
            height: 16,
            justifyContent: 'center',
            alignItems: 'center',
            borderWidth: 1.5,
            borderColor: theme === 'dark' ? '#23232b' : '#fff',
          }}>
            <Text style={{
              color: '#fff',
              fontSize: 10,
              fontWeight: 'bold',
            }}>
              {unreadLikedByCount > 9 ? '9+' : unreadLikedByCount}
            </Text>
          </View>
        )}
      </View>
    );
  };
  
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={({ route }: {route: {name: keyof TabParamList}}) => ({
        headerShown: false,
        tabBarIcon: (props) => renderTabBarIcon(route, props),
        tabBarActiveTintColor: '#a21caf',
        tabBarInactiveTintColor: theme === 'dark' ? '#a1a1aa' : '#9ca3af',
        tabBarStyle: [
          styles.tabBar,
          {
            backgroundColor: theme === 'dark' ? '#23232b' : '#fff',
            borderTopWidth: 0,
            height: Platform.OS === 'ios' ? 60 + insets.bottom : 50 + insets.bottom, // default or slightly reduced height
            shadowColor: '#a21caf',
            shadowOpacity: 0.10,
            shadowOffset: { width: 0, height: -2 },
            shadowRadius: 12,
            elevation: 16,
            paddingBottom: 0,
            bottom: -1, // shift tab bar downward, closer to screen edge
          }
        ],
        tabBarLabelStyle: {
          fontSize: 12,
          marginTop: 0,
          marginBottom: 4,
          fontWeight: '700',
        },
        tabBarShowLabel: true,
        tabBarBackground: () => <CustomTabBarBackground />,
      })}
    >
      <Tab.Screen name="Home" component={SwipeScreen} options={{ tabBarLabel: "Home" }} />
      {/* <Tab.Screen name="Matches" component={MatchesScreen} options={{ tabBarLabel: "Matches" }} /> */}
      <Tab.Screen name="Chat" component={ChatScreen} options={{ tabBarLabel: "Chat" }} />
      <Tab.Screen name="WhoLikedYou" component={WhoLikedYouScreen} options={{ tabBarLabel: "Liked by" }} />
      <Tab.Screen name="XP" component={XPScreen} options={{ tabBarLabel: "XP" }} />
      <Tab.Screen name="Profile" component={YourProfileScreen} options={{ tabBarLabel: "Profile" }} />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  tabBarBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'linear-gradient(135deg, #fff 0%, #fce7f3 100%)',
    opacity: 0.98,
  },
});

export default BottomTabNavigator;
