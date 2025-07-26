import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

interface ActionButtonsProps {
  onLike: () => void;
  onPass: () => void;
}

const ActionButtons: React.FC<ActionButtonsProps> = ({ onLike, onPass }) => {
  const handleLike = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onLike();
  };
  const handlePass = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onPass();
  };
  return (
    <View style={styles.container}>
      <TouchableOpacity style={[styles.button, styles.passButton]} onPress={handlePass} activeOpacity={0.85}>
        <Ionicons name="close" size={32} color="#ef4444" />
      </TouchableOpacity>
      <TouchableOpacity style={[styles.button, styles.likeButton]} onPress={handleLike} activeOpacity={0.85}>
        <Ionicons name="heart" size={32} color="#22c55e" />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 48,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 40,
    gap: 32,
  },
  button: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
    borderWidth: 2,
  },
  passButton: {
    borderColor: '#ef4444',
  },
  likeButton: {
    borderColor: '#22c55e',
  },
});

export default ActionButtons; 