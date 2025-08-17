// utils/imageUtils.ts
import { API_BASE_URL } from './api'; // Adjust import path as needed

export const getImageUrl = (imagePath: string | null | undefined): string | null => {
  // Robust frontend helper for all media (image/video)
  if (!imagePath) {
    console.warn('[getImageUrl] No imagePath provided');
    return null;
  }

  // If it's already a full URL (starts with http:// or https://), return as-is
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    console.log('[getImageUrl] Returning absolute URL:', imagePath);
    return imagePath;
  }

  // If it's a local file URI (file://), return as-is for local display
  if (imagePath.startsWith('file://')) {
    console.log('[getImageUrl] Returning local file URI:', imagePath);
    return imagePath;
  }

  // Check if this is a Cloudinary URL pattern that was incorrectly stored
  // Pattern: image/upload/v{version}/{folder}/{public_id}.{ext}
  if (imagePath.includes('image/upload/v') && (imagePath.includes('profile_photos') || imagePath.includes('college_id_photos') || imagePath.includes('extra_photos'))) {
    // This is a Cloudinary path, construct the proper URL
    const cloudName = 'dla3j8msj'; // Your actual cloud name
    const url = `https://res.cloudinary.com/${cloudName}/${imagePath}`;
    console.log('[getImageUrl] Cloudinary path detected, constructed URL:', url);
    return url;
  }

  // Cloudinary public_id (no extension, not a URL, but may be valid for backend)
  if (!imagePath.includes('.') && !imagePath.startsWith('/media/')) {
    // Try to detect Cloudinary format (e.g. chat_media/abc123)
    if (imagePath.startsWith('chat_media/')) {
      // Fallback: guess Cloudinary video URL (for debugging)
      const cloudName = 'dla3j8msj'; // <-- replace with your actual cloud name or env var
      const url = `https://res.cloudinary.com/${cloudName}/video/upload/${imagePath}`;
      console.warn('[getImageUrl] Guessed Cloudinary URL:', url);
      return url;
    }
    console.warn('[getImageUrl] Unrecognized public_id, returning null:', imagePath);
    return null;
  }

  // If it starts with /media/ but is NOT a Cloudinary path, prepend the API base URL
  if (imagePath.startsWith('/media/') && !imagePath.includes('image/upload/v')) {
    const url = `${API_BASE_URL}${imagePath}`;
    console.log('[getImageUrl] Prepending API_BASE_URL for /media/:', url);
    return url;
  }

  // If we reach here, it's likely a Cloudinary path that wasn't caught above
  // This handles edge cases where Cloudinary paths don't match the exact pattern
  if (imagePath.includes('image/upload/')) {
    const cloudName = 'dla3j8msj';
    const url = `https://res.cloudinary.com/${cloudName}/${imagePath}`;
    console.log('[getImageUrl] Fallback Cloudinary detection, constructed URL:', url);
    return url;
  }

  // Otherwise, treat as relative path (legacy)
  const url = `${API_BASE_URL}/media/${imagePath}`;
  console.log('[getImageUrl] Legacy path, constructed URL:', url);
  return url;
};

export const getProfileImageSource = (imagePath: string | null | undefined) => {
  const imageUrl = getImageUrl(imagePath);
  return imageUrl ? { uri: imageUrl } : null;
};