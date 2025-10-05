// ChatScreen.tsx
import React, { useEffect, useState, useRef, useCallback } from "react";
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, Image, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, Alert, DeviceEventEmitter, SafeAreaView, Modal } from "react-native";
import api, { fetchBlockedUsers, clearChat, unmatch as unmatchApi, blockUser } from "../utils/api";
import { getProfileImageSource } from '../utils/imageUtils';
import { useNavigation } from '@react-navigation/native';
import { webSocketPool } from '../services/WebSocketPool';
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
  const [menuVisible, setMenuVisible] = useState(false);
  const [menuItem, setMenuItem] = useState<any | null>(null);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  // Debounce scheduling for refresh to avoid storms
  const lastFetchAtRef = useRef<number>(0);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const fetchMatches = useCallback(async () => {
    console.log('[ChatScreen] fetchMatches called');
    
    // Prevent concurrent fetches and enforce a minimum interval between calls
    if (inFlightRef.current) {
      console.log('[ChatScreen] Fetch skipped (in-flight)');
      return;
    }
    const now = Date.now();
    if (now - lastFetchAtRef.current < 1200) {
      console.log('[ChatScreen] Fetch request throttled (too soon)');
      return;
    }
    lastFetchAtRef.current = now;
    inFlightRef.current = true;
    
    // Only show full-screen loader if we don't have any data yet
    setLoading(prev => (matches.length === 0));
    try {
      const res = await api.get("/matching/matches/");
      console.log('API /matching/matches/ response:', res.data.matches);
      const matchesList = (res.data.matches || []).slice();
      // Sort by last_message_time desc to guarantee newest at top
      matchesList.sort((a: any, b: any) => {
        const ta = a?.last_message_time ? new Date(a.last_message_time).getTime() : 0;
        const tb = b?.last_message_time ? new Date(b.last_message_time).getTime() : 0;
        return tb - ta;
      });
      setMatches(matchesList);
      console.log('[ChatScreen] setMatches called, matches length:', matchesList.length);
      // Calculate unreadChatUsersCount and update context
      const unreadUsers = matchesList.filter((m: any) => m.unread_count > 0).length;
      setUnreadChatUsersCount(unreadUsers);
      console.log(`[ChatScreen] Updated unreadChatUsersCount: ${unreadUsers}`);
      // Cache fresh list for instant next open with timestamp
      try { 
        await AsyncStorage.setItem('@cached_chat_list', JSON.stringify(matchesList));
        await AsyncStorage.setItem('@cached_chat_list_time', Date.now().toString());
      } catch {}
      lastFetchAtRef.current = Date.now();
    } catch (err) {
      setMatches([]);
    } finally {
      setLoading(false);
      inFlightRef.current = false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches.length, setUnreadChatUsersCount]);

  // FIX: Debounced refresh to prevent API storms
  const scheduleFetchMatches = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    // Increased debounce to 3000ms and guard by lastFetchAtRef (>5s)
    debounceTimerRef.current = setTimeout(() => {
      const now = Date.now();
      if (now - lastFetchAtRef.current > 5000) {
        fetchMatches();
      } else {
        console.log('[ChatScreen] Skipping fetch (debounced within 5s window)');
      }
    }, 3000);
  }, [fetchMatches]);

  const handleDeleteChat = useCallback(async (match_id: number) => {
    try {
      await clearChat(match_id);
      Alert.alert('Chat cleared');
      fetchMatches();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error || 'Failed to clear chat');
    }
  }, [fetchMatches]);

  const handleUnmatch = useCallback(async (match_id: number, partner_user_id: number) => {
    try {
      await unmatchApi({ match_id, partner_user_id });
      Alert.alert('Unmatched');
      setMenuVisible(false);
      fetchMatches();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error || 'Failed to unmatch');
    }
  }, [fetchMatches]);

  const handleBlock = async (blocked_user_id: number) => {
    try {
      await blockUser(blocked_user_id);
      Alert.alert('User blocked');
      setMenuVisible(false);
      fetchBlocked();
      fetchMatches();
      DeviceEventEmitter.emit('refreshAfterBlock');
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.error || 'Failed to block user');
    }
  };

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      // 1) Load cached list for instant UI if available
      try {
        const cached = await AsyncStorage.getItem('@cached_chat_list');
        if (cached && mounted) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Check cache age (don't use if > 5 minutes old)
            const cacheTime = await AsyncStorage.getItem('@cached_chat_list_time');
            const cacheAge = cacheTime ? Date.now() - parseInt(cacheTime) : Infinity;
            
            if (cacheAge < 5 * 60 * 1000) { // 5 minutes
              console.log('[ChatScreen] Using cached chat list (age:', Math.floor(cacheAge/1000), 'seconds)');
              setMatches(parsed);
              setLoading(false);
            } else {
              console.log('[ChatScreen] Cache too old, will fetch fresh');
            }
          }
        }
      } catch {}

      // 2) Fetch fresh and blocked, then cache fresh list (handled in fetchMatches)
      await fetchMatches();
      await fetchBlocked();

      // Event listeners
      const sub1 = DeviceEventEmitter.addListener('refreshAfterUnblock', () => { scheduleFetchMatches(); fetchBlocked(); });
      const sub2 = DeviceEventEmitter.addListener('refreshAfterBlock', () => { scheduleFetchMatches(); fetchBlocked(); });
      const sub3 = DeviceEventEmitter.addListener('refreshAfterReveal', () => { scheduleFetchMatches(); fetchBlocked(); });
      const sub4 = DeviceEventEmitter.addListener('refreshAfterSend', () => { console.log('[ChatScreen][DeviceEventEmitter] refreshAfterSend event received'); scheduleFetchMatches(); });
      const sub6 = DeviceEventEmitter.addListener('refreshChatList', () => { console.log('[ChatScreen][DeviceEventEmitter] refreshChatList event received'); scheduleFetchMatches(); });
      const sub5 = DeviceEventEmitter.addListener('refreshAfterRead', () => { console.log('[ChatScreen][DeviceEventEmitter] refreshAfterRead event received'); scheduleFetchMatches(); });
      // Increment unread for a specific match instantly when notified by NotificationsContext
      const sub7 = DeviceEventEmitter.addListener('chatUnreadIncrement', async (evt: any) => {
        try {
          const matchId = evt?.matchId;
          if (!matchId) return;
          
          console.log('[ChatScreen] Incrementing unread count for match:', matchId);
          
          // Update UI immediately
          setMatches(prev => {
            const updated = prev.map(m => {
              if (m.match_id === matchId) {
                return { 
                  ...m, 
                  unread_count: (m.unread_count || 0) + 1,
                  last_message_time: new Date().toISOString() // Update timestamp
                };
              }
              return m;
            });
            
            // Re-sort to move updated chat to top
            return updated.sort((a, b) => {
              const ta = a?.last_message_time ? new Date(a.last_message_time).getTime() : 0;
              const tb = b?.last_message_time ? new Date(b.last_message_time).getTime() : 0;
              return tb - ta;
            });
          });
          
          // Invalidate cache so next open gets fresh data
          try {
            await AsyncStorage.removeItem('@cached_chat_list');
            await AsyncStorage.removeItem('@cached_chat_list_time');
          } catch {}
          
          // CRITICAL FIX: Force refresh from API to get latest message preview
          scheduleFetchMatches();
        } catch (err) {
          console.error('[ChatScreen] Error in chatUnreadIncrement:', err);
        }
      });

      return () => { sub1.remove(); sub2.remove(); sub3.remove(); sub4.remove(); sub5.remove(); if (sub6) sub6.remove(); if (sub7) sub7.remove(); };
    };

    (async () => {
      try {
        const id = await AsyncStorage.getItem('user_id');
        if (id) setMyUserId(Number(id));
      } catch {}
      await bootstrap();
    })();

    return () => { mounted = false; };
  }, [fetchMatches]);


  // Refetch matches when ChatScreen gains focus (to update badges/previews)
  useFocusEffect(
    React.useCallback(() => {
      const now = Date.now();
      if (now - lastFetchAtRef.current > 10000) {
        console.log('[ChatScreen] useFocusEffect: stale (>10s), refreshing matches');
        scheduleFetchMatches();
      } else {
        console.log('[ChatScreen] useFocusEffect: fresh, skipping refresh');
      }
    }, [scheduleFetchMatches])
  );

  // (Initial fetch moved into bootstrap above)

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

  const renderItem = useCallback(({ item }: { item: any }) => {
    if (!item.match_id) {
      Alert.alert('Error', 'This match does not have a valid match_id. Cannot open chat.');
      return null;
    }
    const isBlocked = blockedUsers.includes(item.user_id);
    const isMine = myUserId !== null && item.last_message_sender_id === myUserId;
    return (
      <TouchableOpacity
        style={themedStyles.chatCard}
        onPress={() => {
          try { if (item?.match_id) { webSocketPool.preconnect(item.match_id); } } catch {}
          // Optimistically clear unread badge for this chat
          try {
            if (item?.match_id) {
              setMatches(prev => prev.map(m => (
                m.match_id === item.match_id ? { ...m, unread_count: 0 } : m
              )));
              // Inform global context that this chat is opened
              DeviceEventEmitter.emit('chatOpened', { matchId: item.match_id });
            }
          } catch {}
          navigation.navigate('ChatRoom', {
            matchId: item.match_id,
            userId: item.user_id,
            username: isBlocked ? undefined : item.name,
            photo: isBlocked ? undefined : item.photo
          });
        }}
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
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={themedStyles.time}>{formatChatTimestamp(item.last_message_time)}</Text>
            <TouchableOpacity
              accessibilityLabel="Chat options"
              onPress={() => { setMenuItem(item); setMenuVisible(true); }}
              style={themedStyles.menuButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={themedStyles.menuDots}>⋮</Text>
            </TouchableOpacity>
          </View>
          {item.unread_count > 0 && (
            <View style={themedStyles.unreadBadge}>
              <Text style={themedStyles.unreadBadgeText}>{item.unread_count}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  }, [blockedUsers, myUserId, navigation, themedStyles]);

  const renderMenu = () => (
    <Modal
      visible={menuVisible}
      transparent
      animationType="fade"
      onRequestClose={() => setMenuVisible(false)}
    >
      <TouchableOpacity style={themedStyles.menuOverlay} activeOpacity={1} onPress={() => setMenuVisible(false)}>
        <View style={themedStyles.menuContainer}>
          <Text style={themedStyles.menuTitle}>Chat options</Text>
          <TouchableOpacity
            style={themedStyles.menuItem}
            onPress={() => {
              if (menuItem?.match_id) {
                setMenuVisible(false);
                Alert.alert('Confirm', 'Delete all messages in this chat?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => handleDeleteChat(menuItem.match_id) }
                ]);
              }
            }}
          >
            <Text style={themedStyles.menuItemText}>Delete Chat</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={themedStyles.menuItem}
            onPress={() => {
              if (menuItem?.match_id && menuItem?.user_id) {
                Alert.alert('Confirm', 'Unmatch this user? This will remove the conversation.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Unmatch', style: 'destructive', onPress: () => handleUnmatch(menuItem.match_id, menuItem.user_id) }
                ]);
              }
            }}
          >
            <Text style={themedStyles.menuItemText}>Unmatch</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={themedStyles.menuItem}
            onPress={() => {
              if (menuItem?.user_id) {
                Alert.alert('Confirm', 'Block this user? You won\'t see each other.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Block', style: 'destructive', onPress: () => handleBlock(menuItem.user_id) }
                ]);
              }
            }}
          >
            <Text style={[themedStyles.menuItemText, { color: '#ef4444' }]}>Block</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  if (loading && matches.length === 0) {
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
    <SafeAreaView style={{ flex: 1, backgroundColor: themedStyles.list.backgroundColor }}>
      <Text style={themedStyles.heading}>Chats</Text>
      <FlatList
        data={matches}
        keyExtractor={(item) => item.match_id?.toString()}
        renderItem={renderItem}
        contentContainerStyle={[
          themedStyles.list,
          { marginTop: 0, paddingBottom: 80 } // Increased padding for tab bar
        ]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={12}
        windowSize={7}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={16}
        removeClippedSubviews
      />
      {renderMenu()}
    </SafeAreaView>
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
  menuButton: { marginLeft: 8, paddingHorizontal: 4, paddingVertical: 2 },
  menuDots: { fontSize: 18, color: '#a1a1aa' },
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
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'flex-end'
  },
  menuContainer: {
    backgroundColor: '#fff',
    padding: 16,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  menuTitle: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#111827' },
  menuItem: { paddingVertical: 12 },
  menuItemText: { fontSize: 16, color: '#111827' },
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
  menuContainer: { ...styles.menuContainer, backgroundColor: '#23232b' },
  menuTitle: { ...styles.menuTitle, color: '#f3f4f6' },
  menuItemText: { ...styles.menuItemText, color: '#f3f4f6' },
});

export default ChatScreen;
