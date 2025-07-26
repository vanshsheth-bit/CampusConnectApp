// ChatScreen.tsx
import React, { useEffect, useState } from "react";
import { View, Text, Image, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, Alert } from "react-native";
import api from "../utils/api";
import { getProfileImageSource } from '../utils/imageUtils';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';

const ChatScreen = () => {
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  useEffect(() => {
    fetchMatches();
  }, []);

  const fetchMatches = async () => {
    setLoading(true);
    try {
      const res = await api.get("/matching/matches/");
      setMatches(res.data.matches || []);
    } catch (err) {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  };

  const renderItem = ({ item }: { item: any }) => {
    console.log('ChatScreen match item:', item);
    if (!item.match_id) {
      Alert.alert('Error', 'This match does not have a valid match_id. Cannot open chat.');
      return null;
    }
    return (
      <TouchableOpacity
        style={styles.matchCard}
        onPress={() => navigation.navigate('ChatRoom', {
          matchId: item.match_id,
          userId: item.user_id,
          username: item.name,
          photo: item.photo
        })}
        activeOpacity={0.85}
      >
        <Image
          source={getProfileImageSource(item.photo) || require("../assets/placeholder-profile.png")}
          style={styles.avatar}
        />
        <Text style={styles.username}>{item.name || item.name_hint || "Unknown"}</Text>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#ec4899" />
        <Text style={styles.loadingText}>Loading matches...</Text>
      </View>
    );
  }

  if (!matches.length) {
    return (
      <View style={styles.centered}>
        <Image source={require('../assets/placeholder-profile.png')} style={styles.emptyIcon} />
        <Text style={styles.emptyText}>No matches yet. Start swiping to connect!</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={matches}
      keyExtractor={(item) => item.user_id?.toString() || item.name}
      renderItem={renderItem}
      contentContainerStyle={[styles.list, { marginTop: 48 }]}
      showsVerticalScrollIndicator={false}
    />
  );
};

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: '#f8fafc' },
  loadingText: { marginTop: 16, fontSize: 16, color: "#6b7280" },
  emptyText: { fontSize: 18, color: "#6b7280", textAlign: "center", marginTop: 12, lineHeight: 24 },
  emptyIcon: { width: 80, height: 80, opacity: 0.2, marginBottom: 8 },
  list: { padding: 24, backgroundColor: '#f8fafc', minHeight: '100%' },
  matchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#fff',
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#e5e7eb", marginRight: 16 },
  username: { fontSize: 18, fontWeight: 'bold', color: '#1f2937' },
});

export default ChatScreen;
