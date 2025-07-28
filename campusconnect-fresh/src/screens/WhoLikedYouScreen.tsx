import { getProfileImageSource } from '../utils/imageUtils'; // Adjust import path
import { API_BASE_URL, halfRevealHint } from '../utils/api';
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  ActivityIndicator,
  SafeAreaView,
  Dimensions,
  Image,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { swipeAPI, type WhoLikedYouResponse, type WhoLikedYouDetailResponse } from "../utils/swipe-api";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const WhoLikedYouScreen: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [revealing, setRevealing] = useState(false);
  const [summary, setSummary] = useState<WhoLikedYouResponse | null>(null);
  const [details, setDetails] = useState<WhoLikedYouDetailResponse | null>(null);
  const [modalType, setModalType] = useState<'half' | null>(null);
  const [halfInfo, setHalfInfo] = useState<{ initial?: string; blurred_profile_photo?: string } | null>(null);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  useEffect(() => {
    fetchWhoLikedYou();
  }, []);

  const fetchWhoLikedYou = async () => {
    try {
      setLoading(true);
      const [summaryResponse, detailsResponse] = await Promise.all([
        swipeAPI.getWhoLikedYou(),
        swipeAPI.getWhoLikedYouDetail(),
      ]);
      
      setSummary(summaryResponse.data);
      setDetails(detailsResponse.data);
    } catch (error) {
      console.error("Error fetching who liked you:", error);
      Alert.alert("Error", "Failed to load who liked you data.");
    } finally {
      setLoading(false);
    }
  };

  const handleRevealSingle = async (likeId: number, unlockMethod: 'xp' | 'payment') => {
    try {
      setRevealing(true);
      const response = await swipeAPI.revealWhoLikedYou(likeId, unlockMethod);
      
      Alert.alert("Success", response.data.message);
      fetchWhoLikedYou(); // Refresh data
    } catch (error: any) {
      console.error("Error revealing like:", error);
      Alert.alert("Error", error.response?.data?.error || "Failed to reveal like.");
    } finally {
      setRevealing(false);
    }
  };

  const handleRevealAll = async (unlockMethod: 'xp' | 'payment') => {
    if (!summary?.hidden_count) {
      Alert.alert("No hidden likes", "You don't have any hidden likes to reveal.");
      return;
    }

    const method = unlockMethod === 'xp' ? 'XP' : 'Payment';
    const cost = unlockMethod === 'xp' ? `${summary.xp_cost} XP` : `$${summary.payment_cost}`;
    
    Alert.alert(
      `Reveal All Likes`,
      `This will reveal all ${summary.hidden_count} hidden likes using ${method} (${cost}). Continue?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reveal All",
          style: "destructive",
          onPress: async () => {
            try {
              setRevealing(true);
              const response = await swipeAPI.revealAllWhoLikedYou(unlockMethod);
              
              Alert.alert("Success", response.data.message);
              fetchWhoLikedYou(); // Refresh data
            } catch (error: any) {
              console.error("Error revealing all likes:", error);
              Alert.alert("Error", error.response?.data?.error || "Failed to reveal likes.");
            } finally {
              setRevealing(false);
            }
          },
        },
      ]
    );
  };

  const handleHalfReveal = async (targetUserId: number, item?: any) => {
    if (!targetUserId || isNaN(Number(targetUserId))) {
      console.log('DEBUG invalid targetUserId for half reveal:', targetUserId, item);
      Alert.alert('Error', 'Invalid user for half reveal.');
      return;
    }
    try {
      setRevealing(true);
      const res = await halfRevealHint(targetUserId);
      console.log('DEBUG half reveal response:', res.data);
      
      // Handle both possible property names from backend
      const blurredPhoto = res.data.blurred_profile_photo || res.data.blurred_photo_url;
      
      setHalfInfo({ 
        initial: res.data.initial, 
        blurred_profile_photo: blurredPhoto 
      });
      setModalType('half');
    } catch (err: any) {
      console.error('DEBUG half reveal error:', err);
      Alert.alert('Error', err?.response?.data?.error || 'Failed to half reveal.');
    } finally {
      setRevealing(false);
    }
          },
        },
      ]
    );
  };

  const renderHiddenLike = ({ item }: { item: any }) => (
    <View style={styles.hiddenLikeCard}>
      <View style={styles.hiddenLikeContent}>
        <View style={styles.mysteryIconContainer}>
          <Ionicons name="person" size={40} color="#9ca3af" />
          <View style={styles.questionMark}>
            <Text style={styles.questionMarkText}>?</Text>
          </View>
        </View>
        
        <View style={styles.hiddenLikeInfo}>
          <Text style={styles.hiddenLikeTitle}>Someone liked you!</Text>
          <Text style={styles.hiddenLikeSubtitle}>
            {new Date(item.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })}
          </Text>
        </View>
      </View>

      <View style={styles.unlockOptions}>
        <TouchableOpacity
          style={[styles.unlockButton, styles.xpUnlockButton]}
          onPress={() => handleRevealSingle(item.id, 'xp')}
          disabled={revealing}
        >
          <Ionicons name="diamond" size={16} color="#ffffff" />
          <Text style={styles.unlockButtonText}>
            {summary?.xp_cost} XP
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.unlockButton, styles.paymentUnlockButton]}
          onPress={() => handleRevealSingle(item.id, 'payment')}
          disabled={revealing}
        >
          <Ionicons name="card" size={16} color="#ffffff" />
          <Text style={styles.unlockButtonText}>
            ${summary?.payment_cost}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );


  function getAbsoluteUrl(url: string | null | undefined): string | undefined {
    if (!url) return undefined;
    if (url.startsWith('http')) return url;
    if (url.startsWith('/media/')) return API_BASE_URL + url;
    // Handle case where URL doesn't have /media/ prefix but is a relative path
    if (!url.startsWith('/') && !url.startsWith('http')) {
      const fullUrl = `${API_BASE_URL}/media/${url}`;
      console.log('DEBUG getAbsoluteUrl (adding media prefix):', { original: url, full: fullUrl });
      return fullUrl;
    }
    return url;
  }

  const renderRevealedLike = ({ item }: { item: any }) => {
    console.log('DEBUG revealed:', item.liker_username, item.liker_profile_photo);
    return (
      <View style={styles.revealedLikeCard}>
        <View style={styles.revealedLikeHeader}>
          <View style={styles.profileSection}>
            <TouchableOpacity
  style={styles.profileImageContainer}
  onPress={() => {
    if (item.liker && item.liker > 0) {
      navigation.navigate('UserProfileDetail', { userId: item.liker, username: item.liker_username, fromWhoLikedYou: true } as any);
    }
  }}
  activeOpacity={0.8}
>
  {(() => {
    const imageSource = getProfileImageSource(item.liker_profile_photo);
    
    if (imageSource) {
      return (
        <Image 
          source={imageSource}
          style={styles.profileImage}
          onError={() => {
            // Optional: Handle image load errors
            console.log('Failed to load profile image for:', item.liker_username);
          }}
        />
      );
    } else {
      return (
        <View style={styles.defaultProfileImage}>
          <Ionicons name="person" size={24} color="#9ca3af" />
        </View>
      );
    }
  })()}
</TouchableOpacity>
            <View style={styles.profileInfoInline}>
              <View style={styles.profileInfoTextRow}>
                <Text style={styles.profileName}>{item.liker_username}</Text>
                {getAbsoluteUrl(item.liker_profile_photo) && (
                  <Image
                    source={{ uri: getAbsoluteUrl(item.liker_profile_photo) }}
                    style={styles.profilePicSmall}
                  />
                )}
              </View>
              <Text style={styles.profileCollege}>{item.liker_college_name}</Text>
              <View style={styles.unlockMethodBadge}>
                <Ionicons 
                  name={item.unlock_method === 'xp' ? 'diamond' : 'card'} 
                  size={12} 
                  color="#ffffff" 
                />
                <Text style={styles.unlockMethodText}>
                  {item.unlock_method === 'xp' ? 'XP Unlock' : 'Payment Unlock'}
                </Text>
              </View>
            </View>
          </View>
          <Text style={styles.likeDate}>
            {new Date(item.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric'
            })}
          </Text>
        </View>
        {(item.liker_bio || item.liker_hobbies) && (
          <View style={styles.profileDetails}>
            {item.liker_bio && (
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Bio</Text>
                <Text style={styles.detailText}>{item.liker_bio}</Text>
              </View>
            )}
            {item.liker_hobbies && (
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Hobbies</Text>
                <Text style={styles.detailText}>{item.liker_hobbies}</Text>
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderLikeItem = ({ item }: { item: any }) => {
    return item.is_revealed ? renderRevealedLike({ item }) : renderHiddenLike({ item });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient colors={["#ffffff", "#f8fafc"]} style={styles.gradient}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#ec4899" />
            <Text style={styles.loadingText}>Loading your admirers...</Text>
          </View>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={["#ffffff", "#f8fafc"]} style={styles.gradient}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>Who Liked You</Text>
            <Text style={styles.headerSubtitle}>
              {summary?.total_likes || 0} people are interested in you
            </Text>
          </View>
          <TouchableOpacity style={styles.refreshButton} onPress={fetchWhoLikedYou}>
            <Ionicons name="refresh" size={20} color="#6b7280" />
          </TouchableOpacity>
        </View>
        {/* Stats Cards */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <View style={styles.statIconContainer}>
              <Ionicons name="heart" size={20} color="#ec4899" />
            </View>
            <Text style={styles.statNumber}>{summary?.total_likes || 0}</Text>
            <Text style={styles.statLabel}>Total Likes</Text>
          </View>
          <View style={styles.statCard}>
            <View style={styles.statIconContainer}>
              <Ionicons name="eye" size={20} color="#10b981" />
            </View>
            <Text style={styles.statNumber}>{summary?.revealed_count || 0}</Text>
            <Text style={styles.statLabel}>Revealed</Text>
          </View>
          <View style={styles.statCard}>
            <View style={styles.statIconContainer}>
              <Ionicons name="lock-closed" size={20} color="#f59e0b" />
            </View>
            <Text style={styles.statNumber}>{summary?.hidden_count || 0}</Text>
            <Text style={styles.statLabel}>Hidden</Text>
          </View>
        </View>
        {/* Reveal All Section */}
        {summary?.hidden_count && summary.hidden_count > 0 && (
          <View style={styles.revealAllSection}>
            <View style={styles.revealAllHeader}>
              <Ionicons name="flash" size={20} color="#ec4899" />
              <Text style={styles.revealAllTitle}>Reveal All at Once</Text>
            </View>
            <Text style={styles.revealAllSubtitle}>
              Unlock all {summary?.hidden_count || 0} hidden likes
            </Text>
            <View style={styles.revealAllButtons}>
              <TouchableOpacity
                style={[styles.revealAllButton, styles.xpRevealAllButton]}
                onPress={() => handleRevealAll('xp')}
                disabled={revealing}
              >
                <Ionicons name="diamond" size={18} color="#ffffff" />
                <Text style={styles.revealAllButtonText}>
                  XP ({(summary?.xp_cost || 0) * (summary?.hidden_count || 0)})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.revealAllButton, styles.paymentRevealAllButton]}
                onPress={() => handleRevealAll('payment')}
                disabled={revealing}
              >
                <Ionicons name="card" size={18} color="#ffffff" />
                <Text style={styles.revealAllButtonText}>
                  ${summary?.payment_cost || 0}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
        {/* Empty State */}
        {(!details?.likes || details.likes.length === 0) && (
          <View style={[styles.emptyState, { paddingBottom: insets.bottom + 90 }]}> {/* Add extra bottom padding for nav */}
            <View style={styles.emptyIconContainer}>
              <Ionicons name="heart-outline" size={60} color="#d1d5db" />
            </View>
            <Text style={styles.emptyTitle}>No likes yet</Text>
            <Text style={styles.emptySubtitle}>
              Start swiping to get likes from other users!
            </Text>
          </View>
        )}
        {/* Likes List */}
        {details?.likes && details.likes.length > 0 && (
          <FlatList
            data={details.likes}
            renderItem={renderLikeItem}
            keyExtractor={(item) => item.id.toString()}
            style={styles.list}
            contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 90 }]}
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
          />
        )}
        {/* Loading Overlay */}
        {revealing && (
          <View style={styles.overlay}>
            <View style={styles.overlayContent}>
              <ActivityIndicator size="large" color="#ffffff" />
              <Text style={styles.overlayText}>Revealing identity...</Text>
            </View>
          </View>
        )}
      </LinearGradient>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  gradient: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 16,
    paddingHorizontal: 24,
    marginTop: 30,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 11,
  },
  headerSubtitle: {
    fontSize: 14,
    color: "#6b7280",
    fontWeight: "500",
  },
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#f3f4f6",
    justifyContent: "center",
    alignItems: "center",
  },
  statsContainer: {
    flexDirection: "row",
    paddingHorizontal: 24,
    marginBottom: 20,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  statIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#fef3c7",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: "#6b7280",
    fontWeight: "500",
  },
  revealAllSection: {
    marginHorizontal: 24,
    marginBottom: 24,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  revealAllHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  revealAllTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginLeft: 8,
  },
  revealAllSubtitle: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 16,
  },
  revealAllButtons: {
    flexDirection: "row",
    gap: 12,
  },
  revealAllButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
  },
  xpRevealAllButton: {
    backgroundColor: "#ec4899",
  },
  paymentRevealAllButton: {
    backgroundColor: "#10b981",
  },
  revealAllButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 100, // Space for bottom tab
  },
  separator: {
    height: 12,
  },
  hiddenLikeCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  hiddenLikeContent: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  mysteryIconContainer: {
    position: "relative",
    marginRight: 16,
  },
  questionMark: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#ec4899",
    justifyContent: "center",
    alignItems: "center",
  },
  questionMarkText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "bold",
  },
  hiddenLikeInfo: {
    flex: 1,
  },
  hiddenLikeTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 4,
  },
  hiddenLikeSubtitle: {
    fontSize: 14,
    color: "#6b7280",
  },
  unlockOptions: {
    flexDirection: "row",
    gap: 12,
  },
  unlockButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    gap: 6,
  },
  xpUnlockButton: {
    backgroundColor: "#ec4899",
  },
  paymentUnlockButton: {
    backgroundColor: "#10b981",
  },
  unlockButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  revealedLikeCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  revealedLikeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  profileSection: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  profileImageContainer: {
    marginRight: 12,
  },
  profileImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  defaultProfileImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#f3f4f6",
    justifyContent: "center",
    alignItems: "center",
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 2,
  },
  profileCollege: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 6,
  },
  unlockMethodBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ec4899",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: "flex-start",
    gap: 4,
  },
  unlockMethodText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "600",
  },
  likeDate: {
    fontSize: 12,
    color: "#9ca3af",
  },
  profileDetails: {
    gap: 12,
  },
  detailItem: {
    gap: 4,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6b7280",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  detailText: {
    fontSize: 14,
    color: "#374151",
    lineHeight: 20,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  emptyIconContainer: {
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    color: "#6b7280",
    textAlign: "center",
    lineHeight: 22,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#6b7280",
    fontWeight: "500",
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  overlayContent: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  overlayText: {
    color: "#1f2937",
    fontSize: 16,
    fontWeight: "600",
    marginTop: 12,
  },
  profileInfoRow: { flexDirection: 'row', alignItems: 'center' },
  profilePicSmall: { width: 28, height: 28, borderRadius: 14, marginRight: 8 },
  profileInfoInline: { flex: 1, justifyContent: 'center' },
  profileInfoTextRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

export default WhoLikedYouScreen;
