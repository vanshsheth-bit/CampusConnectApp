// utils/imageUtils.ts
import { API_BASE_URL } from './api'; // Adjust import path as needed

export const getImageUrl = (imagePath: string | null | undefined): string | null => {
  if (!imagePath) {
    console.warn('[getImageUrl] No imagePath provided');
    return null;
  }

  // Full URL - return as-is
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    console.log('[getImageUrl] Returning absolute URL:', imagePath);
    return imagePath;
  }

  // Local file URI - return as-is
  if (imagePath.startsWith('file://')) {
    console.log('[getImageUrl] Returning local file URI:', imagePath);
    return imagePath;
  }

  // CRITICAL FIX: Better Cloudinary public_id detection
  const cloudName = 'dla3j8msj';

  // Check if this looks like a Cloudinary public_id (contains folder structure)
  if (imagePath.includes('/') && !imagePath.startsWith('/media/')) {
    // Likely a Cloudinary public_id like "chat_media/abc123"
    // Remove any file extension
    let publicId = imagePath;
    if (publicId.includes('.')) {
      publicId = publicId.substring(0, publicId.lastIndexOf('.'));
    }
    const url = `https://res.cloudinary.com/${cloudName}/image/upload/${publicId}`;
    console.log('[getImageUrl] Detected Cloudinary public_id, constructed URL:', url);
    return url;
  }

  // Check for partial Cloudinary path patterns
  if (imagePath.includes('image/upload/') || imagePath.includes('video/upload/')) {
    const url = `https://res.cloudinary.com/${cloudName}/${imagePath}`;
    console.log('[getImageUrl] Partial Cloudinary path detected, constructed URL:', url);
    return url;
  }

  // Fallback: prepend API base URL for /media/ paths
  if (imagePath.startsWith('/media/')) {
    const url = `${API_BASE_URL}${imagePath}`;
    console.log('[getImageUrl] Prepending API_BASE_URL for /media/:', url);
    return url;
  }

  // Last resort: treat as relative path
  const url = `${API_BASE_URL}/media/${imagePath}`;
  console.log('[getImageUrl] Legacy path, constructed URL:', url);
  return url;
};

export const getProfileImageSource = (imagePath: string | null | undefined) => {
  const imageUrl = getImageUrl(imagePath);
  return imageUrl ? { uri: imageUrl } : null;
};