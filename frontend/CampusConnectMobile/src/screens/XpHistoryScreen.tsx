import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import api from '../utils/api';
import { useTheme } from '../context/ThemeContext';

const XpHistoryScreen: React.FC = () => {
  const [xpHistory, setXpHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  useEffect(() => {
    const fetchXp = async () => {
      try {
        const res = await api.get('/users/xp/history/');
        setXpHistory(res.data || []);
      } catch {
        setXpHistory([]);
      } finally {
        setLoading(false);
      }
    };
    fetchXp();
  }, []);

  return (
    <ScrollView style={themedStyles.container} contentContainerStyle={{ padding: 24 }}>
      <Text style={themedStyles.title}>XP History</Text>
      {loading ? (
        <ActivityIndicator size="large" color="#4f46e5" style={{ marginTop: 40 }} />
      ) : xpHistory.length > 0 ? (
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