
'use client';

import { useState } from 'react';
import Link from 'next/link';

interface ProfileHeaderProps {
  profilePhoto: string;
  onPhotoUpload: (photo: string) => void;
}

export default function ProfileHeader({ profilePhoto, onPhotoUpload }: ProfileHeaderProps) {
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);

  const handlePhotoChange = () => {
    const newPhoto = 'https://readdy.ai/api/search-image?query=Updated%20college%20student%20portrait%2C%20friendly%20expression%2C%20modern%20casual%20style%2C%20clean%20background%2C%20professional%20headshot%20quality&width=150&height=150&seq=profilenew&orientation=squarish';
    onPhotoUpload(newPhoto);
    setShowPhotoOptions(false);
  };

  return (
    <div className="relative bg-gradient-to-r from-blue-500 to-purple-600 pt-12 pb-8">
      <div className="absolute top-4 right-4">
        <Link href="/settings" className="w-10 h-10 flex items-center justify-center bg-white/20 rounded-full backdrop-blur-sm">
          <i className="ri-settings-3-line text-white text-lg"></i>
        </Link>
      </div>
      
      <div className="flex flex-col items-center">
        <div className="relative">
          <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-white shadow-xl">
            <img 
              src={profilePhoto} 
              alt="Profile" 
              className="w-full h-full object-cover object-top"
            />
          </div>
          
          <button 
            onClick={() => setShowPhotoOptions(!showPhotoOptions)}
            className="absolute -bottom-2 -right-2 w-10 h-10 flex items-center justify-center bg-white rounded-full shadow-lg !rounded-button"
          >
            <i className="ri-camera-line text-blue-600 text-lg"></i>
          </button>
        </div>
        
        <div className="mt-4 text-center">
          <h1 className="text-2xl font-bold text-white">My Profile</h1>
          <p className="text-white/80 text-sm mt-1">Complete your profile to get better matches</p>
        </div>
      </div>
      
      {showPhotoOptions && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end">
          <div className="w-full bg-white rounded-t-3xl p-6 space-y-4">
            <div className="w-12 h-1 bg-gray-300 rounded-full mx-auto"></div>
            <h3 className="text-lg font-semibold text-center">Change Profile Photo</h3>
            
            <div className="space-y-3">
              <button 
                onClick={handlePhotoChange}
                className="w-full py-3 bg-blue-500 text-white rounded-2xl font-medium !rounded-button"
              >
                <i className="ri-camera-line mr-2"></i>
                Take Photo
              </button>
              
              <button 
                onClick={handlePhotoChange}
                className="w-full py-3 bg-gray-100 text-gray-700 rounded-2xl font-medium !rounded-button"
              >
                <i className="ri-image-line mr-2"></i>
                Choose from Gallery
              </button>
              
              <button 
                onClick={() => setShowPhotoOptions(false)}
                className="w-full py-3 bg-gray-100 text-gray-700 rounded-2xl font-medium !rounded-button"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
