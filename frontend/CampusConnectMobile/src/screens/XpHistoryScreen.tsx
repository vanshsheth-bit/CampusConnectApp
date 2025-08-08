import React, { useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../utils/api';
import { useTheme } from '../context/ThemeContext';

const XP_HISTORY_CACHE_KEY = 'xp_history_cache_v1';

const XpHistoryScreen: React.FC = () => {
  const [xpHistory, setXpHistory] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [skeleton, setSkeleton] = useState(false);
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  useEffect(() => {
    let isMounted = true;
    // Listen for XP refresh event
    const sub = DeviceEventEmitter.addListener('refreshXPData', async () => {
      console.log('[XpHistoryScreen] refreshXPData event received, clearing cache and reloading');
      await AsyncStorage.removeItem(XP_HISTORY_CACHE_KEY);
      setLoading(true);
      setSkeleton(true);
      // Fetch fresh data
      api.get('/users/xp/history/').then(res => {
        if (isMounted) {
          setXpHistory(res.data || []);
          setLoading(false);
          AsyncStorage.setItem(XP_HISTORY_CACHE_KEY, JSON.stringify(res.data || []));
          setSkeleton(false);
        }
      }).catch(() => {
        if (isMounted) {
          setXpHistory([]);
          setLoading(false);
          setSkeleton(false);
        }
      });
    });
    // 1. Try to load cached XP history instantly
    AsyncStorage.getItem(XP_HISTORY_CACHE_KEY).then(cached => {
      if (cached && isMounted) {
        try {
          const parsed = JSON.parse(cached);
          setXpHistory(parsed);
          setLoading(false);
        } catch {
          setSkeleton(true);
        }
      } else {
        setSkeleton(true);
      }
    });
    // 2. Fetch fresh data in background
    api.get('/users/xp/history/').then(res => {
      if (isMounted) {
        setXpHistory(res.data || []);
        setLoading(false);
        AsyncStorage.setItem(XP_HISTORY_CACHE_KEY, JSON.stringify(res.data || []));
        setSkeleton(false);
      }
    }).catch(() => {
      if (isMounted) {
        setXpHistory([]);
        setLoading(false);
        setSkeleton(false);
      }
    });
    return () => { isMounted = false; };
  }, []);

  // Skeleton loader component
  const Skeleton = () => (
    <>
      {[1,2,3].map(i => (
        <View key={i} style={[themedStyles.card, {opacity: 0.5, backgroundColor: '#e5e7eb'}]}>
          <View style={{width: 110, height: 22, backgroundColor: '#c7d2fe', borderRadius: 6, marginBottom: 8}} />
          <View style={{width: 80, height: 16, backgroundColor: '#e0e7ff', borderRadius: 6, marginBottom: 8}} />
          <View style={{width: '80%', height: 14, backgroundColor: '#e0e7ff', borderRadius: 6}} />
        </View>
      ))}
    </>
  );

  return (
    <ScrollView style={themedStyles.container} contentContainerStyle={{ padding: 24 }}>
      <Text style={themedStyles.title}>XP History</Text>
      {skeleton ? (
        <Skeleton />
      ) : loading ? (
        <ActivityIndicator size="large" color="#4f46e5" style={{ marginTop: 40 }} />
      ) : xpHistory && xpHistory.length > 0 ? (
        xpHistory.map((x, idx) => (
          <View key={idx} style={themedStyles.card}>
            <Text style={themedStyles.amount}>{x.amount > 0 ? '+' : ''}{x.amount} XP</Text>
            <Text style={themedStyles.date}>{new Date(x.date).toLocaleString()}</Text>
            <Text style={themedStyles.desc}>{x.description}</Text>
          </View>
        ))
      ) : (
        <Text style={themedStyles.emptyText}>No XP history found.</Text>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  title: { fontSize: 22, fontWeight: 'bold', color: '#1a1a2e', marginBottom: 20 },
  card: {
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  amount: { fontSize: 18, fontWeight: 'bold', color: '#1a1a2e' },
  date: { fontSize: 14, color: '#6b7280', marginTop: 4 },
  desc: { fontSize: 15, color: '#4f46e5', marginTop: 4, fontWeight: '500' },
  emptyText: { color: '#6b7280', fontSize: 16, marginTop: 24, textAlign: 'center' },
});

const stylesDark = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#18181b' },
  title: { fontSize: 22, fontWeight: 'bold', color: '#f3f4f6', marginBottom: 20 },
  card: {
    backgroundColor: '#23232b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 1,
  },
  amount: { fontSize: 18, fontWeight: 'bold', color: '#f3f4f6' },
  date: { fontSize: 14, color: '#a1a1aa', marginTop: 4 },
  desc: { fontSize: 15, color: '#a5b4fc', marginTop: 4, fontWeight: '500' },
  emptyText: { color: '#a1a1aa', fontSize: 16, marginTop: 24, textAlign: 'center' },
});

export default XpHistoryScreen; 