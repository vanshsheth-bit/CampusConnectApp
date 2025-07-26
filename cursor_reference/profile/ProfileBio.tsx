
'use client';

import { useState } from 'react';

interface ProfileBioProps {
  bio: string;
  hobbies: string[];
  onUpdate: (field: string, value: any) => void;
}

export default function ProfileBio({ bio, hobbies, onUpdate }: ProfileBioProps) {
  const [editingBio, setEditingBio] = useState(false);
  const [tempBio, setTempBio] = useState(bio);
  const [showAddHobby, setShowAddHobby] = useState(false);
  const [newHobby, setNewHobby] = useState('');

  const handleBioSave = () => {
    if (tempBio.length <= 500) {
      onUpdate('bio', tempBio);
      setEditingBio(false);
    }
  };

  const handleAddHobby = () => {
    if (newHobby.trim() && !hobbies.includes(newHobby.trim())) {
      onUpdate('hobbies', [...hobbies, newHobby.trim()]);
      setNewHobby('');
      setShowAddHobby(false);
    }
  };

  const handleRemoveHobby = (hobbyToRemove: string) => {
    onUpdate('hobbies', hobbies.filter(hobby => hobby !== hobbyToRemove));
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-lg mb-6">
      <div className="flex items-center mb-6">
        <div className="w-10 h-10 flex items-center justify-center bg-green-100 rounded-full mr-3">
          <i className="ri-chat-3-line text-green-600 text-lg"></i>
        </div>
        <h2 className="text-lg font-semibold">About Me</h2>
      </div>
      
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <p className="font-medium text-gray-700">Bio</p>
          <button 
            onClick={() => {
              setEditingBio(!editingBio);
              setTempBio(bio);
            }}
            className="w-8 h-8 flex items-center justify-center bg-blue-100 text-blue-600 rounded-full !rounded-button"
          >
            <i className={editingBio ? "ri-close-line" : "ri-edit-line"} text-sm></i>
          </button>
        </div>
        
        {editingBio ? (
          <div>
            <textarea 
              value={tempBio}
              onChange={(e) => setTempBio(e.target.value)}
              maxLength={500}
              className="w-full p-3 border-2 border-blue-200 rounded-2xl resize-none focus:outline-none focus:border-blue-500"
              rows={4}
              placeholder="Tell others about yourself..."
            />
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs text-gray-500">
                {tempBio.length}/500 characters
              </span>
              <button 
                onClick={handleBioSave}
                disabled={tempBio.length > 500}
                className="px-4 py-2 bg-blue-500 text-white rounded-full text-sm font-medium disabled:opacity-50 !rounded-button"
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <p className="text-gray-600 leading-relaxed">{bio}</p>
        )}
      </div>
      
      <div>
        <div className="flex items-center justify-between mb-3">
          <p className="font-medium text-gray-700">Hobbies & Interests</p>
          <button 
            onClick={() => setShowAddHobby(!showAddHobby)}
            className="w-8 h-8 flex items-center justify-center bg-green-100 text-green-600 rounded-full !rounded-button"
          >
            <i className="ri-add-line text-sm"></i>
          </button>
        </div>
        
        {showAddHobby && (
          <div className="mb-3 flex space-x-2">
            <input 
              type="text"
              value={newHobby}
              onChange={(e) => setNewHobby(e.target.value)}
              placeholder="Add a hobby..."
              className="flex-1 px-3 py-2 border-2 border-green-200 rounded-xl focus:outline-none focus:border-green-500"
            />
            <button 
              onClick={handleAddHobby}
              className="px-4 py-2 bg-green-500 text-white rounded-xl font-medium !rounded-button"
            >
              Add
            </button>
          </div>
        )}
        
        <div className="flex flex-wrap gap-2">
          {hobbies.map((hobby, index) => (
            <div key={index} className="flex items-center bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm">
              <span>{hobby}</span>
              <button 
                onClick={() => handleRemoveHobby(hobby)}
                className="ml-2 w-4 h-4 flex items-center justify-center hover:bg-blue-200 rounded-full"
              >
                <i className="ri-close-line text-xs"></i>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
