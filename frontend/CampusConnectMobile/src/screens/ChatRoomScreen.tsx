import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
  StyleSheet,
  Image,
  ActivityIndicator,
  Alert,
  DeviceEventEmitter,
  BackHandler,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, useNavigation } from '@react-navigation/native';
import { getProfileImageSource } from '../utils/imageUtils';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../navigation/AppNavigator';
import api from '../utils/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SecureKV } from '../utils/secureStorage';
// @ts-ignore
import { KeyboardAwareFlatList } from 'react-native-keyboard-aware-scroll-view';
import type { KeyboardAwareFlatList as KeyboardAwareFlatListType } from 'react-native-keyboard-aware-scroll-view';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useTheme } from '../context/ThemeContext';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Modal, TouchableWithoutFeedback } from 'react-native';
import { Portal, Modal as PaperModal, Button, Provider as PaperProvider, Menu, TextInput as PaperTextInput } from 'react-native-paper';
import * as ImageManipulator from 'expo-image-manipulator';
import { API_BASE_URL } from '../utils/api';
import { getImageUrl } from '../utils/imageUtils';
import { FlatList } from 'react-native';
import VideoPlayer from '../components/VideoPlayer';

const WS_BASE_URL = process.env.EXPO_PUBLIC_WS_URL || 'wss://campusconnect-backend-366k.onrender.com'; // <-- Production WebSocket URL

// Add tick icons
const Tick = ({ status }: { status: 'sent' | 'delivered' | 'read' | undefined }) => {
  let color = '#6b7280'; // gray for sent/delivered
  let double = false;
  if (status === 'delivered') { color = '#6b7280'; double = true; }
  if (status === 'read') { color = '#2563eb'; double = true; } // blue for read
  return <Text style={{ color, fontSize: 15, marginLeft: 2 }}>{double ? '✓✓' : '✓'}</Text>;
};

const ChatRoomScreen: React.FC = () => {
  // Helper to safely log token meta without exposing token
  const tokenMeta = (label: string, token: string | null) => {
    if (!token) return `${label}: none`;
    return `${label}: len=${token.length}`;
  };
  // --- DEBUG LOGGING ---
  useEffect(() => {
    console.log('[ChatRoom] route.params:', route.params);
    console.log('[ChatRoom] userId param type:', typeof userId, 'value:', userId);
    AsyncStorage.getItem('user_id').then(id => console.log('[ChatRoom] currentUserId (AsyncStorage):', id));
    SecureKV.get('@auth_token').then(token => console.log('[ChatRoom] currentToken (secure):', token ? 'present' : 'no-token'));
    // If you use auth context, log that too
    // console.log('[ChatRoom] currentAuth:', auth?.user?.id, auth?.token?.slice?.(0,10) ?? 'no-token');
  }, []);
  const route = useRoute<RouteProp<RootStackParamList, 'ChatRoom'>>();
  const { matchId, userId, username, photo } = route.params;
  // Debug: Track mount/unmount
  useEffect(() => {
    console.log('ChatRoomScreen mounted');
    // Debug: Log navigation params and trigger for every param change
    console.log('[ChatRoomScreen] useEffect triggered. Navigation params:', { userId, matchId });
    // Fetch user profile and chat history when userId or matchId changes
    const fetchUserProfile = async () => {
      console.log('[ChatRoomScreen][DEBUG] Fetching user profile from:', `/users/profile/${userId}/`);
      try {
        const res = await api.get(`/users/profile/${userId}/`);
        console.log('[ChatRoomScreen][DEBUG] Fetched user profile');
        // Update local header identity state using tolerant fallbacks
        const nameFromApi = res.data?.name ?? res.data?.username ?? res.data?.full_name;
        if (nameFromApi) setOtherUsername(nameFromApi);
        if (res.data?.photo) setOtherPhoto(res.data.photo);
      } catch (err: any) {
        console.log('[ChatRoomScreen][DEBUG] Error fetching user profile:', err);
      }
    };
    fetchUserProfile();
    // Set global.currentChatRoom on mount
    global.currentChatRoom = { matchId, userId };
    return () => {
      console.log('ChatRoomScreen unmounted');
      // Unset global.currentChatRoom on unmount
      global.currentChatRoom = null;
    };
  }, [matchId, userId]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting'|'connected'|'disconnected'>('connecting');
  const [readStatus, setReadStatus] = useState<'unread'|'read'>('unread');
  const ws = useRef<WebSocket | null>(null);
  // Change flatListRef type to React.RefObject<FlatList<any>>
  const flatListRef = useRef<FlatList<any>>(null);
// Track if we've auto-scrolled to end on initial load
const hasScrolledToEndInitially = useRef(false);

  // Local header state for other user's identity, so we can refresh after unblock
  const [otherUsername, setOtherUsername] = useState<string | undefined>(username ?? undefined);
  const [otherPhoto, setOtherPhoto] = useState<string | undefined>(photo ?? undefined);

const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

// Always scroll to bottom when chatroom is focused (WhatsApp-like)
useEffect(() => {
  const unsubscribe = navigation.addListener('focus', () => {
    setTimeout(() => {
      if (flatListRef.current && messages.length > 0) {
        flatListRef.current.scrollToEnd({ animated: false });
        hasScrolledToEndInitially.current = true;
      }
    }, 100);
  });
  return unsubscribe;
}, [navigation, messages.length]);

// Auto-scroll to latest message on initial load or when new message arrives and user is near bottom
useEffect(() => {
  if (messages.length > 0 && flatListRef.current) {
    if (!hasScrolledToEndInitially.current || isNearBottom) {
      try {
        flatListRef.current.scrollToEnd({ animated: true });
        hasScrolledToEndInitially.current = true;
      } catch (e) {
        // fail silently if ref is not ready
      }
    }
  }
}, [messages]);

  const insets = useSafeAreaInsets();
  const typingTimeout = useRef<NodeJS.Timeout | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Exponential backoff for reconnection (starts at 1s, caps at 30s)
  const reconnectDelayRef = useRef<number>(1000);
  const lastTypingSentRef = useRef<number>(0);
  // Retry WS auth discovery a few times in case login/storage is still initializing
  const tokenRetryAttemptsRef = useRef<number>(0);
  const [typingUserId, setTypingUserId] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [isUserOnline, setIsUserOnline] = useState<boolean | null>(null);
  const [lastSeen, setLastSeen] = useState<string | null>(null); // Placeholder for future

  const [isBlockedByMe, setIsBlockedByMe] = useState(false);
  const [hasBlockedMe, setHasBlockedMe] = useState(false);
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;
  const isUnmounting = useRef(false);
  // Add state for preview modal
  const [mediaPreview, setMediaPreview] = useState<{ uri: string, type: 'image' | 'video' } | null>(null);
  const [attachmentSheetVisible, setAttachmentSheetVisible] = useState(false);
  const [photoReview, setPhotoReview] = useState<{ uri: string } | null>(null);
  const [mediaReview, setMediaReview] = useState<{ uri: string, type: 'image' | 'video' } | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [searchMode, setSearchMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState<number | null>(null);
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [searchMatchIndex, setSearchMatchIndex] = useState(0);
  
  // Message deletion and selection states
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMessages, setSelectedMessages] = useState<number[]>([]);
  const [longPressedMessage, setLongPressedMessage] = useState<number | null>(null);

  // Track if user is near the bottom of the chat
  const [isNearBottom, setIsNearBottom] = useState(true);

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
        console.log('Fetched messages'); // Debug log
      } catch (err: any) {
        if (err.response && err.response.status === 403) {
          setIsBlockedByMe(err.response.data.is_blocked_by_me || false);
          setHasBlockedMe(err.response.data.has_blocked_me || false);
        }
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
        const res = await api.get(`/notifications/online-status/${userId}/`);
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

  // Fetch block status from profile API
  useEffect(() => {
    const fetchBlockStatus = async () => {
      try {
        const res = await api.get(`/users/profile/${userId}/`);
        setIsBlockedByMe(res.data.is_blocked_by_me || false);
        setHasBlockedMe(res.data.has_blocked_me || false);
        // Also keep header identity fresh
        const nameFromApi = res.data?.name ?? res.data?.username ?? res.data?.full_name;
        if (nameFromApi) setOtherUsername(nameFromApi);
        if (res.data?.photo) setOtherPhoto(res.data.photo);
      } catch (err: any) {
        if (err.response && err.response.status === 403) {
          setIsBlockedByMe(err.response.data.is_blocked_by_me || false);
          setHasBlockedMe(err.response.data.has_blocked_me || false);
        }
      }
    };
    fetchBlockStatus();
  }, [userId]);

  // WebSocket connection
  useEffect(() => {
    // Don't block WS connect on currentUserId; it may not be populated yet from AsyncStorage.
    if (!matchId) return;

    const connectWebSocket = async () => {
      console.log('[WebSocket][DEBUG] currentUserId at connect time:', currentUserId);
      let access = await SecureKV.get('@jwt_access');
      let legacy = await SecureKV.get('@auth_token');
      console.log('[WebSocket][DEBUG] Initial token read from SecureStore:', tokenMeta('JWT', access), '|', tokenMeta('DRF', legacy));
      // Fallback to AsyncStorage if secure store is empty (first-run or migration race)
      if (!access && !legacy) {
        const [a2, l2] = await Promise.all([
          AsyncStorage.getItem('@jwt_access'),
          AsyncStorage.getItem('@auth_token'),
        ]);
        if (a2) {
          access = a2;
          // backfill into secure store for future
          await SecureKV.set('@jwt_access', a2);
        }
        if (l2) {
          legacy = l2;
          await SecureKV.set('@auth_token', l2);
        }
        console.log('[WebSocket][DEBUG] Fallback token read from AsyncStorage:', tokenMeta('JWT', access), '|', tokenMeta('DRF', legacy));
      }
      if (!access && !legacy) {
        tokenRetryAttemptsRef.current += 1;
        console.log('[WebSocket][DEBUG] No auth available', {
          matchId,
          currentUserId,
          attempt: tokenRetryAttemptsRef.current,
        });
        if (tokenRetryAttemptsRef.current <= 5) {
          // try again shortly; login or migration may complete
          setConnectionStatus('connecting');
          if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = setTimeout(() => {
            if (!isUnmounting.current) connectWebSocket();
          }, 1500);
        } else {
          setConnectionStatus('disconnected');
        }
        return;
      } else {
        // reset counter on success
        tokenRetryAttemptsRef.current = 0;
      }

      const qs = access
        ? `access=${encodeURIComponent(access)}`
        : `token=${encodeURIComponent(legacy!)}`;
      const wsUrl = `${WS_BASE_URL}/ws/chat/${matchId}/?${qs}`;
      console.log('[WebSocket][DEBUG] Attempting to connect', {
        WS_BASE_URL,
        wsUrl,
        tokenType: access ? 'JWT' : 'DRF',
        jwt_meta: tokenMeta('JWT', access),
        drf_meta: tokenMeta('DRF', legacy),
        matchId,
        currentUserId,
      });
      
      ws.current = new WebSocket(wsUrl);
      
      ws.current.onopen = () => {
        console.log('[WebSocket][DEBUG] Connected successfully');
        setWsConnected(true);
        setConnectionStatus('connected');
        // Reset reconnection backoff on successful connect
        reconnectDelayRef.current = 1000;
        // Start heartbeat every 30s
        if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
        heartbeatIntervalRef.current = setInterval(() => {
          try {
            if (ws.current && ws.current.readyState === 1) {
              ws.current.send(JSON.stringify({ type: 'ping' }));
            }
          } catch {}
        }, 30000);
        // Request read receipts shortly after connect
        setTimeout(() => {
          try {
            if (ws.current && ws.current.readyState === 1) {
              ws.current.send(JSON.stringify({ type: 'read' }));
            }
          } catch {}
        }, 500);
      };
      
      ws.current.onclose = (event) => {
        console.log('[WebSocket][DEBUG] Disconnected', { code: event.code, reason: event.reason });
        setWsConnected(false);
        setConnectionStatus('disconnected');
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
          heartbeatIntervalRef.current = null;
        }
        
        if (!isUnmounting.current && event.code !== 1000) {
          // Attempt to reconnect with exponential backoff and jitter
          if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
          // Jitter: +/-20%
          const baseDelay = reconnectDelayRef.current;
          const jitter = baseDelay * 0.2;
          const randomizedDelay = Math.max(500, Math.floor(baseDelay + (Math.random() * 2 - 1) * jitter));
          reconnectTimeoutRef.current = setTimeout(() => {
            if (!isUnmounting.current) {
              console.log('[WebSocket] Attempting to reconnect...');
              setConnectionStatus('connecting');
              connectWebSocket();
            }
          }, randomizedDelay);
          // Increase delay for next attempt (cap at 30s)
          reconnectDelayRef.current = Math.min(reconnectDelayRef.current * 2, 30000);
        }
      };
      
      ws.current.onerror = (e) => {
        console.log('[WebSocket][DEBUG] Error event', e);
        setConnectionStatus('disconnected');
      };
      
      ws.current.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // Lightweight type log for production tracing
          if (data?.type) console.log('[WebSocket][DEBUG] Received type:', data.type);
          
          switch (data.type) {
            case 'connected':
              console.log('[WebSocket] Server confirmed connection');
              break;
            case 'chat_message':
              console.log('[WebSocket] Adding new message to chat');
              
              // Check if this is a response to our optimistic message
              if (data.temp_id) {
                // Replace the optimistic message with the real one
                setMessages(prev => prev.map(msg => 
                  msg.id === data.temp_id || msg.id === data.message.id
                    ? data.message // Replace with the real message
                    : msg
                ));
              } else {
                // Check if this message already exists (to prevent duplicates)
                setMessages(prev => {
                  // Check if we already have this message
                  const messageExists = prev.some(msg => 
                    msg.id === data.message.id || 
                    (msg.message === data.message.message && 
                     msg.sender === data.message.sender &&
                     Math.abs(new Date(msg.timestamp).getTime() - new Date(data.message.timestamp).getTime()) < 5000)
                  );
                  
                  // Only add if it doesn't exist
                  return messageExists ? prev : [...prev, data.message];
                });
              }
              
              // Mark message as delivered if we're the receiver
              if (data.message.receiver === currentUserId) {
                markMessageAsDelivered(data.message.id);
              }
              break;
              
            case 'typing':
              if (data.user_id !== currentUserId) {
                setIsTyping(data.is_typing);
                setTypingUserId(data.user_id);
                // Clear typing indicator after 3 seconds
                if (typingTimeout.current) {
                  clearTimeout(typingTimeout.current);
                }
                if (data.is_typing) {
                  typingTimeout.current = setTimeout(() => {
                    setIsTyping(false);
                    setTypingUserId(null);
                  }, 3000);
                }
              }
              break;
              
            case 'status_update':
              setMessages(prev => prev.map(msg => 
                msg.id === data.message_id 
                  ? { ...msg, status: data.status }
                  : msg
              ));
              break;
              
            case 'user_status':
              if (data.user_id === userId) {
                setIsUserOnline(data.status === 'online');
              }
              break;
            case 'pong':
              // Heartbeat reply; no-op
              break;
              
            case 'message_deleted':
              console.log('[WebSocket] Message deleted');
              // Remove the deleted message from the UI
              setMessages(prev => prev.filter(msg => 
                msg.id !== parseInt(data.message_id)
              ));
              
              // If in selection mode and this message was selected, remove it from selection
              if (selectionMode) {
                setSelectedMessages(prev => prev.filter(id => id !== parseInt(data.message_id)));
              }
              break;
              
            case 'messages_deleted':
              console.log('[WebSocket] Multiple messages deleted');
              // Remove all deleted messages from the UI
              if (data.message_ids && Array.isArray(data.message_ids)) {
                setMessages(prev => prev.filter(msg => 
                  !data.message_ids.includes(msg.id)
                ));
                
                // If in selection mode, also remove from selected messages
                if (selectionMode) {
                  setSelectedMessages(prev => 
                    prev.filter(id => !data.message_ids.includes(id))
                  );
                }
                
                // Exit selection mode if all selected messages were deleted
                if (selectionMode && selectedMessages.every(id => data.message_ids.includes(id))) {
                  setSelectionMode(false);
                }
              }
              break;
              
            case 'error':
              console.error('[WebSocket] Server error:', data.message);
              Alert.alert('Chat Error', data.message);
              break;
              
            default:
              console.log('[WebSocket] Unknown message type:', data.type);
          }
        } catch (err) {
          console.log('[WebSocket] Message parse error', err);
        }
      };
    };
    
    connectWebSocket();
    
    return () => {
      isUnmounting.current = true;
      if (ws.current) {
        ws.current.close(1000, 'Component unmounting');
      }
      if (typingTimeout.current) {
        clearTimeout(typingTimeout.current);
      }
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
        heartbeatIntervalRef.current = null;
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      tokenRetryAttemptsRef.current = 0;
    };
  }, [matchId, currentUserId, isBlockedByMe, hasBlockedMe]);

  // Mark messages as read when user is active
  useEffect(() => {
    if (messages.length > 0 && ws.current && ws.current.readyState === 1) {
      const unreadMessages = messages.filter(msg => 
        msg.sender !== currentUserId && !msg.is_read
      );
      
      if (unreadMessages.length > 0) {
        ws.current.send(JSON.stringify({ type: 'read' }));
      }
    }
  }, [messages, currentUserId, wsConnected]);

  // Handle Android back button to close sheet
  useEffect(() => {
    if (!attachmentSheetVisible) return;
    const onBack = () => {
      setAttachmentSheetVisible(false);
      return true;
    };
    const subscription = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => subscription.remove();
  }, [attachmentSheetVisible]);

  // Smart auto-scroll: only scroll to bottom if user is near bottom or sending a message
  const prevMessagesLength = useRef(messages.length);
  useEffect(() => {
    // Only auto-scroll if new message(s) arrived and user is near bottom
    if (messages.length > prevMessagesLength.current) {
      // If user is near bottom, scroll to end
      if (isNearBottom) {
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    }
    prevMessagesLength.current = messages.length;
  }, [messages, isNearBottom]);

  // Mark message as delivered
  const markMessageAsDelivered = async (messageId: number) => {
    try {
      await api.post('/chat/mark-delivered/', { message_id: messageId });
    } catch (err) {
      console.log('Error marking message as delivered:', err);
    }
  };

  // Send typing event with debouncing
  const handleTyping = (text: string) => {
    setInput(text);
    const isTypingNow = text.length > 0;
    if (ws.current && ws.current.readyState === 1) {
      const now = Date.now();
      if (isTypingNow) {
        if (now - lastTypingSentRef.current > 2000) {
          ws.current.send(JSON.stringify({ type: 'typing', is_typing: true }));
          lastTypingSentRef.current = now;
        }
      } else {
        ws.current.send(JSON.stringify({ type: 'typing', is_typing: false }));
        lastTypingSentRef.current = 0;
      }
    }
  };

  // Send message with optimistic UI and REST fallback
  const handleSend = async () => {
    if (!input.trim() || sending) return;
    const messageText = input.trim();
    setInput('');
    setSending(true);
    
    // Generate a unique temporary ID for this message to track it
    const tempMessageId = `temp-${Date.now()}`;
    
    try {
      const ready = ws.current?.readyState;
      console.log('[WebSocket] readyState at send:', ready);
      // Helper to push optimistic message once
      const optimisticMessage = {
        id: tempMessageId,
        sender: currentUserId,
        receiver: userId,
        message: messageText,
        timestamp: new Date().toISOString(),
        status: 'sent',
        match_id: matchId,
        is_read: false,
        _isOptimistic: true
      };

      const sendOverWebSocket = () => {
        console.log('[WebSocket] Sending message via WebSocket');
        setMessages(prev => [...prev, optimisticMessage]);
        ws.current!.send(JSON.stringify({
          type: 'message',
          message: messageText,
          temp_id: tempMessageId
        }));
        // Schedule a light history refresh to ensure persistence on re-entry
        setTimeout(async () => {
          try {
            await api.get(`/chat/history/${userId}/`);
          } catch {}
        }, 1200);
      };

      if (ws.current && ready === 1) {
        sendOverWebSocket();
      } else if (ws.current && (ready === 0 || ready === 2)) {
        // If connecting or closing, wait briefly then try once
        await new Promise(r => setTimeout(r, 500));
        if (ws.current && ws.current.readyState === 1) {
          sendOverWebSocket();
        } else {
          console.log('[WebSocket] Still not ready after retry, using REST API fallback');
          const response = await api.post('/chat/send/', { receiver_id: userId, message: messageText });
          if (response.data) {
            console.log('[REST] Message sent successfully via REST API');
            setMessages(prev => [...prev, response.data]);
          }
        }
      } else {
        console.log('[WebSocket] WebSocket not available, using REST API fallback');
        const response = await api.post('/chat/send/', { receiver_id: userId, message: messageText });
        if (response.data) {
          console.log('[REST] Message sent successfully via REST API');
          setMessages(prev => [...prev, response.data]);
        }
      }
      
      // Emit event to refresh chat list after sending
      DeviceEventEmitter.emit('refreshAfterSend');
      
    } catch (error: any) {
      console.error('Error sending message:', error);
      
      // More specific error handling
      let errorMessage = 'Failed to send message. Please try again.';
      
      if (error.response) {
        if (error.response.status === 403) {
          errorMessage = 'You cannot send messages to this user.';
        } else if (error.response.status === 400) {
          errorMessage = 'Invalid message. Please check your input.';
        } else if (error.response.data && error.response.data.error) {
          errorMessage = error.response.data.error;
        }
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      Alert.alert('Error', errorMessage);
      // Restore the message text if sending failed
      setInput(messageText);
      
      // Remove the optimistic message if there was an error
      setMessages(prev => prev.filter(msg => msg.id !== tempMessageId));
    } finally {
      setSending(false);
    }
  };

  // Handler for attachment button
  const handleAttachment = () => {
    setAttachmentSheetVisible(true);
  };

  // Update sendMediaMessage to upload to backend
  const sendMediaMessage = async (uri: string, type: 'image' | 'video') => {
    try {
      console.log(`Sending ${type} message`);
      
      // Create form data for the media upload
      const form = new FormData();
      form.append('receiver_id', String(userId));
      form.append('media_type', type);
      
      // Generate a unique filename with timestamp
      const timestamp = new Date().getTime();
      const fileExtension = type === 'image' ? 
        (uri.endsWith('.png') ? 'png' : 'jpg') : 
        (uri.endsWith('.mov') ? 'mov' : 'mp4');
      const mimeType = type === 'image' ? 
        (uri.endsWith('.png') ? 'image/png' : 'image/jpeg') : 
        (uri.endsWith('.mov') ? 'video/quicktime' : 'video/mp4');
      const fileName = `media_${timestamp}_${Math.floor(Math.random() * 1000)}.${fileExtension}`;
      
      console.log(`Preparing media upload: ${fileName} (${mimeType})`);
      
      // @ts-ignore - FormData typing in React Native
      form.append('media', {
        uri,
        name: fileName,
        type: mimeType
      });
      
      console.log('Sending form data (omitted)');
      
      // Create a temporary optimistic message
      const tempMessageId = `temp-${Date.now()}`;
      const tempMessage = {
        id: tempMessageId,
        sender: currentUserId,
        receiver: userId,
        message: '',
        media: uri,
        media_type: type,
        timestamp: new Date().toISOString(),
        status: 'sending',
        is_optimistic: true,
        match_id: matchId // Add match_id to ensure proper WebSocket handling
      };
      
      // Add optimistic message
      setMessages(prev => [...prev, tempMessage]);
      
      console.log('Starting media upload to backend...');
      
      // Log the API base URL being used
      console.log('API_BASE_URL:', API_BASE_URL);
      console.log('Upload endpoint:', '/chat/send/');
      
      // Send the request with multipart/form-data content type
      const res = await api.post('/chat/send/', form, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Accept': 'application/json'
        },
        timeout: 60000, // Increase timeout for large media files (1 minute)
        onUploadProgress: (progressEvent) => {
          const total = progressEvent.total || 0;
          const percentCompleted = total > 0 ? Math.round((progressEvent.loaded * 100) / total) : 0;
          console.log(`Upload progress: ${percentCompleted}%`);
        }
      });
      
      console.log('Media upload response');
      
      if (res.data) {
        // Replace the optimistic message with the real one
        setMessages((prev) => prev.map(msg => 
          msg.id === tempMessageId ? res.data : msg
        ));
        
        // If WebSocket is connected, send a message to notify other clients
        if (ws.current && ws.current.readyState === 1) {
          try {
            // Send a notification through WebSocket to ensure real-time updates
            ws.current.send(JSON.stringify({
              type: 'media_message_sent',
              message_id: res.data.id,
              media_type: type,
              timestamp: new Date().toISOString()
            }));
            console.log('[WebSocket] Sent media message notification');
          } catch (wsError) {
            console.error('[WebSocket] Error sending media notification:', wsError);
          }
        }
        
        // Emit event to refresh chat list
        DeviceEventEmitter.emit('refreshAfterSend');
      }
    } catch (err: any) {
      console.error('Error sending media message:', err);
      let errorMessage = 'Failed to send media.';
      
      if (err.response) {
        if (__DEV__) console.error('Error response:', err.response.data);
        if (err.response.data && err.response.data.error) {
          errorMessage = err.response.data.error;
        }
      } else if (err.message) {
        if (err.message.includes('timeout')) {
          errorMessage = 'Upload timed out. Please try with a smaller file or check your connection.';
        } else {
          errorMessage = err.message;
        }
      }
      
      // Remove any optimistic messages
      setMessages(prev => prev.filter(msg => !msg.is_optimistic));
      
      Alert.alert('Error', errorMessage);
    }
  };

  const handleAttachmentOption = async (option: 'photo' | 'image' | 'video' | 'cancel') => {
    setAttachmentSheetVisible(false);
    if (option === 'photo') {
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 });
      if (!result.canceled && result.assets && result.assets[0]) {
        setMediaReview({ uri: result.assets[0].uri, type: 'image' });
        return;
      }
    } else if (option === 'image') {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 });
      if (!result.canceled && result.assets && result.assets[0]) {
        setMediaReview({ uri: result.assets[0].uri, type: 'image' });
        return;
      }
    } else if (option === 'video') {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Videos, quality: 0.8 });
      if (!result.canceled && result.assets && result.assets[0]) {
        setMediaReview({ uri: result.assets[0].uri, type: 'video' });
        return;
      }
    }
  };

  const handleUnblock = async () => {
    try {
      await api.post('/users/unblock/', { blocked_user_id: userId });
      // Immediately refresh block status and user identity so header updates
      try {
        const res = await api.get(`/users/profile/${userId}/`);
        setIsBlockedByMe(res.data.is_blocked_by_me || false);
        setHasBlockedMe(res.data.has_blocked_me || false);
        const nameFromApi = res.data?.name ?? res.data?.username ?? res.data?.full_name;
        if (nameFromApi) setOtherUsername(nameFromApi);
        setOtherPhoto(res.data?.photo);
      } catch (refreshErr) {
        // If refresh fails, at least unblock locally
        setIsBlockedByMe(false);
      }
      // Inform other parts of app to refresh lists
      DeviceEventEmitter.emit('refreshAfterBlock');
      DeviceEventEmitter.emit('refreshAfterUnblock');
      Alert.alert('Unblocked', 'User has been unblocked. You can now chat.');
    } catch (err) {
      Alert.alert('Error', 'Failed to unblock user.');
    }
  };

  // Handler for Block User
  const handleBlockUser = async () => {
    setMenuVisible(false);
    // Use your existing block logic (assuming you have an API endpoint)
    try {
      await api.post('/users/block/', { blocked_user_id: userId });
      setIsBlockedByMe(true); // Instantly block chat UI
      Alert.alert('Blocked', 'User has been blocked.');
    } catch (err) {
      Alert.alert('Error', 'Failed to block user.');
    }
  };
  // Handler for Clear Chat
  const handleClearChat = async () => {
    setMenuVisible(false);
    try {
      await api.post('/chat/clear/', { match_id: matchId });
      setMessages([]);
      Alert.alert('Chat Cleared', 'All messages have been deleted.');
    } catch (err) {
      Alert.alert('Error', 'Failed to clear chat.');
    }
  };
  
  // Handler for Search
  const handleSearch = () => {
    setMenuVisible(false);
    setSearchMode(true);
    setSearchQuery('');
    setSearchIndex(null);
  };
  
  // Handler for deleting a single message
  const handleDeleteMessage = async (messageId: number) => {
    try {
      await api.post('/chat/delete/', { message_id: messageId });
      // UI will be updated by the WebSocket message_deleted event
      // But we'll also update it here for immediate feedback
      setMessages(prev => prev.filter(msg => msg.id !== messageId));
    } catch (err: any) {
      console.error('Error deleting message:', err);
      if (err.response?.status === 403) {
        Alert.alert('Error', 'You can only delete your own messages.');
      } else {
        Alert.alert('Error', 'Failed to delete message via /chat/delete/ endpoint.');
      }
    }
  };
  
  // Handler for deleting multiple messages
  const handleDeleteSelectedMessages = async () => {
    if (selectedMessages.length === 0) return;
    
    try {
      // Use the bulk delete endpoint to delete all selected messages at once
      await api.post('/chat/bulk-delete/', { message_ids: selectedMessages });
      
      // UI will be updated by the WebSocket messages_deleted event
      // But we'll also update it here for immediate feedback
      setMessages(prev => prev.filter(msg => !selectedMessages.includes(msg.id)));
      
      // Exit selection mode
      setSelectionMode(false);
      setSelectedMessages([]);
      
    } catch (err) {
      console.error('Error deleting multiple messages:', err);
      Alert.alert('Error', 'Failed to delete messages via /chat/bulk-delete/ endpoint. You can only delete your own messages.');
    }
  };
  
  // Toggle message selection
  const toggleMessageSelection = (messageId: number) => {
    if (selectedMessages.includes(messageId)) {
      setSelectedMessages(prev => prev.filter(id => id !== messageId));
    } else {
      setSelectedMessages(prev => [...prev, messageId]);
    }
  };
  
  // Select all messages from the current user
  const selectAllUserMessages = () => {
    const userMessages = messages
      .filter(msg => msg.sender === currentUserId)
      .map(msg => msg.id);
    
    setSelectedMessages(userMessages);
  };
  
  // Handle long press on a message
  const handleMessageLongPress = (message: any) => {
    // Only allow deleting your own messages
    if (message.sender !== currentUserId) {
      Alert.alert('Info', 'You can only delete your own messages.');
      return;
    }
    
    setLongPressedMessage(message.id);
    
    // Show action sheet with options
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Delete', 'Select Messages'],
          destructiveButtonIndex: 1,
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) { // Delete
            handleDeleteMessage(message.id);
          } else if (buttonIndex === 2) { // Select Messages
            setSelectionMode(true);
            setSelectedMessages([message.id]);
          }
        }
      );
    } else {
      // For Android, show an Alert with options
      Alert.alert(
        'Message Options',
        'What would you like to do?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', onPress: () => handleDeleteMessage(message.id), style: 'destructive' },
          { text: 'Select Messages', onPress: () => {
            setSelectionMode(true);
            setSelectedMessages([message.id]);
          }}
        ]
      );
    }
  };
  
  // Exit selection mode
  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedMessages([]);
  };
  // Search logic
  useEffect(() => {
    if (searchMode && searchQuery) {
      const matches: number[] = [];
      messages.forEach((msg, idx) => {
        if ((msg.message || '').toLowerCase().includes(searchQuery.toLowerCase())) {
          matches.push(idx);
        }
      });
      setSearchMatches(matches);
      setSearchMatchIndex(matches.length > 0 ? 0 : -1);
      if (matches.length > 0 && flatListRef.current) {
        flatListRef.current.scrollToIndex({ index: matches[0], animated: true });
      }
    } else {
      setSearchMatches([]);
      setSearchMatchIndex(-1);
    }
  }, [searchQuery, searchMode, messages]);

  // Update renderItem to show image/video preview
  const renderItem = ({ item, index }: { item: any, index: number }) => {
    const isMe = currentUserId && item.sender === currentUserId;
    
    // Handle media URLs properly
    let mediaUrl = null;
    if (item.media) {
      // For optimistic messages (local files)
      if (item.is_optimistic || item.media.startsWith('file:')) {
        mediaUrl = item.media;
      } 
      // For all other cases, use getImageUrl helper which handles both relative and absolute URLs
      else {
        mediaUrl = getImageUrl(item.media);
      }
    }
    
    const isImage = item.media_type === 'image';
    const isVideo = item.media_type === 'video';
    const isMediaOnly = (mediaUrl && !item.message);
    const isHighlighted = searchMode && searchMatches[searchMatchIndex] === index;
    const isSelected = selectionMode && selectedMessages.includes(item.id);
    
    console.log('Rendering message:', { 
      id: item.id, 
      originalMedia: item.media,
      processedMediaUrl: mediaUrl, 
      mediaType: item.media_type,
      isOptimistic: item.is_optimistic || false,
      API_BASE_URL
    });
    
    // Message container with selection handling
    const messageContainer = (
      <TouchableOpacity
        activeOpacity={0.8}
        onLongPress={() => handleMessageLongPress(item)}
        onPress={() => {
          if (selectionMode) {
            toggleMessageSelection(item.id);
          }
        }}
        style={{ alignItems: isMe ? 'flex-end' : 'flex-start', marginBottom: 12, width: '100%' }}
      >
        <View style={[
          !isMediaOnly && {
            backgroundColor: isSelected 
              ? '#4a5568' // Dark selection color
              : (isHighlighted ? '#ffe066' : (isMe ? '#6C63FF' : '#F3F4F6')),
            borderRadius: 18,
            borderBottomRightRadius: isMe ? 6 : 18,
            borderBottomLeftRadius: isMe ? 18 : 6,
            paddingVertical: 12,
            paddingHorizontal: 16,
            maxWidth: '80%',
            minWidth: 60,
            shadowColor: '#000',
            shadowOpacity: 0.04,
            shadowRadius: 2,
            elevation: 1,
          },
          isSelected && {
            borderWidth: 2,
            borderColor: '#3182ce', // Selection border color
          }
        ]}>
          {mediaUrl && isImage ? (
            <TouchableOpacity onPress={() => setMediaPreview({ uri: mediaUrl, type: 'image' })}>
              <View style={{ 
                width: 180, 
                height: 180, 
                borderRadius: 12,
                marginBottom: item.message ? 6 : 0,
                backgroundColor: '#18181b',
                justifyContent: 'center',
                alignItems: 'center',
                overflow: 'hidden',
                position: 'relative'
              }}>
                <ActivityIndicator size="large" color="#6366f1" style={{position: 'absolute'}} />
                <Image 
                  source={{ uri: mediaUrl }} 
                  style={{ 
                    width: 180, 
                    height: 180, 
                    borderRadius: 12
                  }} 
                  resizeMode="cover"
                  onError={(error) => {
                    console.log('Image load error:', error.nativeEvent);
                    console.log('Failed URL:', mediaUrl);
                    console.log('Original media path:', item.media);
                    console.log('API_BASE_URL:', API_BASE_URL);
                  }}
                  onLoad={() => {
                    console.log('Image loaded successfully:', mediaUrl);
                  }}
                />
              </View>
            </TouchableOpacity>
          ) : null}
          
          {mediaUrl && isVideo ? (
            <TouchableOpacity onPress={() => setMediaPreview({ uri: mediaUrl, type: 'video' })}>
              <View style={{ 
                width: 180, 
                height: 180, 
                borderRadius: 12,
                marginBottom: item.message ? 6 : 0,
                backgroundColor: '#18181b',
                justifyContent: 'center',
                alignItems: 'center',
                overflow: 'hidden',
                position: 'relative'
              }}>
                <VideoPlayer 
                   uri={mediaUrl}
                   style={{ 
                     width: 180, 
                     height: 180, 
                     borderRadius: 12
                   }} 
                 />
                <View style={{ 
                  position: 'absolute', 
                  backgroundColor: 'rgba(0,0,0,0.3)', 
                  borderRadius: 20, 
                  padding: 8,
                  zIndex: 10
                }}>
                  <Ionicons name="play" size={24} color="#fff" />
                </View>
              </View>
            </TouchableOpacity>
          ) : null}
          
          {item.message ? (
            <Text style={{ color: isMe ? '#fff' : '#23232b', fontSize: 16 }}>
              {item.message}
            </Text>
          ) : null}
          </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
          <Text style={{ fontSize: 11, color: '#A1A1AA', marginRight: 2 }}>
            {item.timestamp ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
          </Text>
          {isMe && <Tick status={item.status} />}
        </View>
      </TouchableOpacity>
    );
    
    return messageContainer;
  };

  // --- UI rendering with Ready.AI structure ---
  const themeClasses = {
    bg: theme === 'dark' ? { backgroundColor: '#18181b' } : { backgroundColor: '#f8fafc' },
    header: theme === 'dark' ? { backgroundColor: '#23232b' } : { backgroundColor: '#fff' },
    text: theme === 'dark' ? { color: '#f3f4f6' } : { color: '#1f2937' },
    inputBg: theme === 'dark' ? { backgroundColor: '#23232b' } : { backgroundColor: '#fff' },
  };

  if (isBlockedByMe) {
    return (
      <SafeAreaView style={[{ flex: 1 }, themeClasses.bg]}>
        <View style={themedStyles.header}>
          <Image
            source={require('../assets/placeholder-profile.png')}
            style={themedStyles.avatar}
          />
          <View style={{ flex: 1 }}>
            <Text style={themedStyles.username}>Unknown Person</Text>
          </View>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <Ionicons name="lock-closed-outline" size={48} color="#ef4444" style={{ marginBottom: 16 }} />
          <Text style={{ color: '#ef4444', fontSize: 18, fontWeight: 'bold', marginBottom: 8 }}>
            You blocked this user.
          </Text>
          <Text style={{ color: theme === 'dark' ? '#a1a1aa' : '#6b7280', fontSize: 15, textAlign: 'center', maxWidth: 280, marginBottom: 24 }}>
            You cannot chat with this user because you blocked them. Unblock from Settings to resume chatting.
          </Text>
          <TouchableOpacity style={{ backgroundColor: '#fbbf24', borderRadius: 20, paddingHorizontal: 24, paddingVertical: 12 }} onPress={handleUnblock}>
            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>Unblock</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <PaperProvider>
      <SafeAreaView style={[{ flex: 1 }, themeClasses.bg]}>
      {/* Header */}
        <View style={[{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: theme === 'dark' ? '#23232b' : '#ECECEC', elevation: 1 }, themeClasses.header]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 12 }}>
            <Ionicons name="arrow-back" size={26} color={'#6C63FF'} />
        </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('UserProfileDetail', { userId, username: otherUsername })}
            style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
          >
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#6C63FF', justifyContent: 'center', alignItems: 'center', marginRight: 12 }}>
              {otherPhoto ? (
                <Image source={getProfileImageSource(otherPhoto) || require('../assets/placeholder-profile.png')} style={{ width: 44, height: 44, borderRadius: 22 }} />
              ) : (
                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 20 }}>{otherUsername?.[0]?.toUpperCase() || '?'}</Text>
              )}
            </View>
        <View style={{ flex: 1 }}>
              <Text style={[{ fontSize: 17, fontWeight: 'bold' }, themeClasses.text]}>{otherUsername}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isUserOnline ? '#10b981' : '#A1A1AA', marginRight: 6 }} />
                <Text style={{ color: isUserOnline ? '#10b981' : '#A1A1AA', fontSize: 13, fontWeight: '500' }}>{isUserOnline ? 'Online' : 'Offline'}</Text>
                {/* WebSocket connection status */}
                <View style={{ marginLeft: 8, flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ 
                    width: 6, 
                    height: 6, 
                    borderRadius: 3, 
                    backgroundColor: connectionStatus === 'connected' ? '#10b981' : connectionStatus === 'connecting' ? '#f59e0b' : '#ef4444',
                    marginRight: 4
                  }} />
                  <Text style={{ 
                    color: connectionStatus === 'connected' ? '#10b981' : connectionStatus === 'connecting' ? '#f59e0b' : '#ef4444', 
                    fontSize: 11, 
                    fontWeight: '500' 
                  }}>
                    {connectionStatus === 'connected' ? 'Live' : connectionStatus === 'connecting' ? 'Connecting' : 'Offline'}
                  </Text>
                </View>
        </View>
            </View>
          </TouchableOpacity>
          <Menu
            visible={menuVisible}
            onDismiss={() => setMenuVisible(false)}
            anchor={
              <TouchableOpacity style={{ padding: 4 }} onPress={() => setMenuVisible(true)}>
                <MaterialCommunityIcons name="dots-vertical" size={24} color="#A1A1AA" />
              </TouchableOpacity>
            }
          >
            <Menu.Item onPress={handleBlockUser} title="Block User" leadingIcon="block-helper" />
            <Menu.Item onPress={handleClearChat} title="Clear Chat" leadingIcon="delete-outline" />
            <Menu.Item onPress={handleSearch} title="Search" leadingIcon="magnify" />
          </Menu>
      </View>

      {/* Messages */}
        <View style={{ flex: 1, paddingHorizontal: 12, paddingTop: 0, paddingBottom: 8 }}>
        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator size="large" color="#6C63FF" />
          </View>
        ) : (
            <>
              {searchMode && (
                <View style={{ padding: 12, backgroundColor: theme === 'dark' ? '#23232b' : '#fff', borderBottomWidth: 1, borderBottomColor: theme === 'dark' ? '#23232b' : '#ECECEC', flexDirection: 'row', alignItems: 'center' }}>
                  <PaperTextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search messages..."
                    mode="outlined"
                    style={{ backgroundColor: theme === 'dark' ? '#18181b' : '#f3f4f6', flex: 1, color: theme === 'dark' ? '#f3f4f6' : '#23232b' }}
                    right={<PaperTextInput.Icon icon="close" onPress={() => setSearchMode(false)} />}
                    autoFocus
                  />
                  {searchMatches.length > 1 && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8 }}>
                      <TouchableOpacity onPress={() => {
                        if (searchMatches.length > 0) {
                          const prev = (searchMatchIndex - 1 + searchMatches.length) % searchMatches.length;
                          setSearchMatchIndex(prev);
                          flatListRef.current?.scrollToIndex({ index: searchMatches[prev], animated: true });
                        }
                      }}>
                        <MaterialCommunityIcons name="chevron-up" size={28} color="#6C63FF" />
                      </TouchableOpacity>
                      <Text style={{ marginHorizontal: 4, color: '#6C63FF', fontWeight: 'bold' }}>{searchMatchIndex + 1}/{searchMatches.length}</Text>
                      <TouchableOpacity onPress={() => {
                        if (searchMatches.length > 0) {
                          const next = (searchMatchIndex + 1) % searchMatches.length;
                          setSearchMatchIndex(next);
                          flatListRef.current?.scrollToIndex({ index: searchMatches[next], animated: true });
                        }
                      }}>
                        <MaterialCommunityIcons name="chevron-down" size={28} color="#6C63FF" />
                      </TouchableOpacity>
                    </View>
                  )}
                  {searchQuery && searchMatches.length === 0 && (
                    <Text style={{ color: '#ef4444', marginLeft: 8 }}>No results</Text>
                  )}
                </View>
              )}
              
              {/* Selection Mode Header */}
              {selectionMode && (
                <View style={{ padding: 12, backgroundColor: '#3182ce', borderBottomWidth: 1, borderBottomColor: '#ECECEC', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TouchableOpacity onPress={exitSelectionMode} style={{ marginRight: 12 }}>
                      <Ionicons name="close" size={24} color="#fff" />
                    </TouchableOpacity>
                    <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>
                      {selectedMessages.length} selected
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row' }}>
                    <TouchableOpacity 
                      onPress={selectAllUserMessages}
                      style={{ marginRight: 16 }}
                    >
                      <Ionicons name="checkmark-done" size={24} color="#fff" />
                    </TouchableOpacity>
                    {selectedMessages.length > 0 && (
                      <TouchableOpacity onPress={handleDeleteSelectedMessages}>
                        <Ionicons name="trash-outline" size={24} color="#fff" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
              <FlatList
  ref={flatListRef}
  data={messages}
  renderItem={renderItem}
  keyExtractor={(item: any, idx: number) => idx.toString()}
  contentContainerStyle={{ paddingVertical: 8, paddingBottom: 32 }}
  style={{ flex: 1 }}
  keyboardShouldPersistTaps="always"
  extraData={searchIndex}
  onScroll={event => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    // WhatsApp-like: user is near bottom if within 100px of end
    const paddingToBottom = 100;
    const isAtBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - paddingToBottom;
    setIsNearBottom(isAtBottom);
  }}
  onContentSizeChange={() => {
    // Always scroll to bottom if user is near bottom or on open
    if ((isNearBottom || !hasScrolledToEndInitially.current) && messages.length > 0) {
      flatListRef.current?.scrollToEnd({ animated: true });
      hasScrolledToEndInitially.current = true;
    }
  }}
/>

            </>
        )}
        {isTyping && typingUserId && typingUserId !== currentUserId && (
          <View style={{ paddingLeft: 24, paddingBottom: 2 }}>
              <Text style={{ color: '#6C63FF', fontSize: 14, fontStyle: 'italic' }}>{otherUsername || 'User'} is typing...</Text>
          </View>
        )}
      </View>

      {/* Message Input - Hidden when in selection mode */}
        {!selectionMode && (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 28, margin: 10, paddingHorizontal: 12, paddingVertical: 6, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 2, elevation: 2 }}>
              <TouchableOpacity style={{ padding: 6 }} onPress={handleAttachment}>
                <MaterialCommunityIcons name="paperclip" size={24} color="#A1A1AA" />
              </TouchableOpacity>
              <TextInput
                style={{ flex: 1, fontSize: 16, backgroundColor: '#F3F4F6', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginHorizontal: 8, color: '#23232b' }}
                value={input}
                onChangeText={handleTyping}
                placeholder="Message..."
                editable={!isBlockedByMe && !hasBlockedMe}
                placeholderTextColor={'#A1A1AA'}
                returnKeyType="send"
                onSubmitEditing={handleSend}
              />
              <TouchableOpacity 
                style={{ 
                  backgroundColor: '#6C63FF', 
                  borderRadius: 20, 
                  padding: 10, 
                  marginLeft: 4 
                }} 
                onPress={handleSend} 
                disabled={!input.trim() || !wsConnected || sending || isBlockedByMe || hasBlockedMe}
              >
                <MaterialCommunityIcons name="send" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        )}
        {mediaPreview && (
          <Modal visible transparent animationType="fade">
            <TouchableWithoutFeedback onPress={() => setMediaPreview(null)}>
              <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center' }}>
                {mediaPreview.type === 'image' ? (
                  <View style={{ width: '90%', height: '60%', borderRadius: 16, backgroundColor: '#18181b', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
                    <ActivityIndicator size="large" color="#6366f1" style={{position: 'absolute'}} />
                    <Image 
                      source={{ uri: mediaPreview.uri }} 
                      style={{ width: '100%', height: '100%', borderRadius: 16 }} 
                      resizeMode="contain" 
                      onError={(error) => {
                        console.log('Preview image load error:', error.nativeEvent);
                        console.log('Failed preview URL:', mediaPreview.uri);
                      }}
                      onLoad={() => {
                        console.log('Preview image loaded successfully:', mediaPreview.uri);
                      }}
                    />
                  </View>
                ) : (
                  <View style={{ width: '90%', height: '60%', borderRadius: 16, backgroundColor: '#18181b', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
                    <ActivityIndicator size="large" color="#6366f1" style={{position: 'absolute'}} />
                    <VideoPlayer 
                      uri={mediaPreview.uri} 
                      style={{ width: '100%', height: '100%' }} 
                      paused={false} 
                    />
                  </View>
                )}
              </View>
            </TouchableWithoutFeedback>
          </Modal>
        )}
        {photoReview && (
          <Modal visible transparent animationType="slide">
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' }}>
              <Image source={{ uri: photoReview.uri }} style={{ width: '90%', height: '60%', borderRadius: 16 }} resizeMode="contain" />
              <View style={{ flexDirection: 'row', marginTop: 24 }}>
                <Button mode="outlined" onPress={async () => {
                  // Crop: open crop UI
                  const cropped = await ImageManipulator.manipulateAsync(photoReview.uri, [{ crop: { originX: 0, originY: 0, width: 300, height: 300 } }], { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG });
                  setPhotoReview({ uri: cropped.uri });
                }} style={{ marginRight: 12 }} labelStyle={{ color: '#6C63FF' }}>Crop</Button>
                <Button mode="outlined" onPress={() => setPhotoReview(null)} style={{ marginRight: 12 }} labelStyle={{ color: '#A1A1AA' }}>Cancel</Button>
                <Button mode="contained" onPress={() => { sendMediaMessage(photoReview.uri, 'image'); setPhotoReview(null); }} labelStyle={{ color: '#fff' }}>Send</Button>
              </View>
            </View>
          </Modal>
        )}
        {mediaReview && (
          <Modal visible transparent animationType="slide">
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' }}>
              {mediaReview.type === 'image' ? (
                <View style={{ width: '90%', height: '60%', borderRadius: 16, backgroundColor: '#18181b', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
                  <ActivityIndicator size="large" color="#6366f1" style={{position: 'absolute'}} />
                  <Image 
                    source={{ uri: mediaReview.uri }} 
                    style={{ width: '100%', height: '100%', borderRadius: 16 }} 
                    resizeMode="contain" 
                    onError={(error) => {
                      console.log('Media review image load error:', error.nativeEvent);
                      console.log('Failed media review URL:', mediaReview.uri);
                    }}
                    onLoad={() => {
                      console.log('Media review image loaded successfully:', mediaReview.uri);
                    }}
                  />
                </View>
              ) : (
                <View style={{ width: '90%', height: '60%', borderRadius: 16, backgroundColor: '#18181b', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
                  <ActivityIndicator size="large" color="#6366f1" style={{position: 'absolute'}} />
                  <VideoPlayer 
                    uri={mediaReview.uri} 
                    style={{ width: '100%', height: '100%' }} 
                    paused={false} 
                  />
                </View>
              )}
              <View style={{ flexDirection: 'row', marginTop: 24 }}>
                {mediaReview.type === 'image' && (
                  <Button mode="outlined" onPress={async () => {
                    const cropped = await ImageManipulator.manipulateAsync(mediaReview.uri, [{ crop: { originX: 0, originY: 0, width: 300, height: 300 } }], { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG });
                    setMediaReview({ uri: cropped.uri, type: 'image' });
                  }} style={{ marginRight: 12 }} labelStyle={{ color: '#6C63FF' }}>Crop</Button>
                )}
                <Button mode="outlined" onPress={() => setMediaReview(null)} style={{ marginRight: 12 }} labelStyle={{ color: '#A1A1AA' }}>Cancel</Button>
                <Button mode="contained" onPress={() => { sendMediaMessage(mediaReview.uri, mediaReview.type); setMediaReview(null); }} labelStyle={{ color: '#fff' }}>Send</Button>
              </View>
            </View>
          </Modal>
        )}
        <Portal>
          <PaperModal visible={attachmentSheetVisible} onDismiss={() => setAttachmentSheetVisible(false)} contentContainerStyle={{ backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 24, position: 'absolute', bottom: 0, left: 0, right: 0 }}>
            <Button icon="camera" mode="text" onPress={() => handleAttachmentOption('photo')} style={{ marginBottom: 8 }} labelStyle={{ color: '#6C63FF', fontSize: 17 }}>Take Photo</Button>
            <Button icon="image" mode="text" onPress={() => handleAttachmentOption('image')} style={{ marginBottom: 8 }} labelStyle={{ color: '#6C63FF', fontSize: 17 }}>Choose Image</Button>
            <Button icon="video" mode="text" onPress={() => handleAttachmentOption('video')} style={{ marginBottom: 8 }} labelStyle={{ color: '#6C63FF', fontSize: 17 }}>Choose Video</Button>
            <Button mode="text" onPress={() => setAttachmentSheetVisible(false)} labelStyle={{ color: '#A1A1AA', fontSize: 17 }}>Cancel</Button>
          </PaperModal>
        </Portal>
    </SafeAreaView>
    </PaperProvider>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#eee', backgroundColor: '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4 },
  avatar: { width: 44, height: 44, borderRadius: 22, marginRight: 12, borderWidth: 1, borderColor: '#e5e7eb' },
  username: { fontSize: 18, fontWeight: 'bold', color: '#1f2937' },
  statusDot: { width: 12, height: 12, borderRadius: 6, marginLeft: 8 },
  connectionStatus: { marginLeft: 12, color: '#f59e42', fontSize: 13, fontWeight: '600' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  messagesList: { padding: 16, paddingBottom: 32 },
  bubble: { flexDirection: 'row', maxWidth: '90%', marginBottom: 12, padding: 16, borderRadius: 24, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 1, alignItems: 'flex-end' },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: '#e0e7ff', borderTopRightRadius: 8 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: '#f3f4f6', borderTopLeftRadius: 8 },
  bubbleAvatar: { width: 28, height: 28, borderRadius: 14, marginRight: 8, borderWidth: 1, borderColor: '#e5e7eb' },
  bubbleText: { fontSize: 16, color: '#1f2937' },
  bubbleMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, justifyContent: 'flex-end' },
  bubbleTime: { fontSize: 11, color: '#6b7280', marginRight: 2 },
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

const stylesDark = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#27272a', backgroundColor: '#23232b', elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4 },
  avatar: { width: 44, height: 44, borderRadius: 22, marginRight: 12, borderWidth: 1, borderColor: '#444' },
  username: { fontSize: 18, fontWeight: 'bold', color: '#f3f4f6' },
  statusDot: { width: 12, height: 12, borderRadius: 6, marginLeft: 8 },
  connectionStatus: { marginLeft: 12, color: '#f59e42', fontSize: 13, fontWeight: '600' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  messagesList: { padding: 16, paddingBottom: 32 },
  bubble: { flexDirection: 'row', maxWidth: '90%', marginBottom: 12, padding: 16, borderRadius: 24, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, elevation: 1, alignItems: 'flex-end' },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: '#3730a3', borderTopRightRadius: 8 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: '#27272a', borderTopLeftRadius: 8 },
  bubbleAvatar: { width: 28, height: 28, borderRadius: 14, marginRight: 8, borderWidth: 1, borderColor: '#444' },
  bubbleText: { fontSize: 16, color: '#f3f4f6' },
  bubbleMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, justifyContent: 'flex-end' },
  bubbleTime: { fontSize: 11, color: '#a1a1aa', marginRight: 2 },
  readReceipt: { fontSize: 13, color: '#10b981', fontWeight: 'bold' },
  typingIndicatorRow: { paddingLeft: 24, paddingBottom: 2 },
  typingIndicator: { color: '#6366f1', fontSize: 14, fontStyle: 'italic' },
  inputRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#27272a', backgroundColor: '#23232b' },
  input: { flex: 1, fontSize: 16, backgroundColor: '#18181b', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, marginRight: 8, borderWidth: 1, borderColor: '#444', elevation: 1, color: '#f3f4f6' },
  sendBtn: { backgroundColor: '#ec4899', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 12, elevation: 1 },
  sendBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  statusDotOnline: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#10b981', marginRight: 6 },
  onlineText: { color: '#10b981', fontSize: 13, fontWeight: '600' },
  lastSeenText: { color: '#a1a1aa', fontSize: 13, fontStyle: 'italic' },
});

export default ChatRoomScreen;