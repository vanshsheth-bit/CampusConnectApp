import React, { useEffect, useState } from "react";
import { View, Text, Image, FlatList, StyleSheet, ActivityIndicator, TouchableOpacity } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import api from "../utils/api";
import { API_BASE_URL } from "../utils/api";
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../context/ThemeContext';

function getAbsoluteUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("http")) return url;
  if (url.startsWith("/media/")) return API_BASE_URL + url;
  // Handle case where URL doesn't have /media/ prefix but is a relative path
  if (!url.startsWith('/') && !url.startsWith('http')) {
    const fullUrl = `${API_BASE_URL}/media/${url}`;
    console.log('DEBUG getAbsoluteUrl (adding media prefix):', { original: url, full: fullUrl });
    return fullUrl;
  }
  return url;
}

const MatchesScreen = () => {
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const isFocused = useIsFocused();
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  useEffect(() => {
    if (isFocused) {
      fetchMatches();
    }
  }, [isFocused]);

  const fetchMatches = async () => {
    setLoading(true);
    try {
      const res = await api.get("/matching/matches/");
      console.log('MATCHES API RESPONSE:', res.data);
      setMatches(res.data.matches || []);
    } catch (err) {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <View style={themedStyles.matchCard}>
      <LinearGradient colors={theme === 'dark' ? ['#23232b', '#18181b'] : ["#f8fafc", "#e0e7ef"]} style={themedStyles.cardGradient}>
        <Image
          source={
            getAbsoluteUrl(item.photo)
              ? { uri: getAbsoluteUrl(item.photo) }
              : require("../assets/placeholder-profile.png")
          }
          style={themedStyles.avatar}
        />
        <View style={themedStyles.infoCol}>
          <Text style={themedStyles.name}>{item.name || item.name_hint || "Unknown"}</Text>
        </View>
      </LinearGradient>
    </View>
  );

  if (loading) {
    return (
      <View style={themedStyles.centered}>
        <ActivityIndicator size="large" color="#ec4899" />
        <Text style={themedStyles.loadingText}>Loading matches...</Text>
      </View>
    );
  }

  if (!matches.length) {
    return (
      <View style={themedStyles.centered}>
        <Image source={require('../assets/placeholder-profile.png')} style={themedStyles.emptyIcon} />
        <Text style={themedStyles.emptyText}>No matches yet.\nStart swiping to connect!</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={matches}
      keyExtractor={(item) => item.user_id?.toString() || item.name}
      renderItem={renderItem}
      contentContainerStyle={[themedStyles.list, { marginTop: 48 }]}
      showsVerticalScrollIndicator={false}
    />
  );
};

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: '#f8fafc' },
  loadingText: { marginTop: 16, fontSize: 16, color: "#6b7280" },
  emptyText: { fontSize: 18, color: "#6b7280", textAlign: "center", marginTop: 12, lineHeight: 24 },
  emptyIcon: { width: 80, height: 80, opacity: 0.2, marginBottom: 8 },
  list: { padding: 24, backgroundColor: '#f8fafc', minHeight: '100%' },
  matchCard: {
    marginBottom: 20,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    backgroundColor: 'transparent',
  },
  cardGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    borderRadius: 20,
  },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#e5e7eb", marginRight: 18 },
  infoCol: { flex: 1, justifyContent: 'center' },
  name: { fontSize: 20, fontWeight: "700", color: "#1f2937", marginBottom: 4 },
  badge: { backgroundColor: '#10b981', color: '#fff', fontSize: 13, fontWeight: '600', alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
});

const stylesDark = StyleSheet.create({
  ...styles,
  centered: { ...styles.centered, backgroundColor: '#18181b' },
  loadingText: { ...styles.loadingText, color: '#a1a1aa' },
  emptyText: { ...styles.emptyText, color: '#a1a1aa' },
  list: { ...styles.list, backgroundColor: '#18181b' },
  matchCard: { ...styles.matchCard, backgroundColor: 'transparent' },
  cardGradient: { ...styles.cardGradient, backgroundColor: 'transparent' },
  avatar: { ...styles.avatar, backgroundColor: '#23232b' },
  infoCol: { ...styles.infoCol },
  name: { ...styles.name, color: '#f3f4f6' },
  badge: { ...styles.badge },
});

export default MatchesScreen;