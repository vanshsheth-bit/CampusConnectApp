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
import { SecureKV, migrateTokensToSecureStore } from '../utils/secureStorage';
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
import { WebSocketManager } from '../services/WebSocketManager';
import { AuthManager } from '../services/AuthManager';
import { getImageUrl } from '../utils/imageUtils';
import { FlatList } from 'react-native';
import VideoPlayer from '../components/VideoPlayer';
import { webSocketPool } from '../services/WebSocketPool';

const WS_BASE_URL = process.env.EXPO_PUBLIC_WS_URL || 'wss://campusconnect-backend-366k.onrender.com'; // <-- Production WebSocket URL

// Add tick icons
const Tick = ({ status }: { status: 'sent' | 'delivered' | 'read' | undefined }) => {
  const isRead = status === 'read';
  const color = isRead ? '#2563eb' : '#6b7280'; // blue for read, gray otherwise
  // 'sent' -> single, 'delivered'/'read' -> double
  const name = status === 'sent' ? 'checkmark' : 'checkmark-done';
  return <Ionicons name={name} size={16} color={color} style={{ marginLeft: 4 }} />;
};

// ADD THIS RIGHT AFTER ALL IMPORTS
// FIX 2: Helper to wait for WebSocket connection
const waitForCondition = (condition: () => boolean, timeout: number): Promise<boolean> => {
  return new Promise(resolve => {
    if (condition()) return resolve(true);
    const startTime = Date.now();
    const interval = setInterval(() => {
      if (condition()) {
        clearInterval(interval);
        resolve(true);
      } else if (Date.now() - startTime >= timeout) {
        clearInterval(interval);
        resolve(false);
      }
    }, 50); // Check every 50ms
  });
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
        // Backend returns `profile_photo`; use that if available
        if (res.data?.profile_photo) setOtherPhoto(res.data.profile_photo);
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
  // Track if user is near the bottom of the chat
  const [isNearBottom, setIsNearBottom] = useState(true);
  const hasInitiallyScrolled = useRef(false);
  const isSendingMessage = useRef(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [unreadCountInScroll, setUnreadCountInScroll] = useState(0);
  // Instant render from cached chat history for this user, then fetch fresh
  // useEffect(() => {
  //   if (!userId) return;
  //   let mounted = true;
  //   (async () => {
  //     try {
  //       const key = `@chat_history_${userId}`;
  //       const cached = await AsyncStorage.getItem(key);
  //       if (cached && mounted) {
  //         const snap = JSON.parse(cached);
  //         if (Array.isArray(snap?.messages)) {
  //           setMessages(snap.messages);
  //           setLoading(false); // show UI immediately
  //         }
  //       }
  //     } catch {}
  //     // Existing fetchHistory will refresh afterward
  //   })();
  //   return () => { mounted = false; };
  // }, [userId]);
  const [wsConnected, setWsConnected] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting'|'connected'|'disconnected'>('connecting');
  const [readStatus, setReadStatus] = useState<'unread'|'read'>('unread');
  const ws = useRef<WebSocket | null>(null); // retained for type, not used after manager
  const wsManagerRef = useRef<WebSocketManager | null>(null);
  // Change flatListRef type to React.RefObject<FlatList<any>>
  const flatListRef = useRef<FlatList<any>>(null);
  // Track if we've auto-scrolled to end on initial load
  //const hasScrolledToEndInitially = useRef(false);

  // For inverted lists, offset 0 corresponds to latest (bottom)
  // useEffect(() => {
  //   if (!hasScrolledToEndInitially.current && messages.length > 0 && flatListRef.current) {
  //     // Jump without animation to avoid flicker
  //     flatListRef.current.scrollToOffset({ offset: 0, animated: false });
  //     hasScrolledToEndInitially.current = true;
  //   }
  // }, [messages.length]);

  // Local header state for other user's identity, so we can refresh after unblock
  const [otherUsername, setOtherUsername] = useState<string | undefined>(username ?? undefined);
  const [otherPhoto, setOtherPhoto] = useState<string | undefined>(photo ?? undefined);

const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

// Always scroll to bottom when chatroom is focused (WhatsApp-like)
// useEffect(() => {
//   const unsubscribe = navigation.addListener('focus', () => {
//     setTimeout(() => {
//       if (flatListRef.current && messages.length > 0) {
//         flatListRef.current.scrollToEnd({ animated: false });
//         hasScrolledToEndInitially.current = true;
//       }
//     }, 100);
//   });
//   return unsubscribe;
// }, [navigation, messages.length]);

// Auto-scroll to latest message on initial load or when new message arrives and user is near bottom
// useEffect(() => {
//   if (messages.length > 0 && flatListRef.current) {
//     if (!hasScrolledToEndInitially.current || isNearBottom) {
//       try {
//         flatListRef.current.scrollToEnd({ animated: true });
//         hasScrolledToEndInitially.current = true;
//       } catch (e) {
//         // fail silently if ref is not ready
//       }
//     }
//   }
// }, [messages]);


// Instant render from cached chat history for this user, then fetch fresh
useEffect(() => {
  if (!userId) return;
  let mounted = true;
  (async () => {
    try {
      const key = `@chat_history_${userId}`;
      const cached = await AsyncStorage.getItem(key);
      if (cached && mounted) {
        const snap = JSON.parse(cached);
        if (Array.isArray(snap?.messages)) {
          setMessages(snap.messages);
          setLoading(false);
        }
      }
    } catch {}
  })();
  return () => { mounted = false; };
}, [userId]);

// UNIFIED SCROLL LOGIC - handles all scenarios
useEffect(() => {
  if (!flatListRef.current || messages.length === 0) return;
  
  const scrollToBottom = (animated: boolean = false) => {
    try {
      flatListRef.current?.scrollToOffset({ offset: 0, animated });
    } catch (e) {
      console.log('Scroll failed:', e);
    }
  };

  // Initial mount - scroll immediately without animation
  if (!hasInitiallyScrolled.current) {
    setTimeout(() => {
      scrollToBottom(false);
      hasInitiallyScrolled.current = true;
    }, 100);
    return;
  }

  // User just sent a message - scroll with animation
  if (isSendingMessage.current) {
    setTimeout(() => {
      scrollToBottom(true);
      isSendingMessage.current = false;
      setShowScrollToBottom(false);
      setUnreadCountInScroll(0);
    }, 150);
    return;
  }

  // New message arrived while near bottom - auto scroll
  if (isNearBottom) {
    setTimeout(() => {
      scrollToBottom(true);
      setUnreadCountInScroll(0);
    }, 100);
  } else {
    // User scrolled up, increment unread count for incoming messages
    const lastMessage = messages[messages.length - 1];
    if (lastMessage && lastMessage.sender !== currentUserId) {
      setUnreadCountInScroll(prev => prev + 1);
    }
  }
}, [messages.length, isNearBottom, currentUserId]);

// Navigation focus - scroll to bottom when returning to chat
useEffect(() => {
  const unsubscribe = navigation.addListener('focus', () => {
    if (messages.length > 0 && flatListRef.current) {
      setTimeout(() => {
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        hasInitiallyScrolled.current = true;
        setShowScrollToBottom(false);
        setUnreadCountInScroll(0);
        // Removed proactive read here to avoid read storms; reads will be sent from throttled paths
      }, 150);
    }
  });
  return unsubscribe;
}, [navigation, messages.length]);

  const insets = useSafeAreaInsets();
  const typingTimeout = useRef<NodeJS.Timeout | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Exponential backoff for reconnection (starts at 1s, caps at 30s)
  const reconnectDelayRef = useRef<number>(1000);
  const lastTypingSentRef = useRef<number>(0);
  const lastReadSentAtRef = useRef<number>(0);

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

  
  // Get current user ID from AsyncStorage
  useEffect(() => {
    const fetchUserId = async () => {
      const id = await AsyncStorage.getItem('user_id');
      if (id) setCurrentUserId(Number(id));
    };
    fetchUserId();
  }, []);

  // Helper: Group messages by date
  const getMessagesByDate = (messages: any[]) => {
    const groups: { [key: string]: any[] } = {};
    messages.forEach(msg => {
      const date = new Date(msg.timestamp);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      
      let dateKey: string;
      if (date.toDateString() === today.toDateString()) {
        dateKey = 'Today';
      } else if (date.toDateString() === yesterday.toDateString()) {
        dateKey = 'Yesterday';
      } else {
        dateKey = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
      
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(msg);
    });
    return groups;
  };

  // Helper: Check if messages should be grouped
  const shouldGroupWithPrevious = (currentMsg: any, previousMsg: any) => {
    if (!previousMsg || currentMsg.sender !== previousMsg.sender) return false;
    const currentTime = new Date(currentMsg.timestamp).getTime();
    const previousTime = new Date(previousMsg.timestamp).getTime();
    const timeDiff = currentTime - previousTime;
    return timeDiff < 120000; // 2 minutes
  };

  // Fetch chat history on mount
  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/chat/history/${userId}/`);
        const incoming = Array.isArray(res.data) ? res.data : [];
        // Replace local state with server history to avoid keeping stale optimistic/temp entries
        setMessages(
          [...incoming].sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          )
        );
        // Persist compact chat snapshot for instant next open
        try {
          const key = `@chat_history_${userId}`;
          await AsyncStorage.setItem(key, JSON.stringify({ messages: incoming }));
        } catch {}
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
        if (res.data?.profile_photo) setOtherPhoto(res.data.profile_photo);
      } catch (err: any) {
        if (err.response && err.response.status === 403) {
          setIsBlockedByMe(err.response.data.is_blocked_by_me || false);
          setHasBlockedMe(err.response.data.has_blocked_me || false);
        }
      }
    };
    fetchBlockStatus();
  }, [userId]);

  // WebSocket connection via WebSocketManager
  // FIX 6: Prevent duplicate WebSocket initialization
  const wsInitializedRef = useRef(false);

  // Stable handler references so off() can remove the exact same functions
  const wsHandlersRef = useRef<{
    onConnecting?: () => void;
    onOpen?: () => void;
    onClose?: () => void;
    onError?: (err: any) => void;
    onMessage?: (data: any) => void;
  }>({});

useEffect(() => {
  if (!matchId) return;
  if (wsInitializedRef.current) {
    console.log('[CHATROOM][WS] Already initialized, skipping');
    return;
  }
  wsInitializedRef.current = true;
  isUnmounting.current = false;

  const initWebSocket = async () => {
    try {
      console.log('[CHATROOM][WS][1] Starting WebSocket initialization for match:', matchId);
      console.log('[CHATROOM][WS][2] Waiting for AuthManager to be ready...');
      await AuthManager.getInstance().waitForReady();
      console.log('[CHATROOM][WS][3] AuthManager ready');
      console.log('[CHATROOM][WS][4] Getting valid token from AuthManager...');
      const auth = await AuthManager.getInstance().getValidToken();
      console.log('[CHATROOM][WS][5] AuthManager returned:', {
        scheme: auth.scheme,
        hasToken: !!auth.token,
        tokenLength: auth.token?.length || 0
      });
      if (!auth.token) {
        console.warn('[CHATROOM][WS][6] No token available, will retry in 1s');
        setTimeout(() => {
          if (!isUnmounting.current) {
            console.log('[CHATROOM][WS][7] Retrying WebSocket init...');
            wsInitializedRef.current = false;
            initWebSocket();
          }
        }, 1000);
        return;
      }
      console.log('[CHATROOM][WS][8] Creating WebSocketManager...');
      const manager = webSocketPool.get(matchId);
      wsManagerRef.current = manager;
      console.log('[CHATROOM][WS][9] WebSocketManager created');

      // Detach any previously registered listeners using stored refs
      try {
        if (wsHandlersRef.current.onConnecting) manager.off('connecting', wsHandlersRef.current.onConnecting);
        if (wsHandlersRef.current.onOpen)       manager.off('open',       wsHandlersRef.current.onOpen);
        if (wsHandlersRef.current.onClose)      manager.off('close',      wsHandlersRef.current.onClose);
        if (wsHandlersRef.current.onError)      manager.off('error',      wsHandlersRef.current.onError);
        if (wsHandlersRef.current.onMessage)    manager.off('message',    wsHandlersRef.current.onMessage);
      } catch {}

      // Define stable handler references
      const onConnecting = () => {
        console.log('[CHATROOM][WS][EVENT] CONNECTING');
        setConnectionStatus('connecting');
      };
      const onOpen = () => {
        console.log('[CHATROOM][WS][EVENT] OPEN - Connected successfully');
        setWsConnected(true);
        setConnectionStatus('connected');
      };
      const onClose = () => {
        console.log('[CHATROOM][WS][EVENT] CLOSE - Disconnected');
        setWsConnected(false);
        setConnectionStatus('disconnected');
      };
      const onError = (err: any) => {
        console.error('[CHATROOM][WS][EVENT] ERROR:', err);
        setConnectionStatus('disconnected');
      };
      const onMessage = (data: any) => {
        try {
          if (data?.type) console.log('[WebSocket][DEBUG] Received type:', data.type);
          switch (data.type) {
            case 'connected':
              console.log('[WebSocket] Server confirmed connection');
              break;
            case 'chat_message': {
              const t_before_setMessages = Date.now();
              console.log(`[CHATROOM][MSG] About to call setMessages at ${t_before_setMessages}`);
              setMessages(prev => {
                const serverMsg = data.message;
                const tempId = data.temp_id;
                const serverId = serverMsg?.id;
              
                // O(1) lookups by normalized string key
                const msgMap = new Map(prev.map(m => [String(m.id), m]));
              
                // If temp_id exists, replace optimistic message
                if (tempId && msgMap.has(String(tempId))) {
                  msgMap.delete(String(tempId));
                  if (serverId) {
                    msgMap.set(String(serverId), serverMsg);
                  }
                }
                // If server ID already exists, merge/update it
                else if (serverId && msgMap.has(String(serverId))) {
                  const existing = msgMap.get(String(serverId)) || {};
                  msgMap.set(String(serverId), { ...existing, ...serverMsg });
                }
                // Otherwise, add as new
                else if (serverId) {
                  msgMap.set(String(serverId), serverMsg);
                }
              
                // Back to sorted array (chronological)
                return Array.from(msgMap.values()).sort(
                  (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
                );
              });

              const t_after_setMessages = Date.now();
              console.log(
                `[CHATROOM][MSG] setMessages call completed at ${t_after_setMessages} (took ${t_after_setMessages - t_before_setMessages}ms)`
              );

              // Delivered/read logic
              if (data.message.receiver === currentUserId) {
                const isInThisChat = (global as any).currentChatRoom?.matchId === matchId;
                if (!isInThisChat) {
                  markMessageAsDelivered(data.message.id);
                } else {
                  const now = Date.now();
                  if (!lastReadSentAtRef.current || now - lastReadSentAtRef.current > 1000) {
                    try { wsManagerRef.current?.sendObj({ type: 'read' }); } catch {}
                    lastReadSentAtRef.current = now;
                  }
                }
              }
              break;
            }
            case 'typing':
              if (data.user_id !== currentUserId) {
                setIsTyping(data.is_typing);
                setTypingUserId(data.user_id);
                if (typingTimeout.current) clearTimeout(typingTimeout.current);
                if (data.is_typing) {
                  typingTimeout.current = setTimeout(() => {
                    setIsTyping(false);
                    setTypingUserId(null);
                  }, 3000);
                }
              }
              break;
            case 'status_update':
              setMessages(prev =>
                prev.map(msg => (msg.id === data.message_id ? { ...msg, status: data.status } : msg))
              );
              break;
            case 'user_status':
              if (data.user_id === userId) setIsUserOnline(data.status === 'online');
              break;
            case 'pong':
            case 'message_deleted':
              setMessages(prev => prev.filter(msg => msg.id !== parseInt(data.message_id)));
              if (selectionMode)
                setSelectedMessages(prev => prev.filter(id => id !== parseInt(data.message_id)));
              break;
            case 'messages_deleted':
              if (data.message_ids && Array.isArray(data.message_ids)) {
                setMessages(prev => prev.filter(msg => !data.message_ids.includes(msg.id)));
                if (selectionMode)
                  setSelectedMessages(prev => prev.filter(id => !data.message_ids.includes(id)));
                if (selectionMode && selectedMessages.every(id => data.message_ids.includes(id)))
                  setSelectionMode(false);
              }
              break;
            case 'message_ack':
              console.log('[WebSocket] Received message ACK for temp_id:', data.temp_id);
              if (data.temp_id && data.message) {
                setMessages(prev =>
                  prev.map(msg =>
                    msg.id === data.temp_id ? { ...msg, ...data.message, status: 'sent' } : msg
                  )
                );
              }
              break;
            case 'error':
              console.error('[WebSocket] Server error:', data.message);
              Alert.alert('Chat Error', data.message);
              break;
            default:
              console.log('[WebSocket] Unknown message type:', data.type);
          }
        } catch (e) {
          console.log('[WebSocket] message handler error', e);
        }
      };

            // Save handler refs so we can detach them later
            wsHandlersRef.current.onConnecting = onConnecting;
            wsHandlersRef.current.onOpen       = onOpen;
            wsHandlersRef.current.onClose      = onClose;
            wsHandlersRef.current.onError      = onError;
            wsHandlersRef.current.onMessage    = onMessage;
      
            // Register listeners with stable refs
            manager.on('connecting', wsHandlersRef.current.onConnecting);
            manager.on('open',       wsHandlersRef.current.onOpen);
            manager.on('close',      wsHandlersRef.current.onClose);
            manager.on('error',      wsHandlersRef.current.onError);
            manager.on('message',    wsHandlersRef.current.onMessage);
      

      if (!manager.isReady()) {
        console.log('[CHATROOM][WS][10] Starting WebSocket connection...');
      await manager.start();
        console.log('[CHATROOM][WS][11] WebSocket start() awaited');
      } else {
        console.log('[CHATROOM][WS] Manager already connected');
      }
    } catch (error) {
      console.error('[CHATROOM][WS][ERROR] Exception during init:', error);
      wsInitializedRef.current = false;
    }
  };

  initWebSocket();

  return () => {
    console.log('[CHATROOM][WS][CLEANUP] Unmounting, not stopping manager (pool-managed)');
    isUnmounting.current = true;
    wsInitializedRef.current = false;

    // Detach listeners using stored refs to avoid accumulation
    try {
      const m = wsManagerRef.current;
      if (m) {
        if (wsHandlersRef.current.onConnecting) m.off('connecting', wsHandlersRef.current.onConnecting);
        if (wsHandlersRef.current.onOpen)       m.off('open',       wsHandlersRef.current.onOpen);
        if (wsHandlersRef.current.onClose)      m.off('close',      wsHandlersRef.current.onClose);
        if (wsHandlersRef.current.onError)      m.off('error',      wsHandlersRef.current.onError);
        if (wsHandlersRef.current.onMessage)    m.off('message',    wsHandlersRef.current.onMessage);
      }
    } catch {}

    //try { wsManagerRef.current?.stop(); } catch {}
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    if (heartbeatIntervalRef.current) { clearInterval(heartbeatIntervalRef.current); heartbeatIntervalRef.current = null; }
    if (reconnectTimeoutRef.current) { clearTimeout(reconnectTimeoutRef.current); reconnectTimeoutRef.current = null; }
    tokenRetryAttemptsRef.current = 0;
  };
}, [matchId]);

  // Poll for partner's online status every 15 seconds
  useEffect(() => {
    if (!wsConnected || !wsManagerRef.current) return;
    const interval = setInterval(() => {
      wsManagerRef.current?.sendObj({ type: 'check_presence' });
    }, 15000);
    return () => clearInterval(interval);
  }, [wsConnected]);

  // Mark messages as read when user is active
  useEffect(() => {
    if (!wsManagerRef.current) return;
    if (messages.length === 0) return;
    const hasUnacked = messages.some(
      (msg: any) => msg.sender !== currentUserId && msg.status !== 'read'
    );
    const now = Date.now();
    if (hasUnacked && now - lastReadSentAtRef.current > 1000) {
      try { wsManagerRef.current.sendObj({ type: 'read' }); } catch {}
      lastReadSentAtRef.current = now;
      DeviceEventEmitter.emit('refreshAfterRead');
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
  //const prevMessagesLength = useRef(messages.length);
  // useEffect(() => {
  //   // Only auto-scroll if new message(s) arrived and user is near bottom
  //   if (messages.length > prevMessagesLength.current) {
  //     // If user is near bottom, scroll to end
  //     if (isNearBottom) {
  //       setTimeout(() => {
  //         flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  //       }, 100);
  //     }
  //   }
  //   prevMessagesLength.current = messages.length;
  // }, [messages, isNearBottom]);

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
    
    if (wsManagerRef.current && wsConnected) {
      const now = Date.now();
      if (isTypingNow) {
        // Only send typing indicator every  seconds to avoid flooding
        if (now - lastTypingSentRef.current > 2000) {
          wsManagerRef.current.sendObj({ type: 'typing', is_typing: true });
          lastTypingSentRef.current = now;
        }
      } else {
        // Immediately send "stopped typing" when input is cleared
        wsManagerRef.current.sendObj({ type: 'typing', is_typing: false });
        lastTypingSentRef.current = 0;
      }
    }
  };

  // Send message with optimistic UI and REST fallback
  // const handleSend = async () => {
  //   if (!input.trim() || sending) return;
  //   const messageText = input.trim();
  //   setInput('');
  //   setSending(true);
  // FIX 2: Wait for WebSocket before sending
const handleSend = async () => {
  if (!input.trim() || sending) return;
  const messageText = input.trim();
  setInput('');
  setSending(true);
  isSendingMessage.current = true;

  const tempMessageId = `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  const optimisticMessage = {
    id: tempMessageId,
    sender: currentUserId,
    receiver: userId,
    message: messageText,
    timestamp: new Date().toISOString(),
    status: 'sending',
    match_id: matchId,
    is_read: false,
    _isOptimistic: true
  };

  try {
    console.log('[WebSocket] Preparing to send message');

    // Add optimistic message immediately
    setMessages(prev => [...prev, optimisticMessage]);

    // FIX 2: Wait up to 800ms for WebSocket to be ready
    const wsReady = await waitForCondition(
      () => wsManagerRef.current?.isReady() === true,
      800
    );

    if (wsReady && wsManagerRef.current) {
      console.log('[WebSocket] Sending via WebSocket (confirmed ready)');
      wsManagerRef.current.sendObj({ 
        type: 'message', 
        message: messageText, 
        temp_id: tempMessageId 
      });
    } else {
      // WebSocket not ready after 0.8s, use REST API
      console.log('[REST] WebSocket not ready after 0.8s, using REST API');
      const response = await api.post('/chat/send/', { receiver_id: userId, message: messageText, temp_id: tempMessageId });
      
      if (response.data) {
        // Replace optimistic message with server response
        setMessages(prev => prev.map(msg => 
          msg.id === tempMessageId ? response.data : msg
        ));
        console.log('[REST] Message sent successfully via REST API');
      }
    }
    
    // Emit event to refresh chat list
    DeviceEventEmitter.emit('refreshAfterSend');
    
  } catch (error: any) {
    console.error('Error sending message:', error);
    
    // Mark message as failed
    setMessages(prev => prev.map(msg => 
      msg.id === tempMessageId 
        ? { ...msg, status: 'failed', _isFailed: true } 
        : msg
    ));
    
    isSendingMessage.current = false;
    
    // Show retry option
    Alert.alert(
      'Failed to send message', 
      'Would you like to retry?',
      [
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => {
            setMessages(prev => prev.filter(msg => msg.id !== tempMessageId));
          }
        },
        { 
          text: 'Retry', 
          onPress: () => {
            setInput(messageText);
            setMessages(prev => prev.filter(msg => msg.id !== tempMessageId));
          }
        }
      ]
    );
    
    return;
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
    isSendingMessage.current = true; // ADD THIS LINE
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
        // Replace optimistic safely. If WS already added the real message, just drop the optimistic.
        setMessages(prev => {
          const server = res.data;
          const exists = prev.some(m => String(m.id) === String(server.id));
          if (exists) {
            // Real message already present from WebSocket; remove optimistic
            return prev.filter(m => m.id === tempMessageId ? false : true);
          }
          // Replace optimistic with real
                    return prev.map(m => (m.id === tempMessageId ? server : m));
        });
        
        // Invalidate cache to force fresh fetch on next navigation
        try {
          const key = `@chat_history_${userId}`;
          await AsyncStorage.removeItem(key);
          console.log('[MediaUpload] Cache invalidated for next navigation');
        } catch {}
        // If WebSocket is connected, send a message to notify other clients
        if (wsConnected) {
          try {
            // Send a notification through WebSocket to ensure real-time updates
            wsManagerRef.current?.sendObj({ type: 'media_message_sent', message_id: res.data.id, media_type: type, timestamp: new Date().toISOString() });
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
      isSendingMessage.current = false; // ADD THIS LINE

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
        setOtherPhoto(res.data?.profile_photo ?? res.data?.photo);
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
  // Update renderItem to show image/video preview WITH GROUPING AND DATE SEPARATORS
  const renderItem = ({ item, index }: { item: any, index: number }) => {
    const isMe = currentUserId && item.sender === currentUserId;
    const reversedMessages = [...messages].reverse();
    const previousMsg = reversedMessages[index + 1];
    const isGrouped = shouldGroupWithPrevious(item, previousMsg);
    
    // Check if we need a date separator
    const showDateSeparator = !previousMsg || 
      new Date(item.timestamp).toDateString() !== new Date(previousMsg.timestamp).toDateString();
    
        // Handle media URLs properly
        let mediaUrl: string | null = null;
        if (item.media) {
          if (item.is_optimistic || item.media.startsWith('file:')) {
            mediaUrl = item.media;
          } else if (
            item.media.startsWith('http://') ||
            item.media.startsWith('https://') ||
            item.media.startsWith('/media/')
          ) {
            // Already a resolvable URL or /media path
            mediaUrl = getImageUrl(item.media);
          } else {
            // Bare Cloudinary public_id (e.g., chat_media/abc123). Build URL by media_type.
            const cloudName = 'dla3j8msj'; // keep in sync with your env if available
            if (item.media_type === 'image') {
              mediaUrl = `https://res.cloudinary.com/${cloudName}/image/upload/${item.media}`;
            } else if (item.media_type === 'video') {
              mediaUrl = `https://res.cloudinary.com/${cloudName}/video/upload/${item.media}`;
            } else {
              // Fallback: try helper
              mediaUrl = getImageUrl(item.media);
            }
          }
        }
    
    const isImage = item.media_type === 'image';
    const isVideo = item.media_type === 'video';
    const isMediaOnly = (mediaUrl && !item.message);
    const isHighlighted = searchMode && searchMatches[searchMatchIndex] === index;
    const isSelected = selectionMode && selectedMessages.includes(item.id);
    
    return (
      <>
        {/* Date Separator */}
        {showDateSeparator && (
          <View style={{ 
            alignItems: 'center', 
            marginVertical: 16,
            marginTop: index === 0 ? 8 : 16 
          }}>
            <View style={{ 
              backgroundColor: theme === 'dark' ? 'rgba(99, 99, 108, 0.3)' : 'rgba(0,0,0,0.08)',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 12
            }}>
              <Text style={{ 
                color: theme === 'dark' ? '#a1a1aa' : '#6b7280',
                fontSize: 12,
                fontWeight: '600'
              }}>
                {(() => {
                  const msgDate = new Date(item.timestamp);
                  const today = new Date();
                  const yesterday = new Date(today);
                  yesterday.setDate(yesterday.getDate() - 1);
                  
                  if (msgDate.toDateString() === today.toDateString()) return 'Today';
                  if (msgDate.toDateString() === yesterday.toDateString()) return 'Yesterday';
                  return msgDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                })()}
              </Text>
            </View>
          </View>
        )}
        
        {/* Message Bubble */}
        <TouchableOpacity
          activeOpacity={0.8}
          onLongPress={() => handleMessageLongPress(item)}
          onPress={() => {
            if (selectionMode) {
              toggleMessageSelection(item.id);
            }
          }}
          style={{ 
            alignItems: isMe ? 'flex-end' : 'flex-start',
            marginBottom: isGrouped ? 2 : 12,
            marginTop: isGrouped ? 0 : 4,
            width: '100%'
          }}
        >
          <View style={[
            !isMediaOnly && {
              backgroundColor: isSelected 
                ? '#4a5568'
                : (isHighlighted ? '#ffe066' : (isMe ? '#6C63FF' : '#F3F4F6')),
              borderRadius: 18,
              borderBottomRightRadius: isMe ? (isGrouped ? 18 : 6) : 18,
              borderBottomLeftRadius: isMe ? 18 : (isGrouped ? 18 : 6),
              borderTopRightRadius: 18,
              borderTopLeftRadius: 18,
              paddingVertical: 12,
              paddingHorizontal: 16,
              maxWidth: '80%',
              minWidth: 60,
              shadowColor: '#000',
              shadowOpacity: isGrouped ? 0.02 : 0.04,
              shadowRadius: 2,
              elevation: isGrouped ? 0 : 1,
            },
            isSelected && {
              borderWidth: 2,
              borderColor: '#3182ce',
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
          
          {!isGrouped && (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
              <Text style={{ fontSize: 11, color: '#A1A1AA', marginRight: 2 }}>
                {item.timestamp ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
              </Text>
              {isMe && <Tick status={item.status} />}
            </View>
          )}
        </TouchableOpacity>
      </>
    );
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
                  {connectionStatus !== 'connected' && (
                    <Text style={{ 
                      color: theme === 'dark' ? '#a1a1aa' : '#6b7280', 
                      fontSize: 11, 
                      fontWeight: '500' 
                    }}>
                      {connectionStatus === 'connecting' ? 'Connecting' : 'Offline'}
                    </Text>
                  )}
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
                data={[...messages].slice().reverse()}
                inverted
                maintainVisibleContentPosition={{ 
                  minIndexForVisible: 0, 
                  autoscrollToTopThreshold: 100
                }}
                renderItem={renderItem}
                keyExtractor={(item: any, idx: number) => String(item.id ?? item.temp_id ?? idx)}
                contentContainerStyle={{ paddingVertical: 8 }}
                ListFooterComponent={<View style={{ height: 32 }} />}
                style={{ flex: 1 }}
                keyboardShouldPersistTaps="always"
                initialNumToRender={20}
                maxToRenderPerBatch={10}
                windowSize={10}
                removeClippedSubviews={true}
                onScroll={({ nativeEvent }) => {
                  const offsetY = nativeEvent.contentOffset.y;
                  setIsNearBottom(offsetY <= 100);
                  setShowScrollToBottom(offsetY > 200);
                }}
                scrollEventThrottle={16}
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
        
        {/* Scroll to Bottom FAB */}
        {showScrollToBottom && (
          <TouchableOpacity
            style={{
              position: 'absolute',
              bottom: 90,
              right: 20,
              backgroundColor: '#6C63FF',
              width: 48,
              height: 48,
              borderRadius: 24,
              justifyContent: 'center',
              alignItems: 'center',
              elevation: 5,
              shadowColor: '#000',
              shadowOpacity: 0.25,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
            }}
            onPress={() => {
              flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
              setShowScrollToBottom(false);
              setUnreadCountInScroll(0);
            }}
          >
            <Ionicons name="chevron-down" size={24} color="#fff" />
            {unreadCountInScroll > 0 && (
              <View style={{
                position: 'absolute',
                top: -6,
                right: -6,
                backgroundColor: '#ef4444',
                borderRadius: 12,
                minWidth: 22,
                height: 22,
                justifyContent: 'center',
                alignItems: 'center',
                borderWidth: 2,
                borderColor: theme === 'dark' ? '#18181b' : '#f8fafc',
              }}>
                <Text style={{ 
                  color: '#fff', 
                  fontSize: 11, 
                  fontWeight: 'bold',
                  paddingHorizontal: 4
                }}>
                  {unreadCountInScroll > 99 ? '99+' : unreadCountInScroll}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        )}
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



