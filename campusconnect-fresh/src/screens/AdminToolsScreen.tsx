import React, { useState } from "react";
import { View, Text, TouchableOpacity, Alert, StyleSheet, ActivityIndicator } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import api from "../utils/api"; // ✅ uses your auth-enabled Axios instance

export default function AdminToolsScreen() {
  const [loading, setLoading] = useState(false);

  const handleGenerateFakeProfiles = async () => {
    setLoading(true);
    try {
      const res = await api.post("/matching/generate-fake-profiles/");
      Alert.alert("✅ Success", res.data.message);
    } catch (err) {
      console.error(err);
      Alert.alert("❌ Error", "You are not authorized or something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🛠️ Developer Tools</Text>
      <TouchableOpacity
        onPress={handleGenerateFakeProfiles}
        style={styles.button}
        disabled={loading}
      >
        <LinearGradient
          colors={["#3B82F6", "#06B6D4"]}
          style={styles.gradient}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Generate Fake Profiles</Text>
          )}
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: "center", backgroundColor: "#fff" },
  title: { fontSize: 20, fontWeight: "bold", marginBottom: 24, textAlign: "center" },
  button: { borderRadius: 25, overflow: "hidden" },
  gradient: {
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 25,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
