import React, { useEffect } from 'react';
import { Animated, TouchableOpacity, StyleSheet, Text, View, Dimensions } from 'react-native';

const SCREEN_WIDTH = Dimensions.get('window').width;

interface Props {
  visible: boolean;
  title: string;
  message: string;
  onPress: () => void;
  onHide: () => void;
}

const InAppNotificationBanner: React.FC<Props> = ({ visible, title, message, onPress, onHide }) => {
  React.useEffect(() => {
    console.log('[InAppNotificationBanner] Rendered with props:', { visible, title, message });
  }, [visible, title, message]);
  
  const translateY = React.useRef(new Animated.Value(-100)).current;
  
  // Reset animation value when component mounts
  React.useEffect(() => {
    translateY.setValue(-100);
  }, []);
  
  useEffect(() => {
    console.log('[InAppNotificationBanner] Visibility changed:', visible);
    if (visible) {
      // Reset position before animating in
      translateY.setValue(-100);
      
      // Animate in
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        friction: 8,
        tension: 50
      }).start();
      
      // Auto-hide after 3.5s
      const timer = setTimeout(() => {
        Animated.timing(translateY, {
          toValue: -100,
          duration: 300,
          useNativeDriver: true,
        }).start(() => {
          console.log('[InAppNotificationBanner] Auto-hiding banner');
          onHide();
        });
      }, 3500);
      
      return () => clearTimeout(timer);
    } else {
      // Animate out
      Animated.timing(translateY, {
        toValue: -100,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, onHide]);
  return (
    <Animated.View style={[styles.container, { transform: [{ translateY }], opacity: visible ? 1 : 0 }] }>
      <TouchableOpacity style={styles.touch} activeOpacity={0.85} onPress={onPress}>
        <View style={styles.content}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <Text style={styles.message} numberOfLines={2}>{message}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 20,
    width: SCREEN_WIDTH,
    paddingHorizontal: 0,
    alignItems: 'center',
  },
  touch: {
    backgroundColor: '#fff',
    borderRadius: 14,
    marginTop: 36,
    marginHorizontal: 10,
    paddingVertical: 12,
    paddingHorizontal: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.13,
    shadowRadius: 8,
    elevation: 6,
    minWidth: SCREEN_WIDTH - 32,
    maxWidth: SCREEN_WIDTH - 12,
  },
  content: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  title: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#a21caf',
    marginBottom: 2,
  },
  message: {
    fontSize: 15,
    color: '#18181b',
    fontWeight: '500',
  },
});

export default InAppNotificationBanner;
