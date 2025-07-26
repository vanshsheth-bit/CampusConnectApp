
'use client';

import { useState } from 'react';

interface ReferralSectionProps {
  referralCode: string;
}

export default function ReferralSection({ referralCode }: ReferralSectionProps) {
  const [showSuccess, setShowSuccess] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(referralCode);
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 2000);
  };

  const handleShare = () => {
    const shareText = `Join me on CampusConnect! Use my referral code: ${referralCode}`;
    if (navigator.share) {
      navigator.share({
        title: 'CampusConnect Referral',
        text: shareText,
      });
    } else {
      navigator.clipboard.writeText(shareText);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 2000);
    }
  };

  return (
    <div className="bg-gradient-to-r from-purple-500 to-pink-500 rounded-3xl p-6 shadow-lg mb-6 text-white">
      <div className="flex items-center mb-4">
        <div className="w-10 h-10 flex items-center justify-center bg-white/20 rounded-full mr-3">
          <i className="ri-gift-line text-white text-lg"></i>
        </div>
        <h2 className="text-lg font-semibold">Invite Friends</h2>
      </div>
      
      <p className="text-white/90 text-sm mb-4">
        Share your referral code and earn rewards when friends join!
      </p>
      
      <div className="bg-white/10 rounded-2xl p-4 mb-4 backdrop-blur-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-white/70 text-xs">Your Referral Code</p>
            <p className="text-xl font-bold tracking-wider">{referralCode}</p>
          </div>
          <div className="w-12 h-12 flex items-center justify-center bg-white/20 rounded-full">
            <i className="ri-qr-code-line text-white text-lg"></i>
          </div>
        </div>
      </div>
      
      <div className="flex space-x-3">
        <button 
          onClick={handleCopy}
          className="flex-1 py-3 bg-white/20 rounded-2xl font-medium backdrop-blur-sm !rounded-button"
        >
          <i className="ri-file-copy-line mr-2"></i>
          Copy Code
        </button>
        
        <button 
          onClick={handleShare}
          className="flex-1 py-3 bg-white text-purple-600 rounded-2xl font-medium !rounded-button"
        >
          <i className="ri-share-line mr-2"></i>
          Share
        </button>
      </div>
      
      {showSuccess && (
        <div className="fixed top-20 left-1/2 transform -translate-x-1/2 bg-green-500 text-white px-4 py-2 rounded-full text-sm shadow-lg z-50">
          <i className="ri-check-line mr-2"></i>
          Copied to clipboard!
        </div>
      )}
    </div>
  );
}
