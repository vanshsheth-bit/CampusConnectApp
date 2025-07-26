// src/types/profile.ts

export type SwipeProfile = {
  id: number
  name: string
  profile_photo: string | null
  gender: string
  college_name: string
  intent: string
  bio: string
  hobbies: string
  extra_photos: string[]
  year?: string
  branch?: string
}



export type SwipeResponse = {
  user_id: number
  name: string
  profile_photo: string | null
  gender: string
  college_name: string
  intent: string
  bio?: string
  hobbies?: string
  extra_photos?: string[]
}


export interface SwipeAction {
  profile_id: number
  action: "like" | "pass"
}
