import React from 'react';
import { View, Text, StyleSheet, ScrollView, SafeAreaView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

const FAQS = [
  {
    q: 'How do I edit my profile?',
    a: 'Go to Settings > Edit Profile to update your information, photos, and preferences.'
  },
  {
    q: 'How do I block or report a user?',
    a: 'Open the chat with the user, tap the 3-dot menu, and select Block User.'
  },
  {
    q: 'How do I earn XP?',
    a: 'Invite friends, complete your profile, and participate in matches to earn XP.'
  },
  {
    q: 'How do I contact support?',
    a: 'Use the Contact Support option in Settings to email us directly.'
  },
];

const FaqScreen = ({ navigation }: { navigation: any }) => {
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  return (
    <SafeAreaView style={themedStyles.container}>
      <View style={themedStyles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={themedStyles.backButton}>
          <Ionicons name="arrow-back" size={24} color={theme === 'dark' ? '#f3f4f6' : '#1a1a2e'} />
        </TouchableOpacity>
        <Text style={themedStyles.headerTitle}>Help Center / FAQ</Text>
        <View style={themedStyles.placeholder} />
      </View>
      <ScrollView style={themedStyles.content} contentContainerStyle={themedStyles.contentContainer} showsVerticalScrollIndicator={true}>
        {FAQS.map((item, idx) => (
          <View key={idx} style={themedStyles.qaBlock}>
            <Text style={themedStyles.question}>{item.q}</Text>
            <Text style={themedStyles.answer}>{item.a}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#e5e7eb', backgroundColor: '#fff',
  },
  backButton: { padding: 8 },
  headerTitle: { fontSize: 18, fontWeight: '600', color: '#1a1a2e' },
  placeholder: { width: 40 },
  content: { flex: 1 },
  contentContainer: { paddingHorizontal: 20, paddingVertical: 20, paddingBottom: 60 },
  qaBlock: { marginBottom: 28 },
  question: { fontSize: 16, fontWeight: 'bold', color: '#4f46e5', marginBottom: 6 },
  answer: { fontSize: 15, color: '#374151', lineHeight: 22 },
});

const stylesDark = StyleSheet.create({
  ...styles,
  container: { flex: 1, backgroundColor: '#18181b' },
  header: { ...styles.header, backgroundColor: '#18181b', borderBottomColor: '#374151' },
  headerTitle: { ...styles.headerTitle, color: '#f3f4f6' },
  question: { ...styles.question, color: '#a5b4fc' },
  answer: { ...styles.answer, color: '#d1d5db' },
});

export default FaqScreen; 