import React, { useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, Dimensions, ScrollView } from 'react-native';
import PhotoGallery from './PhotoGallery';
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
  const firstGalleryPhoto = galleryPhotos[0];
  const remainingGalleryPhotos = galleryPhotos.slice(1);

  const openModal = (index: number) => {
    setModalPhotoIndex(index);
    setShowModal(true);
  };

  return (
    <View style={[themedStyles.card, { opacity: isVisible ? 1 : 0, zIndex }]}> 
      {/* Main Photo (large, rectangular, edge-to-edge, rounded corners) */}
      <View style={themedStyles.mainPhotoWrap}>
        <TouchableOpacity onPress={() => openModal(0)} activeOpacity={0.95} style={{flex: 1}}>
          <Image source={getProfileImageSource(mainPhoto) || require('../assets/placeholder-profile.png')} style={styles.mainPhoto} />
          {/* Overlay username and college at bottom of photo */}
          <View style={themedStyles.photoOverlay}>
            <Text style={themedStyles.overlayName}>{user.name}</Text>
            <Text style={themedStyles.overlayCollege}>{user.college}</Text>
          </View>
        </TouchableOpacity>
      </View>
      {/* User Info */}
      <View style={themedStyles.infoWrap}>
        {/* Intent Badge */}
        <View style={[themedStyles.intentBadge, { backgroundColor: getIntentColor(user.intent.type)[0] }]}> 
          <Text style={themedStyles.intentEmoji}>{user.intent.emoji || (user.intent.type === 'Dating' ? '💘' : user.intent.type === 'Friend' ? '🧑🤝🧑' : '📚')}</Text>
          <Text style={themedStyles.intentText}>{user.intent.type}</Text>
        </View>
        {/* Year and Branch */}
        <View style={themedStyles.yearBranchRow}>
          {user.year ? (
            <Text style={themedStyles.yearBranchBadge}>Year: {user.year}</Text>
          ) : null}
          {user.branch ? (
            <Text style={[themedStyles.yearBranchBadge, { backgroundColor: theme === 'dark' ? '#23232b' : '#ede9fe', color: theme === 'dark' ? '#a5b4fc' : '#7c3aed' }]}>Branch: {user.branch}</Text>
          ) : null}
        </View>
        {/* About Me */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="person" size={18} color="#ec4899" />
            <Text style={themedStyles.sectionHeader}>About Me</Text>
          </View>
          <Text style={themedStyles.bio}>{user.bio}</Text>
        </View>
        {/* First Gallery Photo (after About Me) */}
        {firstGalleryPhoto && (
          <TouchableOpacity onPress={() => openModal(1)} activeOpacity={0.95} style={themedStyles.galleryPhotoWrap}>
            <Image source={getProfileImageSource(firstGalleryPhoto) || require('../assets/placeholder-profile.png')} style={themedStyles.galleryPhoto} />
          </TouchableOpacity>
        )}
        {/* Interests */}
        {user.interests && user.interests.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="heart" size={18} color="#a78bfa" />
              <Text style={themedStyles.sectionHeader}>Interests</Text>
            </View>
            <View style={themedStyles.interestsRow}>
              {user.interests.map((interest, idx) => (
                <Text key={idx} style={themedStyles.interestBadge}>{interest}</Text>
              ))}
            </View>
          </View>
        )}
        {/* Remaining Gallery Photos (vertical) */}
        {remainingGalleryPhotos.length > 0 && (
          <View style={themedStyles.verticalGalleryWrap}>
            {remainingGalleryPhotos.map((photo, idx) => (
              <TouchableOpacity key={idx} onPress={() => openModal(idx + 2)} activeOpacity={0.95} style={themedStyles.galleryPhotoWrap}>
                <Image source={getProfileImageSource(photo) || require('../assets/placeholder-profile.png')} style={themedStyles.galleryPhoto} />
              </TouchableOpacity>
            ))}
          </View>
        )}
        {/* Add extra bottom margin for action buttons spacing */}
        <View style={{ height: 100 }} />
      </View>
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
    paddingBottom: 24,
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
    marginBottom: 0,
  },
  mainPhoto: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  photoOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 18,
    paddingHorizontal: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    alignItems: 'flex-start',
  },
  overlayName: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 2,
    textShadowColor: 'rgba(0,0,0,0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  overlayCollege: {
    color: '#f3f4f6',
    fontSize: 15,
    fontWeight: '500',
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  infoWrap: {
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  name: { fontSize: 26, fontWeight: 'bold', color: '#1e293b', marginRight: 8 },
  age: { fontSize: 26, color: '#a21caf', fontWeight: '600' },
  college: { color: '#475569', fontWeight: '500', marginBottom: 8, fontSize: 16 },
  intentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 16,
    marginBottom: 10,
    marginTop: 18, // increased for more space below photo
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  intentEmoji: { fontSize: 18, marginRight: 2 },
  intentText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  yearBranchRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  yearBranchBadge: {
    backgroundColor: '#dbeafe',
    color: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    fontSize: 14,
    fontWeight: '500',
  },
  section: { marginBottom: 18 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  sectionHeader: { fontSize: 17, fontWeight: '600', color: '#334155' },
  bio: { color: '#334155', fontSize: 16, marginTop: 2, lineHeight: 22 },
  interestsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  interestBadge: {
    backgroundColor: '#f3e8ff',
    color: '#a21caf',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 2,
  },
  galleryPhotoWrap: {
    alignItems: 'center',
    marginVertical: 10,
  },
  galleryPhoto: {
    width: width * 0.8,
    height: width * 0.5,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
  },
  verticalGalleryWrap: {
    marginTop: 10,
    marginBottom: 10,
    gap: 10,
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
    paddingBottom: 24,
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
    marginBottom: 0,
  },
  photoOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 18,
    paddingHorizontal: 18,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    alignItems: 'flex-start',
  },
  overlayName: {
    color: '#f3f4f6',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 2,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  overlayCollege: {
    color: '#a1a1aa',
    fontSize: 15,
    fontWeight: '500',
    textShadowColor: 'rgba(0,0,0,0.24)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  infoWrap: {
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  name: { fontSize: 26, fontWeight: 'bold', color: '#f3f4f6', marginRight: 8 },
  age: { fontSize: 26, color: '#a5b4fc', fontWeight: '600' },
  college: { color: '#a1a1aa', fontWeight: '500', marginBottom: 8, fontSize: 16 },
  intentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 16,
    marginBottom: 10,
    marginTop: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  intentEmoji: { fontSize: 18, marginRight: 2 },
  intentText: { color: '#f3f4f6', fontWeight: '600', fontSize: 15 },
  yearBranchRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  yearBranchBadge: {
    backgroundColor: '#23232b',
    color: '#a5b4fc',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    fontSize: 14,
    fontWeight: '500',
  },
  section: { marginBottom: 18 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  sectionHeader: { fontSize: 17, fontWeight: '600', color: '#f3f4f6' },
  bio: { color: '#a1a1aa', fontSize: 16, marginTop: 2, lineHeight: 22 },
  interestsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  interestBadge: {
    backgroundColor: '#3730a3',
    color: '#f3f4f6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 2,
  },
  galleryPhotoWrap: {
    alignItems: 'center',
    marginVertical: 10,
  },
  galleryPhoto: {
    width: width * 0.8,
    height: width * 0.5,
    borderRadius: 18,
    backgroundColor: '#23232b',
  },
  verticalGalleryWrap: {
    marginTop: 10,
    marginBottom: 10,
    gap: 10,
  },
});

export default SwipeCard; 