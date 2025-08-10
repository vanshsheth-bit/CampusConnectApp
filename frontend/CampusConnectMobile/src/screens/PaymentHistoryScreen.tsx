import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, DeviceEventEmitter } from 'react-native';
import ImageAvatar from '../components/ImageAvatar';
import api from '../utils/api';
import { useTheme } from '../context/ThemeContext';

const PaymentHistoryScreen: React.FC = () => {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const res = await api.get('/payments/history/');
      // Use .history for payment history array
      setPayments(res.data.history || []);
    } catch {
      setPayments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
    
    // Listen for refresh payment history event
    const refreshListener = DeviceEventEmitter.addListener('refreshPaymentHistory', () => {
      console.log('[PaymentHistoryScreen] refreshPaymentHistory event received');
      fetchPayments();
    });
    
    return () => {
      refreshListener.remove();
    };
  }, []);

  return (
    <ScrollView style={themedStyles.container} contentContainerStyle={{ padding: 24 }}>
      <Text style={themedStyles.title}>Payment History</Text>
      {loading ? (
        <ActivityIndicator size="large" color="#4f46e5" style={{ marginTop: 40 }} />
      ) : payments.length > 0 ? (
        payments.map((p, idx) => (
          <View key={idx} style={themedStyles.card}>
            {p.type === 'unlock_payment' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <ImageAvatar uri={p.unlocked_user_photo} size={36} />
                <Text style={[themedStyles.amount, { marginLeft: 10 }]}>
                  ₹{p.amount} Unlock{p.unlocked_user_name ? ' ' + p.unlocked_user_name : ''}
                </Text>
              </View>
            ) : (
              <Text style={themedStyles.amount}>₹{p.amount}</Text>
            )}
            <Text style={themedStyles.date}>{p.formatted_date} {p.formatted_time}</Text>
            <Text style={themedStyles.status}>{p.status}</Text>
          </View>
        ))
      ) : (
        <Text style={themedStyles.emptyText}>No payment history found.</Text>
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
  status: { fontSize: 15, color: '#4f46e5', marginTop: 4, fontWeight: '500' },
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
  status: { fontSize: 15, color: '#a5b4fc', marginTop: 4, fontWeight: '500' },
  emptyText: { color: '#a1a1aa', fontSize: 16, marginTop: 24, textAlign: 'center' },
});

export default PaymentHistoryScreen;