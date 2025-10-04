import React from 'react';
import { View, ActivityIndicator, Image, Text } from 'react-native';

export default function Splash() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc' }}>
      <Image source={require('../../assets/icon.png')} style={{ width: 64, height: 64, marginBottom: 16 }} />
      <ActivityIndicator size="large" color="#6C63FF" />
      <Text style={{ marginTop: 12, color: '#6b7280' }}>Loading…</Text>
    </View>
  );
}
