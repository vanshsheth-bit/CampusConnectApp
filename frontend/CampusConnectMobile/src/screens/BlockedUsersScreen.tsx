import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Image, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { fetchBlockedUsers } from '../utils/api';
import api from '../utils/api';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { DeviceEventEmitter } from 'react-native';

const BlockedUsersScreen: React.FC = () => {
  const [blockedUsers, setBlockedUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [unblocking, setUnblocking] = useState<number | null>(null);
  const navigation = useNavigation();

  useEffect(() => {
    loadBlockedUsers();
  }, []);

  const loadBlockedUsers = async () => {
    setLoading(true);
    try {
      const users = await fetchBlockedUsers();
      setBlockedUsers(users);
    } catch (e) {
      setBlockedUsers([]);
    } finally {
      setLoading(false);
    }
  };

  const handleUnblock = async (userId: number) => {
    setUnblocking(userId);
    try {
      await api.post('/users/unblock/', { blocked_user_id: userId });
      setBlockedUsers((prev) => prev.filter((u) => u.id !== userId));
      Alert.alert('Unblocked', 'User has been unblocked.');
      // Notify other screens to refresh
      DeviceEventEmitter.emit('refreshAfterUnblock');
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', 'Failed to unblock user.');
    } finally {
      setUnblocking(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#ec4899" />
        <Text style={styles.loadingText}>Loading blocked users...</Text>
      </View>
    );
  }

  if (blockedUsers.length === 0) {
    return (
      <View style={styles.centered}>
        <Ionicons name="checkmark-circle-outline" size={48} color="#10b981" style={{ marginBottom: 16 }} />
        <Text style={styles.loadingText}>You have not blocked any users.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Blocked Users</Text>
      <FlatList
        data={blockedUsers}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <View style={styles.userRow}>
            <Image
              source={item.profile_photo ? { uri: item.profile_photo } : require('../assets/placeholder-profile.png')}
              style={styles.avatar}
            />
            <Text style={styles.username}>{item.username}</Text>
            <TouchableOpacity
              style={styles.unblockBtn}
              onPress={() => handleUnblock(item.id)}
              disabled={unblocking === item.id}
            >
              <Text style={styles.unblockText}>{unblocking === item.id ? 'Unblocking...' : 'Unblock'}</Text>
            </TouchableOpacity>
          </View>
        )}
        contentContainerStyle={{ paddingBottom: 32 }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', padding: 20 },
  title: { fontSize: 22, fontWeight: 'bold', color: '#1f2937', marginBottom: 20 },
  userRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  avatar: { width: 44, height: 44, borderRadius: 22, marginRight: 14, backgroundColor: '#f3f4f6' },
  username: { flex: 1, fontSize: 16, color: '#1f2937', fontWeight: '500' },
  unblockBtn: { backgroundColor: '#fbbf24', borderRadius: 16, paddingHorizontal: 18, paddingVertical: 8 },
  unblockText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  loadingText: { marginTop: 16, fontSize: 16, color: '#6b7280', fontWeight: '500' },
});

export default BlockedUsersScreen; 