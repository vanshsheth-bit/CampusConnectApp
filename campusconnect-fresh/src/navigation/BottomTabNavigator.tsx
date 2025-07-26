// src/navigation/BottomTabNavigator.tsx

import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import SwipeScreen from "../screens/SwipeScreen";
import MatchesScreen from "../screens/MatchesScreen";
import ChatScreen from "../screens/ChatScreen";
import YourProfileScreen from "../screens/YourProfileScreen";
import WhoLikedYouScreen from "../screens/WhoLikedYouScreen";

import Ionicons from "react-native-vector-icons/Ionicons";

const Tab = createBottomTabNavigator();

const BottomTabNavigator = () => {
  return (
    <Tab.Navigator
      initialRouteName="Home"
        screenOptions={({ route }: { route: { name: string } }) => ({
        headerShown: false,
        tabBarIcon: ({ color, size }: { color: string; size: number }) => {
          let iconName = "home";

          if (route.name === "Home") iconName = "home";
          else if (route.name === "Matches") iconName = "heart";
          else if (route.name === "Chat") iconName = "chatbubble";
          else if (route.name === "Profile") iconName = "person";
          else if (route.name === "WhoLikedYou") iconName = "eye";

          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: "#FF3366",
        tabBarInactiveTintColor: "#9ca3af",
        tabBarStyle: { 
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          paddingBottom: 20, // Space above mobile navigation
          height: 80,
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.1,
          shadowRadius: 4,
          elevation: 0,
        },
        tabBarLabelStyle: { fontSize: 12 },
      })}
    >
      <Tab.Screen name="Home" component={SwipeScreen} />
      <Tab.Screen name="Chat" component={ChatScreen} />
      <Tab.Screen name="WhoLikedYou" component={WhoLikedYouScreen} options={{ title: "Who Liked You" }} />
      <Tab.Screen name="Profile" component={YourProfileScreen} />
    </Tab.Navigator>
  );
};

export default BottomTabNavigator;
