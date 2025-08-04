import mobileAds from 'react-native-google-mobile-ads';

/**
 * Initialize the Google Mobile Ads SDK
 * This should be called early in the app lifecycle
 */
export const initializeAdMob = async () => {
  try {
    const adapterStatuses = await mobileAds().initialize();
    console.log('[AdMob] Mobile Ads SDK initialized successfully', adapterStatuses);
    return true;
  } catch (error) {
    console.error('[AdMob] Failed to initialize Mobile Ads SDK:', error);
    return false;
  }
};