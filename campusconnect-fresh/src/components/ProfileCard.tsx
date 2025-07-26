import React from "react"
import { View, Text, StyleSheet, Image, Dimensions, ScrollView } from "react-native"
import type { SwipeProfile } from "../types/profile"

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

interface Props {
  profile: SwipeProfile
  reveal?: boolean
}

const ProfileCard: React.FC<Props> = ({ profile, reveal = false }) => {
  return (
    <View style={styles.cardWrapper}>
      <View style={styles.card}>
        <ScrollView 
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          bounces={true}
        >
          {/* Main Profile Image Section */}
          <View style={styles.imageContainer}>
            {profile.profile_photo ? (
              <Image
                source={{ uri: profile.profile_photo }}
                style={styles.image}
                blurRadius={reveal ? 0 : 8}
              />
            ) : (
              <View style={[styles.image, styles.imagePlaceholder]}>
                <Text style={styles.placeholderText}>📸</Text>
                <Text style={styles.placeholderSubtext}>No Photo Available</Text>
              </View>
            )}
            
            {/* Gradient Overlay for Text Readability */}
            <View style={styles.gradientOverlay} />
            
            {/* Profile Info Overlay - Only Name and College */}
            <View style={styles.profileInfo}>
              <Text style={styles.name}>{profile.name}</Text>
              <Text style={styles.college}>{profile.college_name}</Text>
              <View style={styles.scrollIndicator}>
                <Text style={styles.scrollText}>↓ Scroll to see more</Text>
              </View>
            </View>
          </View>

          {/* Scrollable Content Section */}
          <View style={styles.contentContainer}>
            {/* Photo Gallery Section */}
            {profile.extra_photos && profile.extra_photos.length > 0 && (
              <View style={styles.gallerySection}>
                <Text style={styles.galleryLabel}>More Photos</Text>
                <ScrollView 
                  horizontal 
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.galleryContainer}
                >
                  {profile.extra_photos.map((photoUrl, index) => (
                    <View key={index} style={styles.galleryItem}>
                      <Image 
                        source={{ uri: photoUrl }} 
                        style={styles.galleryImage}
                        resizeMode="cover"
                      />
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Details Section */}
            <View style={styles.details}>
              {profile.bio && (
                <View style={styles.bioSection}>
                  <Text style={styles.bioLabel}>About Me</Text>
                  <Text style={styles.bio}>{profile.bio}</Text>
                </View>
              )}
              
              {profile.hobbies && (
                <View style={styles.hobbiesSection}>
                  <Text style={styles.hobbiesLabel}>Interests</Text>
                  <Text style={styles.hobbies}>✨ {profile.hobbies}</Text>
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  cardWrapper: {
    alignItems: "center",
    marginVertical: 10,
  },
  card: {
    width: SCREEN_WIDTH * 0.9,
    maxWidth: 380,
    height: SCREEN_HEIGHT * 0.75, // Slightly smaller for better spacing
    backgroundColor: "#fff",
    borderRadius: 20,
    overflow: "hidden",
    elevation: 12,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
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
    marginBottom: 8,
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
})

export default ProfileCard
