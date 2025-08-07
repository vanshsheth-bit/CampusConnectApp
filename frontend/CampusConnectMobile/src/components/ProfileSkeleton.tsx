import React from 'react';
import { View, StyleSheet } from 'react-native';

export default function ProfileSkeleton() {
  return (
    <View style={{ flex: 1, backgroundColor: '#f4f4fa' }}>
      <View style={styles.headerGradientWrap}>
        <View style={styles.headerGradient}>
          <View style={styles.profilePhotoShadow}>
            <View style={styles.skeletonPhoto} />
            <View style={styles.cameraBtn} />
          </View>
          <View style={styles.skeletonTitle} />
          <View style={styles.skeletonSubtitle} />
        </View>
      </View>
      <View style={styles.card}>
        <View style={styles.skeletonLine} />
        <View style={styles.skeletonLine} />
        <View style={styles.skeletonLine} />
      </View>
      <View style={styles.card}>
        <View style={styles.skeletonLine} />
        <View style={styles.skeletonLine} />
      </View>
      <View style={styles.galleryRow}>
        {[...Array(3)].map((_, i) => (
          <View key={i} style={styles.skeletonThumb} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerGradientWrap: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    marginBottom: 12,
    backgroundColor: '#ffe4f0',
  },
  headerGradient: {
    paddingTop: 48,
    paddingBottom: 32,
    alignItems: 'center',
    position: 'relative',
  },
  profilePhotoShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    backgroundColor: '#fff',
    borderRadius: 80,
    padding: 4,
    marginBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skeletonPhoto: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#e5e7eb',
    marginBottom: 8,
  },
  cameraBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: '#e0e7ff',
    borderRadius: 20,
    width: 40,
    height: 40,
  },
  skeletonTitle: {
    width: 120,
    height: 24,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
    marginTop: 16,
    marginBottom: 8,
  },
  skeletonSubtitle: {
    width: 180,
    height: 14,
    borderRadius: 6,
    backgroundColor: '#e0e7eb',
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    marginHorizontal: 16,
    marginBottom: 18,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  skeletonLine: {
    width: '90%',
    height: 16,
    borderRadius: 6,
    backgroundColor: '#e5e7eb',
    marginBottom: 14,
  },
  galleryRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 24,
  },
  skeletonThumb: {
    width: 80,
    height: 80,
    borderRadius: 12,
    backgroundColor: '#e5e7eb',
  },
});
