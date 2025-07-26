import React from 'react';
import { View, Text, Image, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getProfileImageSource } from '../utils/imageUtils';

interface PhotoGalleryProps {
  photos: string[];
  onPhotoClick: (index: number) => void;
}

const PhotoGallery: React.FC<PhotoGalleryProps> = ({ photos, onPhotoClick }) => {
  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Ionicons name="images-outline" size={20} color="#06b6d4" />
        <Text style={styles.header}>Gallery</Text>
      </View>
      <View style={{ position: 'relative' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollRow}>
          {photos.map((photo, index) => (
            <TouchableOpacity key={index} style={styles.thumb} onPress={() => onPhotoClick(index)}>
              <Image source={getProfileImageSource(photo) || require('../assets/placeholder-profile.png')} style={styles.image} />
            </TouchableOpacity>
          ))}
        </ScrollView>
        {/* Scroll indicator (static for now) */}
        <View style={styles.scrollIndicatorBg}>
          <View style={styles.scrollIndicatorFill} />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  header: { fontSize: 16, fontWeight: '600', color: '#334155' },
  scrollRow: { flexDirection: 'row', gap: 12, paddingBottom: 4 },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
    borderWidth: 2,
    borderColor: '#fff',
    marginRight: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  image: { width: '100%', height: '100%', resizeMode: 'cover' },
  scrollIndicatorBg: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -4,
    height: 6,
    backgroundColor: '#fbcfe8',
    borderRadius: 3,
  },
  scrollIndicatorFill: {
    height: 6,
    width: '30%',
    backgroundColor: '#ec4899',
    borderRadius: 3,
  },
});

export default PhotoGallery; 