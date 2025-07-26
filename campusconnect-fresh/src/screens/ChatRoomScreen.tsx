import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Image, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import { getProfileImageSource } from '../utils/imageUtils';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../navigation/AppNavigator';
import api from '../utils/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
// @ts-ignore
import { KeyboardAwareFlatList } from 'react-native-keyboard-aware-scroll-view';
import type { KeyboardAwareFlatList as KeyboardAwareFlatListType } from 'react-native-keyboard-aware-scroll-view';

const WS_BASE_URL = 'ws://192.168.1.16:8000'; // <-- Change to your backend host

const ChatRoomScreen: React.FC = () => {
  // Debug: Track mount/unmount
  useEffect(() => {
    console.log('ChatRoomScreen mounted');
    return () => {
      console.log('ChatRoomScreen unmounted');
    };
  }, []);
  const route = useRoute<RouteProp<RootStackParamList, 'ChatRoom'>>();
  const { matchId, userId, username, photo } = route.params;
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting'|'connected'|'disconnected'>('connecting');
  const [readStatus, setReadStatus] = useState<'unread'|'read'>('unread');
  const ws = useRef<WebSocket | null>(null);
  const flatListRef = useRef<KeyboardAwareFlatListType | null>(null);
  const insets = useSafeAreaInsets();
  const typingTimeout = useRef<NodeJS.Timeout | null>(null);
  const [typingUserId, setTypingUserId] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [isUserOnline, setIsUserOnline] = useState<boolean | null>(null);
  const [lastSeen, setLastSeen] = useState<string | null>(null); // Placeholder for future

  // Get current user ID from AsyncStorage
  useEffect(() => {
    const fetchUserId = async () => {
      const id = await AsyncStorage.getItem('user_id');
      if (id) setCurrentUserId(Number(id));
    };
    fetchUserId();
  }, []);

  // Fetch chat history on mount
  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/chat/history/${userId}/`);
        setMessages(res.data || []);
      } catch (err) {
        setMessages([]);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [userId]);

  // Fetch online status of chat partner
  useEffect(() => {
    let interval: NodeJS.Timeout;
    const fetchOnlineStatus = async () => {
      try {
        const token = await AsyncStorage.getItem('token');
        const res = await api.get(`/notifications/online-status/${userId}/`, {
          headers: { Authorization: `Token ${token}` }
        });
        setIsUserOnline(res.data.online);
        // Optionally, setLastSeen(res.data.last_seen) if backend provides it
      } catch (err) {
        setIsUserOnline(null);
      }
    };
    fetchOnlineStatus();
    interval = setInterval(fetchOnlineStatus, 10000); // Poll every 10s
    return () => clearInterval(interval);
  }, [userId]);

  // WebSocket connection
  useEffect(() => {
    let isActive = true; // Guard to prevent double connection
    const connectWebSocket = async () => {
      if (!isActive) return;
      const token = await AsyncStorage.getItem('token');
      const wsUrl = `${WS_BASE_URL}/ws/chat/${matchId}/?token=${token}`;
      ws.current = new WebSocket(wsUrl);
      setConnectionStatus('connecting');
      console.log('[WebSocket] Connecting to', wsUrl);

      ws.current.onopen = () => {
        if (!isActive) return;
        setWsConnected(true);
        setConnectionStatus('connected');
        console.log('[WebSocket] Connected');
        ws.current?.send(JSON.stringify({ type: 'read' }));
      };
      ws.current.onclose = () => {
        setWsConnected(false);
        setConnectionStatus('disconnected');
        console.log('[WebSocket] Disconnected');
        Alert.alert('WebSocket', 'Connection to chat server lost.');
      };
      ws.current.onerror = (e) => {
        setWsConnected(false);
        setConnectionStatus('disconnected');
        console.log('[WebSocket] Error', e);
        Alert.alert('WebSocket', 'Failed to connect to chat server.');
      };
      ws.current.onmessage = (e) => {
        if (!isActive) return;
        try {
          const data = JSON.parse(e.data);
          console.log('WS message:', data);
          if (data.type === 'typing') {
            setTypingUserId(data.user);
            setIsTyping(true);
            if (typingTimeout.current) clearTimeout(typingTimeout.current);
            typingTimeout.current = setTimeout(() => setIsTyping(false), 2000);
          } else if (data.type === 'read') {
            setReadStatus('read');
          } else if (data.message) {
            setMessages((prev) => [...prev, data.message]);
            if (currentUserId && data.message.sender !== currentUserId) {
              ws.current?.send(JSON.stringify({ type: 'read' }));
            }
          }
        } catch (err) {
          console.log('[WebSocket] Message parse error', err);
        }
      };
    };
    connectWebSocket();
    return () => {
      isActive = false;
      ws.current?.close();
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
    };
  }, [matchId, currentUserId]);

  // Auto-scroll to bottom on new message
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd(true);
      }, 100);
    }
  }, [messages]);

  // Send typing event
  const handleTyping = (text: string) => {
    setInput(text);
    if (ws.current && ws.current.readyState === 1) {
      ws.current.send(JSON.stringify({ type: 'typing' }));
    }
  };

  // Send message
  const handleSend = () => {
    if (!input.trim() || !ws.current || ws.current.readyState !== 1 || sending) return;
    setSending(true);
    ws.current.send(JSON.stringify({ message: input }));
    setInput('');
    setReadStatus('unread');
    setTimeout(() => setSending(false), 500); // Prevent rapid double sends
  };

  const renderItem = ({ item }: { item: any }) => {
    const isMe = currentUserId && item.sender === currentUserId;
    return (
      <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleOther]}>
        {!isMe && (
          <Image source={getProfileImageSource(photo) || require('../assets/placeholder-profile.png')} style={styles.bubbleAvatar} />
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.bubbleText}>{item.message}</Text>
          <View style={styles.bubbleMetaRow}>
            <Text style={styles.bubbleTime}>{new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            {isMe && readStatus === 'read' && <Text style={styles.readReceipt}>✓✓</Text>}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Image
          source={getProfileImageSource(photo) || require('../assets/placeholder-profile.png')}
          style={styles.avatar}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.username}>{username}</Text>
          {isUserOnline === true ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={styles.statusDotOnline} />
              <Text style={styles.onlineText}>Online</Text>
            </View>
          ) : isUserOnline === false ? (
            <Text style={styles.lastSeenText}>Last seen: recently</Text> // Placeholder
          ) : null}
        </View>
        <View style={[styles.statusDot, { backgroundColor: wsConnected ? '#10b981' : '#d1d5db' }]} />
        {connectionStatus !== 'connected' && (
          <Text style={styles.connectionStatus}>{connectionStatus === 'connecting' ? 'Connecting...' : 'Disconnected'}</Text>
        )}
      </View>
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#ec4899" />
        </View>
      ) : (
        <KeyboardAwareFlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderItem}
          keyExtractor={(item: any, idx: number) => idx.toString()}
          contentContainerStyle={styles.messagesList}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="always"
          extraScrollHeight={16}
          enableOnAndroid={true}
        />
      )}
      {isTyping && typingUserId && typingUserId !== currentUserId && (
        <View style={styles.typingIndicatorRow}>
          <Text style={styles.typingIndicator}>{username} is typing...</Text>
        </View>
      )}
      <View style={[styles.inputRow, { paddingBottom: insets.bottom }]}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={handleTyping}
          placeholder="Type a message..."
          editable={true}
          placeholderTextColor="#9ca3af"
          returnKeyType="done"
        />
        <TouchableOpacity style={styles.sendBtn} onPress={handleSend} disabled={!input.trim() || !wsConnected || sending}>
          <Text style={styles.sendBtnText}>Send</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#eee', backgroundColor: '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4 },
  avatar: { width: 44, height: 44, borderRadius: 22, marginRight: 12, borderWidth: 1, borderColor: '#e5e7eb' },
  username: { fontSize: 18, fontWeight: 'bold', color: '#1f2937', flex: 1 },
  statusDot: { width: 12, height: 12, borderRadius: 6, marginLeft: 8 },
  connectionStatus: { marginLeft: 12, color: '#f59e42', fontSize: 13, fontWeight: '600' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  messagesList: { padding: 16, paddingBottom: 32 },
  bubble: { flexDirection: 'row', maxWidth: '90%', marginBottom: 12, padding: 14, borderRadius: 22, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 1, alignItems: 'flex-end' },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: '#dbeafe', borderTopRightRadius: 6 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: '#f3f4f6', borderTopLeftRadius: 6 },
  bubbleAvatar: { width: 28, height: 28, borderRadius: 14, marginRight: 8, borderWidth: 1, borderColor: '#e5e7eb' },
  bubbleText: { fontSize: 16, color: '#1f2937' },
  bubbleMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  bubbleTime: { fontSize: 11, color: '#6b7280', marginRight: 6 },
  readReceipt: { fontSize: 13, color: '#10b981', fontWeight: 'bold' },
  typingIndicatorRow: { paddingLeft: 24, paddingBottom: 2 },
  typingIndicator: { color: '#6366f1', fontSize: 14, fontStyle: 'italic' },
  inputRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#eee', backgroundColor: '#f8fafc' },
  input: { flex: 1, fontSize: 16, backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, marginRight: 8, borderWidth: 1, borderColor: '#e5e7eb', elevation: 1 },
  sendBtn: { backgroundColor: '#ec4899', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 12, elevation: 1 },
  sendBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  statusDotOnline: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#10b981', marginRight: 6 },
  onlineText: { color: '#10b981', fontSize: 13, fontWeight: '600' },
  lastSeenText: { color: '#6b7280', fontSize: 13, fontStyle: 'italic' },
});

export default ChatRoomScreen; 