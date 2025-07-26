// src/utils/swipe-api.ts

import api from "./api";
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

export const mapSwipeResponseToProfile = (data: SwipeResponse): SwipeProfile => ({
  id: data.user_id,
  name: data.name,
  profile_photo: data.profile_photo ?? null,
  gender: data.gender,
  college_name: data.college_name,
  intent: data.intent,
  bio: data.bio ?? "",
  hobbies: data.hobbies ?? "",
  extra_photos: data.extra_photos ?? [],
})

export const swipeAPI = {
  // Get next profile to swipe
  getNextProfile: (): Promise<{ data: SwipeResponse }> => api.get("/matching/swipe/profile/"),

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

  declineLike: (userId: number) =>
    api.post('/matching/decline-like/', { user_id: userId }),
};
