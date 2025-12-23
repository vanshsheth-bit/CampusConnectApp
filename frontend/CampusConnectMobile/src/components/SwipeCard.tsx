import React, { useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import ImageModal from './ImageModal';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { getProfileImageSource } from '../utils/imageUtils';

const { width } = Dimensions.get('window');

export interface User {
  id: string;
  name: string;
  age?: number;
  college: string;
  year?: string;
  branch?: string;
  isVerified?: boolean;
  intent: {
    type: 'Dating' | 'Friend' | 'Study';
    emoji: string;
  };
  bio: string;
  interests: string[];
  photos: string[];
}

interface SwipeCardProps {
  user: User;
  isVisible: boolean;
  zIndex: number;
  onSwipe: (direction: 'left' | 'right') => void;
}

const getIntentColor = (type: string) => {
  switch (type) {
    case 'Dating': return ['#ec4899', '#f43f5e'];
    case 'Friend': return ['#38bdf8', '#06b6d4'];
    case 'Study': return ['#22c55e', '#10b981'];
    default: return ['#a78bfa', '#6366f1'];
  }
};

const SwipeCard: React.FC<SwipeCardProps> = ({ user, isVisible, zIndex, onSwipe }) => {
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;
  const [showModal, setShowModal] = useState(false);
  const [modalPhotoIndex, setModalPhotoIndex] = useState(0);

  // Main photo is always user.photos[0], gallery is the rest
  const mainPhoto = user.photos[0];
  const galleryPhotos = user.photos.slice(1);

  const openModal = (index: number) => {
    setModalPhotoIndex(index);
    setShowModal(true);
  };

  return (
    <View style={[themedStyles.card, { opacity: isVisible ? 1 : 0, zIndex }]}> 
      {/* Main Photo */}
      <View style={themedStyles.mainPhotoWrap}>
        <TouchableOpacity onPress={() => openModal(0)} activeOpacity={0.95} style={{flex: 1}}>
          <Image source={getProfileImageSource(mainPhoto) || require('../assets/placeholder-profile.png')} style={styles.mainPhoto} />
        </TouchableOpacity>
      </View>

      {/* Content block matching the provided design */}
      <View style={themedStyles.contentBlock}>
        {/* Name + verified */}
        <View style={themedStyles.nameRowExact}>
          <Text numberOfLines={1} style={themedStyles.nameExact}>{user.name}</Text>
          {/** Verified badge removed per request
          {user.isVerified ? (
            <Ionicons name="checkmark-circle" size={18} color="#22c55e" />
          ) : null}
          **/}
        </View>
        {/* College */}
        <Text numberOfLines={1} style={themedStyles.collegeExact}>{user.college}</Text>
        {/* Intent chip */}
        <View style={[themedStyles.intentChip, { backgroundColor: theme === 'dark' ? '#23232b' : '#f1f5f9' }] }>
          <Text style={themedStyles.intentChipText}>{user.intent.type}</Text>
        </View>
        {/* About (one-liner like subtitle) */}
        <Text numberOfLines={2} style={themedStyles.subtitleExact}>{user.bio}</Text>
      </View>

      {/* Inline vertical gallery for remaining photos (Hinge/Bumble style) */}
      {galleryPhotos.length > 0 && (
        <View style={themedStyles.galleryContainer}>
          {galleryPhotos.map((photo, index) => (
            <View key={index} style={themedStyles.galleryItemWrap}>
              <Image
                source={getProfileImageSource(photo) || require('../assets/placeholder-profile.png')}
                style={themedStyles.galleryImage}
              />
            </View>
          ))}
        </View>
      )}

      {/* Keep spacer for action buttons */}
      <View style={{ height: 24 }} />
      {/* Image Modal */}
      {showModal && (
        <ImageModal
          photos={user.photos}
          currentIndex={modalPhotoIndex}
          onClose={() => setShowModal(false)}
          onIndexChange={setModalPhotoIndex}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flex: 1,
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 12,
    paddingBottom: 16,
  },
  mainPhotoWrap: {
    width: '100%',
    aspectRatio: 3/4,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
    marginBottom: 12,
  },
  mainPhoto: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  contentBlock: {
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  nameRowExact: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  nameExact: { fontSize: 20, fontWeight: '700', color: '#111827' },
  collegeExact: { color: '#6b7280', fontSize: 14, marginBottom: 8 },
  intentChip: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, marginBottom: 10 },
  intentChipText: { color: '#111827', fontWeight: '600', fontSize: 13 },
  subtitleExact: { color: '#374151', fontSize: 14 },
  galleryContainer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    gap: 12,
  },
  galleryItemWrap: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
  },
  galleryImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
});

const stylesDark = StyleSheet.create({
  card: {
    flex: 1,
    width: '100%',
    backgroundColor: '#23232b',
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
    paddingBottom: 16,
  },
  mainPhotoWrap: {
    width: '100%',
    aspectRatio: 3/4,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#18181b',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 8,
    marginBottom: 12,
  },
  contentBlock: { paddingHorizontal: 18, paddingTop: 6 },
  nameRowExact: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  nameExact: { fontSize: 20, fontWeight: '700', color: '#f3f4f6' },
  collegeExact: { color: '#a1a1aa', fontSize: 14, marginBottom: 8 },
  intentChip: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, marginBottom: 10, backgroundColor: '#23232b' },
  intentChipText: { color: '#f3f4f6', fontWeight: '600', fontSize: 13 },
  subtitleExact: { color: '#a1a1aa', fontSize: 14 },
  galleryContainer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    gap: 12,
  },
  galleryItemWrap: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#18181b',
  },
  galleryImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
});

export default SwipeCard; 