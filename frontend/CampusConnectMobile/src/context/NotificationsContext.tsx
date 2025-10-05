import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { DeviceEventEmitter } from 'react-native';

import api from '../utils/api';
import { Platform, AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Cache } from '../utils/cache';
import { SecureKV } from '../utils/secureStorage';

interface Notification {
  id: number;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface NotificationsContextType {
  notifications: Notification[];
  unreadCount: number;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: number) => Promise<void>;
  addNotification: (notif: Notification) => void;
  unreadChatUsersCount: number;
  setUnreadChatUsersCount: (count: number) => void;
  unreadLikedByCount: number;
  setUnreadLikedByCount: (count: number) => void;
  refreshBadgeCounts: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);

export const NotificationsProvider = ({ children }: { children: ReactNode }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadChatUsersCount, setUnreadChatUsersCount] = useState(0);
  const [unreadLikedByCount, setUnreadLikedByCount] = useState(0);
  // Track distinct matches that currently have unread messages (optimistic)
  const unreadMatchIdsRef = React.useRef<Set<number>>(new Set());
  
  // Load cached notifications and badge counts instantly
  useEffect(() => {
    (async () => {
      try {
        const cachedNotifs = await Cache.get<Notification[]>('@cache_notifications_list');
        if (Array.isArray(cachedNotifs)) setNotifications(cachedNotifs);
        const cachedUnread = await Cache.get<number>('@cache_notifications_unread_count');
        if (typeof cachedUnread === 'number') setUnreadCount(cachedUnread);
        const cachedBadgeChat = await Cache.get<number>('@cache_unread_chat_users_count');
        if (typeof cachedBadgeChat === 'number') setUnreadChatUsersCount(cachedBadgeChat);
        const cachedBadgeLiked = await Cache.get<number>('@cache_unread_liked_by_count');
        if (typeof cachedBadgeLiked === 'number') setUnreadLikedByCount(cachedBadgeLiked);
      } catch {}
    })();
  }, []);
  // Listen for forceLogout event to clear notifications state
  useEffect(() => {
    const logoutListener = DeviceEventEmitter.addListener('forceLogout', () => {
      setNotifications([]);
      setUnreadCount(0);
      setUnreadChatUsersCount(0);
      setUnreadLikedByCount(0);
      unreadMatchIdsRef.current.clear();
    });
    
    // Listen for refreshAfterRead event to update badge counts
    const readListener = DeviceEventEmitter.addListener('refreshAfterRead', () => {
      if (__DEV__) console.log('[NotificationsContext] refreshAfterRead event received, refreshing badge counts');
      refreshBadgeCounts();
    });
    
    // Listen for refreshChatList event to update badge counts
    const chatListListener = DeviceEventEmitter.addListener('refreshChatList', () => {
      if (__DEV__) console.log('[NotificationsContext] refreshChatList event received, refreshing badge counts');
      refreshBadgeCounts();
    });
    
    // Listen for refreshNotifications event to fetch new notifications
    const notificationsListener = DeviceEventEmitter.addListener('refreshNotifications', () => {
      if (__DEV__) console.log('[NotificationsContext] refreshNotifications event received, fetching notifications');
      fetchNotifications();
    });
    // When a chat is opened, clear optimistic unread for that match
    const chatOpenedListener = DeviceEventEmitter.addListener('chatOpened', (evt: any) => {
      const matchId = evt?.matchId;
      if (!matchId) return;
      if (unreadMatchIdsRef.current.has(matchId)) {
        unreadMatchIdsRef.current.delete(matchId);
        setUnreadChatUsersCount(unreadMatchIdsRef.current.size);
      }
    });
    
    return () => {
      logoutListener.remove();
      readListener.remove();
      chatListListener.remove();
      notificationsListener.remove();
      chatOpenedListener.remove();
    };
  }, []);

  // Debug: Log all badge state changes
  useEffect(() => {
    if (__DEV__) console.log('[NotificationsContext] unreadChatUsersCount changed:', unreadChatUsersCount);
  }, [unreadChatUsersCount]);
  useEffect(() => {
    if (__DEV__) console.log('[NotificationsContext] unreadLikedByCount changed:', unreadLikedByCount);
  }, [unreadLikedByCount]);

  // Correct function declaration
const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications/');
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unread_count || 0);
      // Persist cache for 10 minutes
      Cache.set('@cache_notifications_list', res.data.notifications || [], 10 * 60 * 1000);
      Cache.set('@cache_notifications_unread_count', res.data.unread_count || 0, 10 * 60 * 1000);
    } catch (err) {}
  };

  const markAsRead = async (id: number) => {
    try {
      await api.post('/notifications/mark-read/', { id });
      setNotifications((prev) => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {}
  };

  const addNotification = (notif: Notification) => {
    setNotifications((prev) => [notif, ...prev]);
    setUnreadCount((prev) => prev + 1);
  };

  // Separate function to refresh badge counts
  const refreshBadgeCounts = async () => {
    try {
      if (__DEV__) console.log('[NotificationsContext] Refreshing badge counts...');
      // WhoLikedYou badge
      const { swipeAPI } = await import('../utils/swipe-api');
      const whoLikedRes = await swipeAPI.getWhoLikedYou();
      if (__DEV__) console.log('[NotificationsContext] whoLikedRes.data:', whoLikedRes.data);
      const likedByCount = whoLikedRes.data?.hidden_count || 0;
      setUnreadLikedByCount((prev) => {
        if (prev !== likedByCount) {
          if (__DEV__) console.log(`[NotificationsContext] setUnreadLikedByCount: ${prev} -> ${likedByCount}`);
        }
        return likedByCount;
      });
      // Chat badge
      const chatRes = await api.get('/matching/matches/');
      if (__DEV__) console.log('[NotificationsContext] chatRes.data:', chatRes.data);
      const matchesList = chatRes.data.matches || [];
      // Rebuild unread matches set from server truth
      const newSet = new Set<number>();
      for (const m of matchesList) {
        if (m.unread_count > 0 && typeof m.match_id === 'number') newSet.add(m.match_id);
      }
      unreadMatchIdsRef.current = newSet;
      const unreadUsers = newSet.size;
      setUnreadChatUsersCount((prev) => {
        if (prev !== unreadUsers) {
          if (__DEV__) console.log(`[NotificationsContext] setUnreadChatUsersCount: ${prev} -> ${unreadUsers}`);
        }
        return unreadUsers;
      });
      // Cache badge counts for 5 minutes
      Cache.set('@cache_unread_liked_by_count', likedByCount, 5 * 60 * 1000);
      Cache.set('@cache_unread_chat_users_count', unreadUsers, 5 * 60 * 1000);
      if (__DEV__) console.log(`[NotificationsContext] Badge counts updated: unreadLikedByCount=${likedByCount}, unreadChatUsersCount=${unreadUsers}`);
    } catch (err) {
      if (__DEV__) console.error('[NotificationsContext] Error refreshing badge counts:', err);
      setUnreadLikedByCount((prev) => {
        if (prev !== 0) {
          if (__DEV__) console.log(`[NotificationsContext] setUnreadLikedByCount: ${prev} -> 0 (error)`);
        }
        return 0;
      });
      setUnreadChatUsersCount((prev) => {
        if (prev !== 0) {
          if (__DEV__) console.log(`[NotificationsContext] setUnreadChatUsersCount: ${prev} -> 0 (error)`);
        }
        return 0;
      });
    }
  };

  // useEffect must come after function declarations so they are in scope
  React.useEffect(() => {
    fetchNotifications();
    // Initial badge count fetch
    refreshBadgeCounts();
    // Listen for app state changes to refresh badges when app becomes active
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        if (__DEV__) console.log('[NotificationsContext] App became active, refreshing badge counts');
        refreshBadgeCounts();
      }
    };
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    // WebSocket for real-time notifications
    let ws: WebSocket | null = null;
    (async () => {
      const access = await SecureKV.get('@jwt_access');
      const legacy = await SecureKV.get('@auth_token');
      const base = process.env.EXPO_PUBLIC_WS_URL || 'wss://campusconnect-hp1w.onrender.com';
      if (access || legacy) {
        const wsUrl = access
          ? `${base}/ws/notifications/?access=${encodeURIComponent(access)}`
          : `${base}/ws/notifications/?token=${encodeURIComponent(legacy!)}`;
        ws = new WebSocket(wsUrl);
        ws.onmessage = (event) => {
          if (__DEV__) console.log('[NotificationsContext][WebSocket] Message received');
          try {
            const data = JSON.parse(event.data);
            if (data.message) {
              // If it's a chat or like notification, refresh badge counts
              const msg = data.message.toLowerCase();
              // WhatsApp-like: update badge for any chat, message, like, liked, or notification event
              if (
                msg.includes('message') ||
                msg.includes('chat') ||
                msg.includes('like') ||
                msg.includes('liked') ||
                msg.includes('notification')
              ) {
                // For chat messages, immediately update the unreadChatUsersCount
                if (data.type === 'chat_message' && data.match_id) {
                  // Only increment if we're not in the chat room with this user
                  if (
                    !global.currentChatRoom ||
                    global.currentChatRoom.matchId !== data.match_id ||
                    global.currentChatRoom.userId !== data.sender_id
                  ) {
                    // Real-time per-match tracking to avoid double count
                    if (!unreadMatchIdsRef.current.has(data.match_id)) {
                      unreadMatchIdsRef.current.add(data.match_id);
                      setUnreadChatUsersCount(unreadMatchIdsRef.current.size);
                    }
                    // Inform ChatScreen to bump that chat's unread_count immediately
                    DeviceEventEmitter.emit('chatUnreadIncrement', { matchId: data.match_id });
                  }
                }
                
                // Still refresh badge counts for complete accuracy (but the UI will already be updated)
                refreshBadgeCounts();
                
                // Trigger chat list refresh in ChatScreen for real-time update
                if (__DEV__) console.log('[NotificationsContext][DeviceEventEmitter] Emitting refreshAfterSend');
                DeviceEventEmitter.emit('refreshAfterSend');
                if (__DEV__) console.log('[NotificationsContext][DeviceEventEmitter] Emitting refreshChatList');
                DeviceEventEmitter.emit('refreshChatList');
                
                // Foreground notification: Only show if not already in the relevant chat room
                if (data.type === 'chat_message' && data.message && data.match_id) {
                  
                  
                  // In-app banner: Only show if not in the relevant ChatRoom
                  if (
                    !global.currentChatRoom ||
                    global.currentChatRoom.matchId !== data.match_id ||
                    global.currentChatRoom.userId !== data.sender_id
                  ) {
                    const bannerPayload = {
                      title: data.sender_username ? `${data.sender_username}` : 'New Message',
                      message: data.message,
                      matchId: data.match_id,
                      userId: data.sender_id,
                      photo: data.sender_photo || null
                    };
                    if (__DEV__) console.log('[NotificationsContext][DEBUG] Preparing to emit showInAppBanner');
                    
                    try {
                      // Use setTimeout to ensure this runs after the current execution context
                      setTimeout(() => {
                        if (__DEV__) console.log('[NotificationsContext][DEBUG] Emitting showInAppBanner event');
                        DeviceEventEmitter.emit('showInAppBanner', bannerPayload);
                        if (__DEV__) console.log('[NotificationsContext][DEBUG] Successfully emitted showInAppBanner event');
                      }, 0);
                    } catch (error) {
                      if (__DEV__) console.error('[NotificationsContext][ERROR] Failed to emit showInAppBanner event:', error);
                    }
                  }
                }
              }
            }
          } catch {}
        };
      }
    })();
    return () => { 
      if (ws) ws.close(); 
      subscription?.remove();
    };
  }, []);

  return (
    <NotificationsContext.Provider value={{ 
      notifications, 
      unreadCount, 
      fetchNotifications, 
      markAsRead,
      addNotification,
      unreadChatUsersCount, 
      setUnreadChatUsersCount, 
      unreadLikedByCount, 
      setUnreadLikedByCount,
      refreshBadgeCounts
    }}>
      {children}
    </NotificationsContext.Provider>
  );
};

export const useNotifications = () => {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationsProvider');
  return ctx;
};