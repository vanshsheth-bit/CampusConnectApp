import React, { useEffect } from 'react';
import { Animated, TouchableOpacity, StyleSheet, Text, View, Dimensions, Image } from 'react-native';

const SCREEN_WIDTH = Dimensions.get('window').width;

interface Props {
  visible: boolean;
  title: string;
  message: string;
  onPress: () => void;
  onHide: () => void;
  photo?: string | null;
}

const InAppNotificationBanner: React.FC<Props> = ({ visible, title, message, photo, onPress, onHide }) => {
  React.useEffect(() => {
    console.log('[InAppNotificationBanner][DEBUG] Rendered with props:', { visible, title, message });
    if (visible) {
      console.log('[InAppNotificationBanner][DEBUG] Banner should be visible now');
      // Force a re-render to ensure the animation starts
      requestAnimationFrame(() => {
        console.log('[InAppNotificationBanner][DEBUG] Forcing animation frame for visibility');
      });
    } else {
      console.log('[InAppNotificationBanner][DEBUG] Banner is hidden');
    }
  }, [visible, title, message]);
  const translateY = React.useRef(new Animated.Value(-100)).current;
  useEffect(() => {
    if (visible) {
      console.log('[InAppNotificationBanner][DEBUG] Starting show animation');
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
      }).start(({finished}) => {
        console.log('[InAppNotificationBanner][DEBUG] Show animation finished:', finished);
      });
      
      // Auto-hide after 3.5s
      console.log('[InAppNotificationBanner][DEBUG] Setting auto-hide timer for 3.5s');
      const timer = setTimeout(() => {
        console.log('[InAppNotificationBanner][DEBUG] Auto-hide timer triggered');
        Animated.timing(translateY, {
          toValue: -100,
          duration: 300,
          useNativeDriver: true,
        }).start(({finished}) => {
          console.log('[InAppNotificationBanner][DEBUG] Hide animation finished:', finished);
          onHide();
        });
      }, 3500);
      
      return () => {
        console.log('[InAppNotificationBanner][DEBUG] Clearing auto-hide timer');
        clearTimeout(timer);
      };
    } else {
      console.log('[InAppNotificationBanner][DEBUG] Starting hide animation');
      Animated.timing(translateY, {
        toValue: -100,
        duration: 250,
        useNativeDriver: true,
      }).start(({finished}) => {
        console.log('[InAppNotificationBanner][DEBUG] Hide animation finished:', finished);
      });
    }
  }, [visible]);
  // Only render the component when it's visible or animating
  // Use a ref to track the current value of translateY
  const [currentTranslateY, setCurrentTranslateY] = React.useState(-100);
  
  // Update the current value when translateY changes
  React.useEffect(() => {
    const id = translateY.addListener(({ value }) => {
      setCurrentTranslateY(value);
    });
    return () => translateY.removeListener(id);
  }, [translateY]);
  
  if (!visible && currentTranslateY === -100) {
    return null;
  }
  
  console.log('[InAppNotificationBanner][DEBUG] Rendering banner with translateY:', currentTranslateY);
  return (
    <Animated.View style={[styles.container, { transform: [{ translateY }] }]}> 
      <TouchableOpacity style={styles.touch} activeOpacity={0.85} onPress={onPress}>
        <View style={styles.content}>
          <View style={styles.row}>
            {photo ? (
              <View style={styles.avatarWrapper}>
                <Image source={{ uri: photo }} style={{ width: 40, height: 40, borderRadius: 20 }} />
              </View>
            ) : null}
            <View style={styles.texts}>
              <Text style={styles.title} numberOfLines={1}>{title}</Text>
              <Text style={styles.message} numberOfLines={2}>{message}</Text>
            </View>
          </View>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrapper: {
    marginRight: 12,
  },
  texts: {
    flexShrink: 1,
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
