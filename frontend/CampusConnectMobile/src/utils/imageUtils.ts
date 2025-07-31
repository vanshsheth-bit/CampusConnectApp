// utils/imageUtils.ts
import { API_BASE_URL } from './api'; // Adjust import path as needed

export const getImageUrl = (imagePath: string | null | undefined): string | null => {
  if (!imagePath) {
    return null;
  }

  // If it's already a full URL (starts with http:// or https://), return as-is
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }

  // If it's a Cloudinary video public_id (no extension, not a URL), return null (defensive)
  if (!imagePath.includes('.') && !imagePath.startsWith('/media/')) {
    return null;
  }

  // If it starts with /media/, prepend the API base URL
  if (imagePath.startsWith('/media/')) {
    return `${API_BASE_URL}${imagePath}`;
  }

  // Otherwise, treat as relative path (legacy)
  return `${API_BASE_URL}/media/${imagePath}`;
};

export const getProfileImageSource = (imagePath: string | null | undefined) => {
  const imageUrl = getImageUrl(imagePath);
  return imageUrl ? { uri: imageUrl } : null;
};