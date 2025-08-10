// src/utils/swipe-api.ts

import api from "./api";
import { API_BASE_URL } from "./api";
import type { SwipeResponse, SwipeProfile } from "../types/profile";

export interface SwipeAction {
  profile_id: number
  action: "like" | "pass"
}

export interface WhoLikedYouResponse {
  total_likes: number
  revealed_count: number
  hidden_count: number
  xp_cost: number
  payment_cost: number
  has_hidden_likes: boolean
}

export interface WhoLikedYouDetailResponse {
  likes: Array<{
    id: number
    liker: number | null
    liker_username: string
    liker_profile_photo: string | null
    liker_college_name: string | null
    liker_bio: string | null
    liker_hobbies: string | null
    is_revealed: boolean
    revealed_at: string | null
    unlock_method: string | null
    created_at: string
  }>
}

export const mapSwipeResponseToProfile = (data: SwipeResponse): SwipeProfile => {
  // Convert relative URLs to absolute URLs
  const getAbsoluteUrl = (url: string | null): string | null => {
    if (!url) return null;
    if (url.startsWith('http')) return url;
    return `${API_BASE_URL}${url}`;
  };

  return {
    id: data.user_id,
    name: data.name,
    profile_photo: getAbsoluteUrl(data.profile_photo),
    gender: data.gender,
    college_name: data.college_name,
    intent: data.intent,
    bio: data.bio ?? "",
    hobbies: data.hobbies ?? "",
    extra_photos: (data.extra_photos ?? []).map(photo => getAbsoluteUrl(photo)).filter((url): url is string => url !== null),
  };
};

export const swipeAPI = {
  // Get next profile to swipe
  getNextProfile: (params?: { gender?: string; intent?: string; same_college?: boolean; college_id?: number; year?: string|null }): Promise<{ data: SwipeResponse }> => {
    if (params && (params.gender || params.intent || params.same_college !== undefined || params.college_id !== undefined || params.year)) {
      const query = [];
      if (params.gender) query.push(`gender=${encodeURIComponent(params.gender)}`);
      if (params.intent) query.push(`intent=${encodeURIComponent(params.intent)}`);
      if (params.same_college !== undefined) query.push(`same_college=${params.same_college}`);
      if (params.college_id !== undefined && params.college_id !== null) query.push(`college_id=${params.college_id}`);
      if (params.year) query.push(`year=${encodeURIComponent(params.year)}`);
      const url = `/matching/swipe/profile/?${query.join('&')}`;
      return api.get(url);
    }
    return api.get("/matching/swipe/profile/");
  },

  // Submit swipe action (like/pass)
  submitSwipeAction: (action: SwipeAction): Promise<{ data: SwipeResponse }> =>
    
    api.post("/matching/swipe/action/",{ target_user_id: action.profile_id,  // ✅ Rename key
    action: action.action,}),

  // Refresh profiles (get new batch)
  refreshProfiles: (): Promise<{ data: SwipeResponse }> => api.post("/matching/swipe/refresh/"),

  // New WhoLikedYou API functions
  getWhoLikedYou: (): Promise<{ data: WhoLikedYouResponse }> => 
    api.get("/matching/who-liked-you/"),

  getWhoLikedYouDetail: (): Promise<{ data: WhoLikedYouDetailResponse }> => 
    api.get("/matching/who-liked-you/detail/"),

  revealWhoLikedYou: (likeId: number, unlockMethod: 'xp' | 'payment'): Promise<{ data: any }> =>
    api.post("/matching/who-liked-you/reveal/", {
      like_id: likeId,
      unlock_method: unlockMethod
    }),

  revealAllWhoLikedYou: (unlockMethod: 'xp' | 'payment'): Promise<{ data: any }> =>
    api.post("/matching/who-liked-you/reveal-all/", {
      unlock_method: unlockMethod
    }),

  acceptLike: (userId: number) =>
    api.post('/matching/accept-like/', { user_id: userId }),

  declineLike: (likeIdOrUserId: number, opts?: { likeId?: number, userId?: number }) => {
    // If opts.likeId is provided, send like_id; else, send user_id
    if (opts && opts.likeId) {
      return api.post('/matching/decline-like/', { like_id: opts.likeId });
    } else if (opts && opts.userId) {
      return api.post('/matching/decline-like/', { user_id: opts.userId });
    } else {
      // fallback for legacy: treat likeIdOrUserId as user_id
      return api.post('/matching/decline-like/', { user_id: likeIdOrUserId });
    }
  },
};
