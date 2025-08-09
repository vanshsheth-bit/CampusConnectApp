import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import api from '../utils/api';
import { useTheme } from '../context/ThemeContext';

interface XPTransaction {
  id: string | number;
  amount: number;
  formatted_date: string;
  formatted_time: string;
  description: string;
  status: string;
  type: string;
  currency: string;
  payment_amount?: number;
  timestamp: string;
}

const XpHistoryScreen: React.FC = () => {
  const [xpPurchases, setXpPurchases] = useState<XPTransaction[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  const fetchXPHistory = async () => {
    try {
      // Fetch both payment history and XP history
      const [paymentsRes, xpHistoryRes] = await Promise.all([
        api.get('/payments/history/'),
        api.get('/users/xp/history/')
      ]);
      
      // Process payment history (XP purchases)
      const paymentHistory = paymentsRes.data?.history || [];
      const xpPayments = paymentHistory.filter((item: any) =>
        item.type === 'payment' &&
        (item.currency === 'XP' || (item.description && item.description.toLowerCase().includes('xp')))
      );
      
      // Process XP history (filter for purchases)
      const xpHistory = xpHistoryRes.data?.history || [];
      const xpPurchaseHistory = xpHistory.filter((item: any) =>
        item.change_type === 'earn' && 
        item.reason && 
        item.reason.toLowerCase().includes('purchase')
      ).map((item: any) => ({
        id: `xphist_${item.timestamp}`,
        amount: item.amount,
        formatted_date: item.formatted_date,
        formatted_time: item.formatted_time,
        description: item.reason,
        status: 'completed',
        type: 'xp_purchase',
        currency: 'XP',
        timestamp: item.timestamp_iso || item.timestamp
      }));
      
      // Combine both sources and sort by timestamp (newest first)
      const combinedHistory = [...xpPayments, ...xpPurchaseHistory].sort((a, b) => {
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      });
      
      setXpPurchases(combinedHistory);
    } catch (error) {
      console.error('Error fetching XP history:', error);
      setXpPurchases([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    
    fetchXPHistory().then(() => {
      if (!isMounted) return;
    });
    
    return () => { isMounted = false; };
  }, []);
  
  const onRefresh = () => {
    setRefreshing(true);
    fetchXPHistory();
  };

  return (
    <ScrollView 
      style={themedStyles.container} 
      contentContainerStyle={{ padding: 24 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Text style={themedStyles.title}>XP Purchase History</Text>
      {loading ? (
        <ActivityIndicator size="large" color="#4f46e5" style={{ marginTop: 40 }} />
      ) : xpPurchases && xpPurchases.length > 0 ? (
        xpPurchases.map((x, idx) => (
          <View key={idx} style={themedStyles.card}>
            <Text style={themedStyles.amount}>{x.amount} XP</Text>
            <Text style={themedStyles.date}>{x.formatted_date} {x.formatted_time}</Text>
            <Text style={themedStyles.desc}>{x.description || 'XP Pack Purchase'}</Text>
            {x.payment_amount && (
              <Text style={themedStyles.payment}>Payment: ₹{x.payment_amount}</Text>
            )}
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
  payment: { fontSize: 14, color: '#047857', marginTop: 4, fontWeight: '500' },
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
  payment: { fontSize: 14, color: '#34d399', marginTop: 4, fontWeight: '500' },
  status: { fontSize: 14, color: '#60a5fa', marginTop: 4 },
  emptyText: { color: '#a1a1aa', fontSize: 16, marginTop: 24, textAlign: 'center' },
});

export default XpHistoryScreen;