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

  // If it starts with /media/, prepend the API base URL
  if (imagePath.startsWith('/media/')) {
    return `${API_BASE_URL}${imagePath}`;
  }

  // If it's a relative path without leading slash, assume it needs /media/ prefix
  // This handles the case where the backend returns a path without the /media/ prefix
  if (!imagePath.startsWith('/')) {
    const fullUrl = `${API_BASE_URL}/media/${imagePath}`;
    console.log('DEBUG getImageUrl (adding media prefix):', { original: imagePath, full: fullUrl });
    return fullUrl;
  }
  
  // Fallback for any other case
  return `${API_BASE_URL}${imagePath}`;
};

export const getProfileImageSource = (imagePath: string | null | undefined) => {
  const imageUrl = getImageUrl(imagePath);
  return imageUrl ? { uri: imageUrl } : null;
};