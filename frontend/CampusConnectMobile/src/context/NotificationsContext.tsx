import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import api from '../utils/api';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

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
}

const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);

export const NotificationsProvider = ({ children }: { children: ReactNode }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadChatUsersCount, setUnreadChatUsersCount] = useState(0);
  const [unreadLikedByCount, setUnreadLikedByCount] = useState(0);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications/');
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unread_count || 0);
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

  useEffect(() => {
    fetchNotifications();
    // On app load: fetch badge counts for WhoLikedYou and Chat
    const fetchBadgeCounts = async () => {
      try {
        // WhoLikedYou badge
        const { swipeAPI } = await import('../utils/swipe-api');
        const whoLikedRes = await swipeAPI.getWhoLikedYou();
        setUnreadLikedByCount(whoLikedRes.data?.hidden_count || 0);
        // Chat badge
        const chatRes = await api.get('/matching/matches/');
        const matchesList = chatRes.data.matches || [];
        const unreadUsers = matchesList.filter((m: any) => m.unread_count > 0).length;
        setUnreadChatUsersCount(unreadUsers);
      } catch (err) {
        setUnreadLikedByCount(0);
        setUnreadChatUsersCount(0);
      }
    };
    fetchBadgeCounts();
    // WebSocket for real-time notifications
    let ws: WebSocket | null = null;
    (async () => {
      const token = await AsyncStorage.getItem('token');
      if (token) {
        const wsUrl = `${process.env.EXPO_PUBLIC_WS_URL || 'wss://campusconnect-hp1w.onrender.com'}/ws/notifications/?token=${token}`;
        ws = new WebSocket(wsUrl);
        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.message) {
              addNotification({
                id: Date.now(),
                message: data.message,
                is_read: false,
                created_at: new Date().toISOString(),
              });
            }
          } catch {}
        };
      }
    })();
    return () => { if (ws) ws.close(); };
  }, []);

  return (
    <NotificationsContext.Provider value={{ notifications, unreadCount, fetchNotifications, markAsRead, addNotification, unreadChatUsersCount, setUnreadChatUsersCount, unreadLikedByCount, setUnreadLikedByCount }}>
      {children}
    </NotificationsContext.Provider>
  );
};

export const useNotifications = () => {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationsProvider');
  return ctx;
}; 