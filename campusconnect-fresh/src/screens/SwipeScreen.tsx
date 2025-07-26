import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Animated,
  PanResponder,
  SafeAreaView,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import ProfileCard from "../components/ProfileCard";
import { swipeAPI } from "../utils/swipe-api";
import type { SwipeProfile } from "../types/profile";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { mapSwipeResponseToProfile } from "../utils/swipe-api";
import AsyncStorage from "@react-native-async-storage/async-storage";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

const SwipeScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [currentProfile, setCurrentProfile] = useState<SwipeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [noMoreProfiles, setNoMoreProfiles] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const pan = useRef(new Animated.ValueXY()).current;
  const scale = useRef(new Animated.Value(1)).current;
  const rotate = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    fetchNextProfile();
  }, []);

  const fetchNextProfile = async () => {
    try {
      setLoading(true);
      const response = await swipeAPI.getNextProfile();
      if (response.data && response.data.user_id) {
        setCurrentProfile(mapSwipeResponseToProfile(response.data));
        setNoMoreProfiles(false);
        resetCardAnimation();
      } else {
        setCurrentProfile(null);
        setNoMoreProfiles(true);
      }
    } catch (error) {
      console.error("Error fetching profile:", error);
      Alert.alert("Error", "Failed to load profiles. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const resetCardAnimation = () => {
    pan.setValue({ x: 0, y: 0 });
    scale.setValue(1);
    rotate.setValue(0);
    opacity.setValue(1);
  };

  const submitSwipeAction = async (action: "like" | "pass") => {
    if (!currentProfile) return;
    try {
      await swipeAPI.submitSwipeAction({ profile_id: currentProfile.id, action });
      fetchNextProfile();
    } catch (error) {
      console.error("Error submitting swipe:", error);
      Alert.alert("Error", "Failed to submit action. Please try again.");
      resetCardAnimation();
    }
  };

  const animateSwipe = (direction: "left" | "right", callback: () => void) => {
    const toValue = direction === "left" ? -SCREEN_WIDTH : SCREEN_WIDTH;
    Animated.parallel([
      Animated.timing(pan.x, { toValue, duration: 300, useNativeDriver: false }),
      Animated.timing(rotate, { toValue: direction === "left" ? -0.3 : 0.3, duration: 300, useNativeDriver: false }),
      Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: false }),
    ]).start(callback);
  };

  const handleLike = () => animateSwipe("right", () => submitSwipeAction("like"));
  const handlePass = () => animateSwipe("left", () => submitSwipeAction("pass"));

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await swipeAPI.refreshProfiles();
      await fetchNextProfile();
    } catch (error) {
      console.error("Error refreshing profiles:", error);
      Alert.alert("Error", "Failed to refresh profiles. Please try again.");
    } finally {
      setRefreshing(false);
    }
  };

  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gestureState) =>
      Math.abs(gestureState.dx) > 20 || Math.abs(gestureState.dy) > 20,
    onPanResponderMove: (_, gestureState) => {
      pan.setValue({ x: gestureState.dx, y: gestureState.dy });
      rotate.setValue((gestureState.dx / SCREEN_WIDTH) * 0.4);
      scale.setValue(1 - (Math.abs(gestureState.dx) / SCREEN_WIDTH) * 0.1);
    },
    onPanResponderRelease: (_, gestureState) => {
      const threshold = SCREEN_WIDTH * 0.25;
      if (gestureState.dx > threshold) {
        animateSwipe("right", () => submitSwipeAction("like"));
      } else if (gestureState.dx < -threshold) {
        animateSwipe("left", () => submitSwipeAction("pass"));
      } else {
        Animated.parallel([
          Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }),
          Animated.spring(scale, { toValue: 1, useNativeDriver: false }),
          Animated.spring(rotate, { toValue: 0, useNativeDriver: false }),
        ]).start();
      }
    },
  });

  const cardTransform = {
    transform: [
      { translateX: pan.x },
      { translateY: pan.y },
      { scale },
      {
        rotate: rotate.interpolate({
          inputRange: [-1, 1],
          outputRange: ["-30deg", "30deg"],
        }),
      },
    ],
    opacity,
  };

  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient 
        colors={["#ffffff", "#f8fafc", "#f1f5f9"]} 
        style={styles.gradient}
      >
        {/* Header Section */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Campus Connect</Text>
          <Text style={styles.headerSubtitle}>Swipe to connect with others</Text>
        </View>

        {/* Main Card Container */}
        <View style={styles.cardContainer}>
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#ec4899" />
              <Text style={styles.loadingText}>Finding amazing people...</Text>
            </View>
          ) : noMoreProfiles ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconContainer}>
                <Text style={styles.emptyIcon}>💫</Text>
              </View>
              <Text style={styles.emptyTitle}>No more profiles nearby</Text>
              <Text style={styles.emptySubtitle}>Try refreshing to discover more people!</Text>
              <TouchableOpacity 
                style={styles.refreshButton} 
                onPress={handleRefresh} 
                disabled={refreshing}
              >
                {refreshing ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.refreshButtonText}>Refresh</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : currentProfile ? (
            <Animated.View style={[styles.animatedCard, cardTransform]} {...panResponder.panHandlers}>
              <ProfileCard profile={currentProfile} reveal />
            </Animated.View>
          ) : null}
        </View>


      </LinearGradient>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  gradient: {
    flex: 1,
  },
  header: {
    paddingTop: 40,
    paddingBottom: 20,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: "#6b7280",
    fontWeight: "500",
  },
  cardContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 140, // Increased space for floating bottom nav
    marginTop: -30, // Shift content up more
  },
  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#6b7280",
    fontWeight: "500",
  },
  animatedCard: {
    width: "100%",
    maxWidth: 400,
    height: "85%",
  },
  emptyContainer: {
    alignItems: "center",
    padding: 32,
    backgroundColor: "#ffffff",
    borderRadius: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#fef3c7",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  emptyIcon: {
    fontSize: 40,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 8,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 16,
    color: "#6b7280",
    marginBottom: 24,
    textAlign: "center",
    lineHeight: 22,
  },
  refreshButton: {
    backgroundColor: "#ec4899",
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 25,
    shadowColor: "#ec4899",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  refreshButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },

});

export default SwipeScreen;


