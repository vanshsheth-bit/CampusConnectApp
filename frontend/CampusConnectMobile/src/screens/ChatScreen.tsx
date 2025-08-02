// ChatScreen.tsx
import React, { useEffect, useState } from "react";
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, Image, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, Alert, DeviceEventEmitter } from "react-native";
import api, { fetchBlockedUsers } from "../utils/api";
import { getProfileImageSource } from '../utils/imageUtils';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationsContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import dayjs from 'dayjs';

function formatChatTimestamp(isoString: string) {
  if (!isoString) return '';
  const date = dayjs(isoString);
  const now = dayjs();
  if (date.isSame(now, 'day')) {
    return date.format('h:mm A');
  } else if (date.isSame(now.subtract(1, 'day'), 'day')) {
    return 'Yesterday';
  } else {
    return date.format('DD/MM/YYYY');
  }
}

const ChatScreen = () => {
  const { setUnreadChatUsersCount } = useNotifications();
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [blockedUsers, setBlockedUsers] = useState<number[]>([]);
  const [myUserId, setMyUserId] = useState<number | null>(null);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  useEffect(() => {
    const fetchUserId = async () => {
      const id = await AsyncStorage.getItem('user_id');
      if (id) setMyUserId(Number(id));
    };
    fetchUserId();
    fetchMatches();
    fetchBlocked();
    const sub1 = DeviceEventEmitter.addListener('refreshAfterUnblock', () => {
      fetchMatches();
      fetchBlocked();
    });
    const sub2 = DeviceEventEmitter.addListener('refreshAfterBlock', () => {
      fetchMatches();
      fetchBlocked();
    });
    const sub3 = DeviceEventEmitter.addListener('refreshAfterReveal', () => {
      fetchMatches();
      fetchBlocked();
    });
    // Listen for refresh after sending a message
    const sub4 = DeviceEventEmitter.addListener('refreshAfterSend', () => {
  console.log('[ChatScreen][DeviceEventEmitter] refreshAfterSend event received');
      fetchMatches();
    });
    // Listen for real-time chat list refresh on new message
    const sub6 = DeviceEventEmitter.addListener('refreshChatList', () => {
  console.log('[ChatScreen][DeviceEventEmitter] refreshChatList event received');
      fetchMatches();
    });
    // Listen for refresh after reading a chat
    const sub5 = DeviceEventEmitter.addListener('refreshAfterRead', () => {
  console.log('[ChatScreen][DeviceEventEmitter] refreshAfterRead event received');
      console.log('[ChatScreen] refreshAfterRead event received, refreshing matches');
      fetchMatches();
    });
    return () => { sub1.remove(); sub2.remove(); sub3.remove(); sub4.remove(); sub5.remove(); if (sub6) sub6.remove(); };
  }, []);

  // Refetch matches when ChatScreen gains focus (to update badges/previews)
  useFocusEffect(
    React.useCallback(() => {
      console.log('[ChatScreen] useFocusEffect: screen focused, refreshing matches');
      fetchMatches();
      
      // Listen for new messages while this screen is focused
      const refreshSub = DeviceEventEmitter.addListener('refreshChatList', () => {
        console.log('[ChatScreen][useFocusEffect] refreshChatList event received while focused');
        fetchMatches();
      });
      
      return () => {
        refreshSub.remove();
      };
    }, [])
  );

  const fetchMatches = async (moveToTop?: { matchId?: number, userId?: number }) => {
    console.log('[ChatScreen] fetchMatches called', moveToTop);
    setLoading(true);
    try {
      const res = await api.get("/matching/matches/");
      console.log('API /matching/matches/ response:', res.data.matches);
      let matchesList = res.data.matches || [];
      // If moveToTop is provided, move that chat to the top
      if (moveToTop && (moveToTop.matchId || moveToTop.userId)) {
        const idx = matchesList.findIndex((m: any) =>
          (moveToTop.matchId && m.match_id === moveToTop.matchId) ||
          (moveToTop.userId && m.user_id === moveToTop.userId)
        );
        if (idx > 0) {
          const [item] = matchesList.splice(idx, 1);
          matchesList.unshift(item);
        }
      }
      setMatches(matchesList);
      console.log('[ChatScreen] setMatches called, matches length:', matchesList.length);
      // Calculate unreadChatUsersCount and update context
      const unreadUsers = matchesList.filter((m: any) => m.unread_count > 0).length;
      setUnreadChatUsersCount(unreadUsers);
      console.log(`[ChatScreen] Updated unreadChatUsersCount: ${unreadUsers}`);
    } catch (err) {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  };

  // Listen for moveChatToTop event
  useEffect(() => {
    const moveToTopSub = DeviceEventEmitter.addListener('moveChatToTop', (payload) => {
      console.log('[ChatScreen][DeviceEventEmitter] moveChatToTop event received', payload);
      if (!payload || (!payload.matchId && !payload.userId)) {
        console.log('[ChatScreen][moveChatToTop] Invalid payload, skipping instant update.');
        return;
      }
      setMatches((prevMatches) => {
        if (!prevMatches || !Array.isArray(prevMatches)) return prevMatches;
        // Find the chat item
        const idx = prevMatches.findIndex((m) =>
          (payload.matchId && m.match_id === payload.matchId) ||
          (payload.userId && m.user_id === payload.userId)
        );
        if (idx === -1) {
          console.log('[ChatScreen][moveChatToTop] Chat not found in current matches, skipping local update.');
          return prevMatches;
        }
        const updatedMatches = [...prevMatches];
        const chat = { ...updatedMatches[idx] };
        // Update preview and unread count instantly
        if (payload.lastMessage) chat.last_message = payload.lastMessage;
        if (payload.lastMessageTime) chat.last_message_time = payload.lastMessageTime;
        if (typeof chat.unread_count === 'number') chat.unread_count = (chat.unread_count || 0) + 1;
        if (payload.media) chat.media = payload.media;
        if (payload.mediaType) chat.media_type = payload.mediaType;
        // Move chat to top
        updatedMatches.splice(idx, 1);
        updatedMatches.unshift(chat);
        // Update unread count context
        const unreadUsers = updatedMatches.filter((m) => m.unread_count > 0).length;
        setUnreadChatUsersCount(unreadUsers);
        console.log('[ChatScreen][moveChatToTop] Updated chat moved to top and unread badge incremented.');
        return updatedMatches;
      });
    });
    return () => moveToTopSub.remove();
  }, []);


  const fetchBlocked = async () => {
    try {
      const users = await fetchBlockedUsers();
      setBlockedUsers(users.map((u: any) => u.id));
    } catch (e) {
      setBlockedUsers([]);
    }
  };

  // Tick icon component
  const Tick = ({ status }: { status: 'sent' | 'delivered' | 'read' }) => {
    let color = '#6b7280'; // gray
    let double = false;
    if (status === 'delivered') { color = '#6b7280'; double = true; }
    if (status === 'read') { color = '#2563eb'; double = true; }
    return <Text style={{ color, fontSize: 15, marginRight: 2 }}>{double ? '✓✓' : '✓'}</Text>;
  };

  const renderItem = ({ item }: { item: any }) => {
    if (!item.match_id) {
      Alert.alert('Error', 'This match does not have a valid match_id. Cannot open chat.');
      return null;
    }
    const isBlocked = blockedUsers.includes(item.user_id);
    const isMine = myUserId !== null && item.last_message_sender_id === myUserId;
    return (
      <TouchableOpacity
        style={themedStyles.chatCard}
        onPress={() => navigation.navigate('ChatRoom', {
          matchId: item.match_id,
          userId: item.user_id,
          username: isBlocked ? undefined : item.name,
          photo: isBlocked ? undefined : item.photo
        })}
        activeOpacity={0.85}
      >
        <View style={themedStyles.avatarWrap}>
          <Image
            source={isBlocked ? require("../assets/placeholder-profile.png") : (getProfileImageSource(item.photo) || require("../assets/placeholder-profile.png"))}
            style={themedStyles.avatar}
          />
          {!isBlocked && item.is_online && <View style={themedStyles.onlineDot} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={themedStyles.username}>{isBlocked ? "Unknown Person" : (item.name || item.name_hint || "Unknown")}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            {isMine && item.last_message_status && (
              <Tick status={item.last_message_status} />
            )}
            {(() => {
  if (item.media && item.media_type === 'image') {
    return (
      <Text style={themedStyles.lastMessage} numberOfLines={1}>
        <Text style={{fontSize:16}}>🖼️</Text> Photo
      </Text>
    );
  } else if (item.media && item.media_type === 'video') {
    return (
      <Text style={themedStyles.lastMessage} numberOfLines={1}>
        <Text style={{fontSize:16}}>🎬</Text> Video
      </Text>
    );
  } else {
    return (
      <Text style={themedStyles.lastMessage} numberOfLines={1}>{item.last_message || 'Say hi!'}</Text>
    );
  }
})()}

          </View>
        </View>
        <View style={themedStyles.rightCol}>
          <Text style={themedStyles.time}>{formatChatTimestamp(item.last_message_time)}</Text>
          {item.unread_count > 0 && (
            <View style={themedStyles.unreadBadge}>
              <Text style={themedStyles.unreadBadgeText}>{item.unread_count}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={themedStyles.centered}>
        <Text style={themedStyles.heading}>Chats</Text>
        <ActivityIndicator size="large" color="#ec4899" />
        <Text style={themedStyles.loadingText}>Loading matches...</Text>
      </View>
    );
  }

  if (!matches.length) {
    return (
      <View style={themedStyles.centered}>
        <Text style={themedStyles.heading}>Chats</Text>
        <Image source={require('../assets/placeholder-profile.png')} style={themedStyles.emptyIcon} />
        <Text style={themedStyles.emptyText}>No matches yet. Start swiping to connect!</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: themedStyles.list.backgroundColor }}>
      <Text style={themedStyles.heading}>Chats</Text>
      <FlatList
        data={matches}
        keyExtractor={(item) => item.user_id?.toString() || item.name}
        renderItem={renderItem}
        contentContainerStyle={[themedStyles.list, { marginTop: 0 }]}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: '#f8fafc' },
  loadingText: { marginTop: 16, fontSize: 16, color: "#6b7280" },
  emptyText: { fontSize: 18, color: "#6b7280", textAlign: "center", marginTop: 12, lineHeight: 24 },
  emptyIcon: { width: 80, height: 80, opacity: 0.2, marginBottom: 8 },
  list: { padding: 24, backgroundColor: '#f8fafc', minHeight: '100%' },
  chatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    borderRadius: 20,
    backgroundColor: '#fff',
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    minHeight: 80,
  },
  avatarWrap: {
    marginRight: 16,
    position: 'relative',
  },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#e5e7eb" },
  onlineDot: {
    position: 'absolute',
    left: 44,
    top: 38,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#22c55e',
    borderWidth: 2,
    borderColor: '#fff',
  },
  username: { fontSize: 18, fontWeight: 'bold', color: '#1f2937', marginBottom: 2 },
  lastMessage: { fontSize: 15, color: '#6b7280', marginBottom: 0 },
  rightCol: { alignItems: 'flex-end', minWidth: 40, marginLeft: 8 },
  time: { fontSize: 13, color: '#a1a1aa', fontWeight: '500' },
  heading: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#a21caf',
    marginLeft: 24,
    marginTop: 40,
    marginBottom: 18,
    textAlign: 'left',
    letterSpacing: 0.5,
  },
  unreadBadge: {
    marginTop: 8,
    alignSelf: 'flex-end',
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#ec4899',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  unreadBadgeText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 13,
  },
});

const stylesDark = StyleSheet.create({
  ...styles,
  centered: { ...styles.centered, backgroundColor: '#18181b' },
  loadingText: { ...styles.loadingText, color: '#a1a1aa' },
  emptyText: { ...styles.emptyText, color: '#a1a1aa' },
  list: { ...styles.list, backgroundColor: '#18181b' },
  chatCard: { ...styles.chatCard, backgroundColor: '#23232b' },
  avatar: { ...styles.avatar, backgroundColor: '#23232b' },
  username: { ...styles.username, color: '#f3f4f6' },
  lastMessage: { ...styles.lastMessage, color: '#a1a1aa' },
  time: { ...styles.time, color: '#a1a1aa' },
  unreadBadge: { ...styles.unreadBadge, backgroundColor: '#ec4899' },
  unreadBadgeText: { ...styles.unreadBadgeText, color: '#fff' },
});

export default ChatScreen;
