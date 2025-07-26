
'use client';

interface ProfileProgressProps {
  profileData: {
    profilePhoto: string;
    username: string;
    college: string;
    gender: string;
    currentYear: string;
    branch: string;
    bio: string;
    hobbies: string[];
    gallery: string[];
  };
}

export default function ProfileProgress({ profileData }: ProfileProgressProps) {
  const calculateProgress = () => {
    let completed = 0;
    const total = 9;
    
    if (profileData.profilePhoto) completed++;
    if (profileData.username) completed++;
    if (profileData.college) completed++;
    if (profileData.gender) completed++;
    if (profileData.currentYear) completed++;
    if (profileData.branch) completed++;
    if (profileData.bio) completed++;
    if (profileData.hobbies.length > 0) completed++;
    if (profileData.gallery.length > 0) completed++;
    
    return Math.round((completed / total) * 100);
  };

  const progress = calculateProgress();

  return (
    <div className="bg-white rounded-3xl p-6 shadow-lg mb-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center">
          <div className="w-10 h-10 flex items-center justify-center bg-orange-100 rounded-full mr-3">
            <i className="ri-trophy-line text-orange-600 text-lg"></i>
          </div>
          <div>
            <h2 className="text-lg font-semibold">Profile Completion</h2>
            <p className="text-sm text-gray-500">Complete your profile to get better matches</p>
          </div>
        </div>
        
        <div className="text-right">
          <p className="text-2xl font-bold text-orange-600">{progress}%</p>
          <p className="text-xs text-gray-500">Complete</p>
        </div>
      </div>
      
      <div className="relative">
        <div className="w-full bg-gray-200 rounded-full h-3">
          <div 
            className="bg-gradient-to-r from-orange-400 to-orange-600 h-3 rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        
        {progress >= 80 && (
          <div className="absolute -top-8 right-0 bg-orange-500 text-white px-2 py-1 rounded-lg text-xs">
            <i className="ri-star-line mr-1"></i>
            Almost there!
          </div>
        )}
      </div>
      
      {progress < 100 && (
        <div className="mt-4 p-3 bg-orange-50 rounded-2xl">
          <p className="text-sm text-orange-700 font-medium">
            <i className="ri-lightbulb-line mr-2"></i>
            Complete your profile to unlock premium features and get better matches!
          </p>
        </div>
      )}
    </div>
  );
}
