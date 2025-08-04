import { useEffect, useRef } from 'react';
import { RewardedAd, RewardedAdEventType, AdEventType } from 'react-native-google-mobile-ads';

interface RewardedAdManagerProps {
  adUnitId?: string;
  onReward: (reward: { type: string; amount: number }) => void;
  onError?: (error: any) => void;
  onClosed?: () => void;
}

// Use test ad unit ID for development
const DEFAULT_AD_UNIT_ID = __DEV__ 
  ? 'ca-app-pub-3940256099942544/5224354917' // Google's test ad unit ID for rewarded ads
  : 'ca-app-pub-3247932382543944/6932193467'; // Production ad unit ID

export default function RewardedAdManager({ adUnitId = DEFAULT_AD_UNIT_ID, onReward, onError, onClosed }: RewardedAdManagerProps) {
  const adRef = useRef<RewardedAd | null>(null);

  useEffect(() => {
    adRef.current = RewardedAd.createForAdRequest(adUnitId);
    const ad = adRef.current;
    const loadedListener = ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
      ad.show();
    });
    const rewardListener = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, (reward: { type: string; amount: number }) => {
      onReward(reward);
    });
    const closedListener = ad.addAdEventListener(AdEventType.CLOSED, () => {
      onClosed && onClosed();
    });
    const errorListener = ad.addAdEventListener(AdEventType.ERROR, (error: Error) => {
      onError && onError(error);
    });
    ad.load();
    return () => {
      loadedListener();
      rewardListener();
      closedListener();
      errorListener();
    };
  }, [adUnitId]);

  return null;
}
