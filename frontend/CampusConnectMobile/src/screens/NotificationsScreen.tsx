import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, RefreshControl, TouchableOpacity, DeviceEventEmitter } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useNotifications } from '../context/NotificationsContext';

const NotificationsScreen = () => {
  const { notifications, unreadCount, fetchNotifications, markAsRead } = useNotifications();
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [loading, setLoading] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);

  useEffect(() => {
    setLoading(true);
    fetchNotifications().finally(() => setLoading(false));
    
    // Listen for refresh notifications event
    const refreshListener = DeviceEventEmitter.addListener('refreshNotifications', () => {
      console.log('[NotificationsScreen] refreshNotifications event received');
      fetchNotifications();
    });
    
    return () => {
      refreshListener.remove();
    };
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchNotifications().finally(() => setRefreshing(false));
  };

  const handleNotificationPress = (item: any) => {
    markAsRead(item.id);
    // If notification is "Someone liked you" and contains a user id, navigate to WhoLikedYou
    const match = item.message.match(/liked you.*user_id=(\d+)/);
    if (match) {
      const userId = parseInt(match[1], 10);
      navigation.navigate('WhoLikedYou', { highlightUserId: userId });
    }
  };

  const themedStyles = theme === 'dark' ? stylesDark : styles;

  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.title}>Notifications</Text>
      {loading ? (
        <ActivityIndicator size="large" />
      ) : notifications.length === 0 ? (
        <Text style={themedStyles.message}>You have no notifications yet.</Text>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id?.toString() || Math.random().toString()}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[themedStyles.notificationItem, !item.is_read && themedStyles.unreadNotification]}
              onPress={() => handleNotificationPress(item)}
              activeOpacity={0.7}
            >
              <Text style={themedStyles.notificationText}>{item.message}</Text>
              <Text style={themedStyles.notificationTime}>
                {new Date(item.created_at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </Text>
              {!item.is_read && <View style={themedStyles.unreadDot} />}
            </TouchableOpacity>
          )}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', padding: 16 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 16 },
  message: { fontSize: 16, color: '#6b7280', textAlign: 'center', marginTop: 32 },
  notificationItem: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#eee', position: 'relative' },
  notificationText: { fontSize: 16, color: '#1f2937' },
  notificationTime: { fontSize: 12, color: '#9ca3af', marginTop: 4 },
  unreadNotification: { backgroundColor: '#fef3c7' },
  unreadDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ef4444', position: 'absolute', right: 16, top: 24 },
});
const stylesDark = StyleSheet.create({
  ...styles,
  container: { ...styles.container, backgroundColor: '#18181b' },
  title: { ...styles.title, color: '#f3f4f6' },
  message: { ...styles.message, color: '#a1a1aa' },
  notificationItem: { ...styles.notificationItem, borderBottomColor: '#23232b' },
  notificationText: { ...styles.notificationText, color: '#f3f4f6' },
  notificationTime: { ...styles.notificationTime, color: '#a1a1aa' },
  unreadNotification: { backgroundColor: '#23232b' },
});

export default NotificationsScreen;