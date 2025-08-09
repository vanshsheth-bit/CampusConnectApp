import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import api from '../utils/api';
import { useTheme } from '../context/ThemeContext';

const XpHistoryScreen: React.FC = () => {
  const [xpPurchases, setXpPurchases] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    api.get('/payments/history/')
      .then(res => {
        if (!isMounted) return;
        // Filter for XP purchases: type === 'payment', currency === 'XP' or description includes 'XP'
        const all = res.data?.history || [];
        const xpPayments = all.filter((item: any) =>
          item.type === 'payment' &&
          (item.currency === 'XP' || (item.description && item.description.toLowerCase().includes('xp')))
        );
        setXpPurchases(xpPayments);
        setLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setXpPurchases([]);
        setLoading(false);
      });
    return () => { isMounted = false; };
  }, []);

  return (
    <ScrollView style={themedStyles.container} contentContainerStyle={{ padding: 24 }}>
      <Text style={themedStyles.title}>XP Purchase History</Text>
      {loading ? (
        <ActivityIndicator size="large" color="#4f46e5" style={{ marginTop: 40 }} />
      ) : xpPurchases && xpPurchases.length > 0 ? (
        xpPurchases.map((x, idx) => (
          <View key={idx} style={themedStyles.card}>
            <Text style={themedStyles.amount}>{x.amount} XP</Text>
            <Text style={themedStyles.date}>{x.formatted_date} {x.formatted_time}</Text>
            <Text style={themedStyles.desc}>{x.description || 'XP Pack Purchase'}</Text>
            <Text style={themedStyles.status}>Status: {x.status}</Text>
          </View>
        ))
      ) : (
        <Text style={themedStyles.emptyText}>No XP purchases found.</Text>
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
  status: { fontSize: 14, color: '#2563eb', marginTop: 4 },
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
  status: { fontSize: 14, color: '#60a5fa', marginTop: 4 },
  emptyText: { color: '#a1a1aa', fontSize: 16, marginTop: 24, textAlign: 'center' },
});

export default XpHistoryScreen; 