import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';

const LoadingSpinner: React.FC = () => {
  return (
    <View style={styles.overlay}>
      <View style={styles.spinnerWrap}>
        <ActivityIndicator size="large" color="#ec4899" style={styles.spinner} />
        <ActivityIndicator size="large" color="#a78bfa" style={[styles.spinner, { position: 'absolute', left: 0, top: 0, transform: [{ scaleX: -1 }], opacity: 0.7 }]} />
      </View>
      <Text style={styles.text}>Finding amazing people...</Text>
      <View style={styles.dotsRow}>
        <View style={[styles.dot, { backgroundColor: '#ec4899' }]} />
        <View style={[styles.dot, { backgroundColor: '#a78bfa', marginLeft: 4 }]} />
        <View style={[styles.dot, { backgroundColor: '#38bdf8', marginLeft: 4 }]} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fdf2f8',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 50,
  },
  spinnerWrap: {
    position: 'relative',
    width: 64,
    height: 64,
    marginBottom: 16,
  },
  spinner: {
    width: 64,
    height: 64,
  },
  text: {
    color: '#a21caf',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  dotsRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ec4899',
    marginHorizontal: 2,
  },
});

export default LoadingSpinner; 