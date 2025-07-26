import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';

const ReferredUsersScreen: React.FC = () => {
  const route = useRoute<any>();
  const { referredUsers } = route.params || { referredUsers: [] };
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  return (
    <ScrollView style={themedStyles.container} contentContainerStyle={{ padding: 24 }}>
      <Text style={themedStyles.title}>Users You Referred</Text>
      {referredUsers && referredUsers.length > 0 ? (
        referredUsers.map((name: string, idx: number) => (
          <View key={idx} style={themedStyles.card}>
            <Text style={themedStyles.username}>{name}</Text>
          </View>
        ))
      ) : (
        <Text style={themedStyles.emptyText}>No users have signed up with your code yet.</Text>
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
  username: { fontSize: 17, color: '#1a1a2e', fontWeight: '500' },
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
  username: { fontSize: 17, color: '#f3f4f6', fontWeight: '500' },
  emptyText: { color: '#a1a1aa', fontSize: 16, marginTop: 24, textAlign: 'center' },
});

export default ReferredUsersScreen; 