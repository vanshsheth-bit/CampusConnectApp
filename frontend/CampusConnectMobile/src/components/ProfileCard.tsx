import React, { useState } from "react";
import { View, Text, StyleSheet, Image, Dimensions, ScrollView, FlatList, TouchableOpacity } from "react-native";
import type { SwipeProfile } from "../types/profile";
import { useTheme } from '../context/ThemeContext';
import { Modal } from 'react-native';

// Removed orange accent

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

interface Props {
  profile: SwipeProfile;
  reveal?: boolean;
}

const ProfileCard: React.FC<Props> = ({ profile, reveal = false }) => {
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;
  const [modalVisible, setModalVisible] = useState(false);
  const [modalImage, setModalImage] = useState<string | null>(null);

  // Split hobbies into chips
  const interests = profile.hobbies ? profile.hobbies.split(',').map(h => h.trim()).filter(Boolean) : [];

  // Gallery: vertical stack
  const gallery = profile.extra_photos || [];
  const firstGalleryPhoto = gallery.length > 0 ? gallery[0] : null;
  const restGalleryPhotos = gallery.length > 1 ? gallery.slice(1) : [];

  return (
    <View style={themedStyles.cardWrapper}>
      <View style={themedStyles.card}>
        <ScrollView style={themedStyles.scrollView} showsVerticalScrollIndicator={false} bounces={true}>
          {/* Main Profile Image */}
          <View style={themedStyles.imageContainer}>
            {profile.profile_photo ? (
              <Image
                source={{ uri: profile.profile_photo }}
                style={themedStyles.image}
                blurRadius={reveal ? 0 : 8}
              />
            ) : (
              <View style={[themedStyles.image, themedStyles.imagePlaceholder]}>
                <Text style={themedStyles.placeholderText}>📸</Text>
                <Text style={themedStyles.placeholderSubtext}>No Photo Available</Text>
              </View>
            )}
            {/* Username and College at the bottom of the image */}
            <View style={themedStyles.imageOverlayBottom}>
              <Text style={themedStyles.name}>{profile.name}</Text>
              <Text style={themedStyles.college}>{profile.college_name}</Text>
            </View>
          </View>
          {/* Intent badge and year/branch */}
          <View style={themedStyles.infoSection}>
            {profile.intent && (
              <Text style={themedStyles.intentBadge}>
                {profile.intent === 'DATING' ? 'Dating 💘' : profile.intent === 'FRIEND' ? 'Friend 🧑‍🤝‍🧑' : profile.intent === 'STUDY' ? 'Study 📚' : profile.intent}
              </Text>
            )}
            {(profile.year || profile.branch) && (
              <Text style={themedStyles.yearBranch}>{[profile.year, profile.branch].filter(Boolean).join(', ')}</Text>
            )}
          </View>
          {/* About Me */}
          {profile.bio ? (
            <View style={themedStyles.section}>
              <Text style={themedStyles.sectionTitle}>About Me</Text>
              <Text style={themedStyles.sectionText}>{profile.bio}</Text>
              {/* First gallery photo below About Me */}
              {firstGalleryPhoto && (
                <TouchableOpacity
                  onPress={() => { setModalImage(firstGalleryPhoto); setModalVisible(true); }}
                  activeOpacity={0.85}
                  style={themedStyles.gallerySingleWrapper}
                >
                  <Image
                    source={{ uri: firstGalleryPhoto }}
                    style={themedStyles.galleryImageLarge}
                    defaultSource={require('../assets/placeholder-profile.png')}
                  />
                </TouchableOpacity>
              )}
            </View>
          ) : null}
          {/* Interests as chips */}
          {interests.length > 0 && (
            <View style={themedStyles.section}>
              <Text style={themedStyles.sectionTitle}>Interests</Text>
              <View style={themedStyles.chipRow}>
                {interests.map((interest, idx) => (
                  <View key={idx} style={themedStyles.chip}><Text style={themedStyles.chipText}>{interest}</Text></View>
                ))}
              </View>
              {/* Rest of gallery photos below Interests */}
              {restGalleryPhotos.length > 0 && (
                <View style={themedStyles.galleryColumn}>
                  {restGalleryPhotos.map((img, idx) => (
                    <TouchableOpacity
                      key={img + '_' + idx}
                      onPress={() => { setModalImage(img); setModalVisible(true); }}
                      activeOpacity={0.85}
                      style={themedStyles.gallerySingleWrapper}
                    >
                      <Image 
                        source={{ uri: img }}
                        style={themedStyles.galleryImage}
                        defaultSource={require('../assets/placeholder-profile.png')}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          )}
          {/* Modal for full-size image */}
          <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
            <View style={themedStyles.modalBackdrop}>
              <TouchableOpacity style={{ flex: 1 }} onPress={() => setModalVisible(false)} activeOpacity={1} />
              <View style={themedStyles.modalImageContainer}>
                {modalImage && (
                  <Image
                    source={{ uri: modalImage }}
                    style={themedStyles.modalImage}
                    resizeMode="contain"
                  />
                )}
              </View>
              <TouchableOpacity style={themedStyles.modalCloseBtn} onPress={() => setModalVisible(false)}>
                <Text style={{ color: '#fff', fontSize: 32 }}>×</Text>
              </TouchableOpacity>
          </View>
          </Modal>
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardWrapper: {
    alignItems: "center",
    marginVertical: 10,
  },
  card: {
    width: SCREEN_WIDTH * 0.9,
    maxWidth: 380,
    height: SCREEN_HEIGHT * 0.75,
    backgroundColor: "#fff",
    borderRadius: 20,
    overflow: "hidden",
    elevation: 12,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    borderWidth: 0,
    borderColor: undefined,
  },
  scrollView: {
    flex: 1,
  },
  imageContainer: {
    position: "relative",
    width: "100%",
    height: SCREEN_HEIGHT * 0.75, // Adjusted to match card height
  },
  image: {
    width: "100%",
    height: "100%",
  },
  imagePlaceholder: {
    backgroundColor: "#f8f9fa",
    justifyContent: "center",
    alignItems: "center",
  },
  placeholderText: {
    color: "#9ca3af",
    fontSize: 24,
    fontWeight: "500",
    marginBottom: 8,
  },
  placeholderSubtext: {
    color: "#9ca3af",
    fontSize: 14,
    fontWeight: "400",
  },
  gradientOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 120,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  profileInfo: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    paddingBottom: 16,
  },
  name: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#fff",
    textShadowColor: "rgba(0,0,0,0.3)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginBottom: 4,
  },
  college: {
    fontSize: 18,
    fontWeight: "500",
    color: "#fff",
    textShadowColor: "rgba(0,0,0,0.3)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginBottom: 2,
  },
  intentBadge: {
    fontSize: 15,
    color: '#fbbf24',
    fontWeight: 'bold',
    backgroundColor: 'rgba(251,191,36,0.12)',
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 8,
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.15)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  scrollIndicator: {
    alignItems: "center",
    marginTop: 8,
  },
  scrollText: {
    fontSize: 14,
    color: "#fff",
    fontWeight: "500",
    textShadowColor: "rgba(0,0,0,0.3)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  contentContainer: {
    backgroundColor: "#fff",
    minHeight: SCREEN_HEIGHT * 0.4, // Ensure enough content to scroll
  },
  gallerySection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  galleryLabel: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 12,
  },
  galleryContainer: {
    paddingRight: 20,
  },
  galleryItem: {
    width: 120,
    height: 160,
    marginRight: 12,
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  galleryImage: {
    width: "100%",
    height: "100%",
  },
  details: {
    padding: 20,
    paddingTop: 0,
  },
  bioSection: {
    marginBottom: 20,
  },
  bioLabel: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 8,
  },
  bio: {
    fontSize: 16,
    lineHeight: 24,
    color: "#4b5563",
    fontWeight: "400",
  },
  hobbiesSection: {
    marginBottom: 20,
  },
  hobbiesLabel: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 8,
  },
  hobbies: {
    fontSize: 16,
    color: "#6b7280",
    fontWeight: "500",
  },
  galleryImageLarge: {
    width: 150,
    height: 200,
    marginRight: 15,
    borderRadius: 15,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  galleryList: {
    paddingRight: 20,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalImageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalImage: {
    width: '90%',
    height: '90%',
    resizeMode: 'contain',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 50,
    right: 30,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  infoSection: {
    padding: 20,
    paddingBottom: 16,
  },
  yearBranch: {
    fontSize: 16,
    color: '#6b7280',
    marginTop: 4,
  },
  section: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 8,
  },
  sectionText: {
    fontSize: 16,
    lineHeight: 24,
    color: '#4b5563',
    fontWeight: '400',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: '#e5e7eb',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
  },
  galleryColumn: {
    flexDirection: 'column',
    gap: 10,
  },
  imageOverlayBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  gallerySingleWrapper: {
    width: '100%',
    height: 160,
    borderRadius: 15,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
});

const stylesDark = StyleSheet.create({
  cardWrapper: {
    alignItems: 'center',
    marginVertical: 10,
  },
  card: {
    width: SCREEN_WIDTH * 0.9,
    maxWidth: 380,
    height: SCREEN_HEIGHT * 0.75,
    backgroundColor: '#23232b',
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
  },
  scrollView: {
    flex: 1,
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
    height: SCREEN_HEIGHT * 0.75,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    backgroundColor: '#18181b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    color: '#a1a1aa',
    fontSize: 24,
    fontWeight: '500',
    marginBottom: 8,
  },
  placeholderSubtext: {
    color: '#a1a1aa',
    fontSize: 14,
    fontWeight: '400',
  },
  gradientOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 120,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  profileInfo: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    paddingBottom: 16,
  },
  name: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#f3f4f6',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginBottom: 4,
  },
  college: {
    fontSize: 18,
    fontWeight: '500',
    color: '#f3f4f6',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginBottom: 2,
  },
  intentBadge: {
    fontSize: 15,
    color: '#fde68a',
    fontWeight: 'bold',
    backgroundColor: 'rgba(251,191,36,0.18)',
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 8,
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  scrollIndicator: {
    alignItems: 'center',
    marginTop: 8,
  },
  scrollText: {
    fontSize: 14,
    color: '#f3f4f6',
    fontWeight: '500',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  contentContainer: {
    backgroundColor: '#23232b',
    minHeight: SCREEN_HEIGHT * 0.4,
  },
  gallerySection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  galleryLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f3f4f6',
    marginBottom: 12,
  },
  galleryContainer: {
    paddingRight: 20,
  },
  galleryItem: {
    width: 120,
    height: 160,
    marginRight: 12,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  galleryImage: {
    width: '100%',
    height: '100%',
  },
  details: {
    padding: 20,
    paddingTop: 0,
  },
  bioSection: {
    marginBottom: 20,
  },
  bioLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f3f4f6',
    marginBottom: 8,
  },
  bio: {
    fontSize: 16,
    lineHeight: 24,
    color: '#a1a1aa',
    fontWeight: '400',
  },
  hobbiesSection: {
    marginBottom: 20,
  },
  hobbiesLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f3f4f6',
    marginBottom: 8,
  },
  hobbies: {
    fontSize: 16,
    color: '#a1a1aa',
    fontWeight: '500',
  },
  galleryImageLarge: {
    width: 150,
    height: 200,
    marginRight: 15,
    borderRadius: 15,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  galleryList: {
    paddingRight: 20,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalImageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalImage: {
    width: '90%',
    height: '90%',
    resizeMode: 'contain',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 50,
    right: 30,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  infoSection: {
    padding: 20,
    paddingBottom: 16,
  },
  yearBranch: {
    fontSize: 16,
    color: '#a1a1aa',
    marginTop: 4,
  },
  section: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f3f4f6',
    marginBottom: 8,
  },
  sectionText: {
    fontSize: 16,
    lineHeight: 24,
    color: '#d1d5db',
    fontWeight: '400',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: '#374151',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 14,
    color: '#e5e7eb',
    fontWeight: '500',
  },
  galleryColumn: {
    flexDirection: 'column',
    gap: 10,
  },
  imageOverlayBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  gallerySingleWrapper: {
    width: '100%',
    height: 160,
    borderRadius: 15,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
});

export default ProfileCard
