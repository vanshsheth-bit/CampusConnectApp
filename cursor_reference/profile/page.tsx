
'use client';

import { useState } from 'react';
import ProfileHeader from './ProfileHeader';
import ProfileInfo from './ProfileInfo';
import ReferralSection from './ReferralSection';
import ProfileBio from './ProfileBio';
import PhotoGallery from './PhotoGallery';
import ProfileProgress from './ProfileProgress';

export default function ProfilePage() {
  const [profileData, setProfileData] = useState({
    profilePhoto: 'https://readdy.ai/api/search-image?query=Professional%20college%20student%20portrait%20photo%2C%20friendly%20smile%2C%20casual%20attire%2C%20modern%20campus%20background%2C%20natural%20lighting%2C%20high%20quality%20headshot&width=150&height=150&seq=profile1&orientation=squarish',
    username: 'alex_johnson',
    college: 'Stanford University',
    gender: 'Male',
    currentYear: 'Sophomore',
    branch: 'Computer Science',
    referralCode: 'ALEX2024',
    bio: 'Love coding, basketball, and making new friends on campus! Always down for a good conversation.',
    hobbies: ['Coding', 'Basketball', 'Photography', 'Music'],
    gallery: [
      'https://readdy.ai/api/search-image?query=College%20student%20playing%20basketball%20on%20campus%20court%2C%20dynamic%20action%20shot%2C%20sports%20photography%2C%20vibrant%20colors%2C%20outdoor%20setting&width=200&height=200&seq=gallery1&orientation=squarish',
      'https://readdy.ai/api/search-image?query=Group%20of%20college%20friends%20studying%20together%20in%20modern%20library%2C%20collaborative%20learning%2C%20books%20and%20laptops%2C%20bright%20academic%20environment&width=200&height=200&seq=gallery2&orientation=squarish',
      'https://readdy.ai/api/search-image?query=College%20student%20taking%20photos%20with%20camera%2C%20creative%20hobby%2C%20campus%20environment%2C%20artistic%20composition%2C%20natural%20lighting&width=200&height=200&seq=gallery3&orientation=squarish'
    ]
  });

  const handleProfileUpdate = (field: string, value: any) => {
    setProfileData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handlePhotoUpload = (newPhoto: string) => {
    setProfileData(prev => ({
      ...prev,
      profilePhoto: newPhoto
    }));
  };

  const handleGalleryAdd = (newPhoto: string) => {
    setProfileData(prev => ({
      ...prev,
      gallery: [...prev.gallery, newPhoto]
    }));
  };

  const handleGalleryDelete = (index: number) => {
    setProfileData(prev => ({
      ...prev,
      gallery: prev.gallery.filter((_, i) => i !== index)
    }));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-purple-50">
      <ProfileHeader 
        profilePhoto={profileData.profilePhoto}
        onPhotoUpload={handlePhotoUpload}
      />
      
      <div className="px-4 pb-20">
        <ProfileProgress profileData={profileData} />
        
        <ProfileInfo 
          profileData={profileData}
          onUpdate={handleProfileUpdate}
        />
        
        <ReferralSection 
          referralCode={profileData.referralCode}
        />
        
        <ProfileBio 
          bio={profileData.bio}
          hobbies={profileData.hobbies}
          onUpdate={handleProfileUpdate}
        />
        
        <PhotoGallery 
          gallery={profileData.gallery}
          onAdd={handleGalleryAdd}
          onDelete={handleGalleryDelete}
        />
      </div>
    </div>
  );
}
