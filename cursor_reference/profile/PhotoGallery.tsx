
'use client';

import { useState } from 'react';

interface PhotoGalleryProps {
  gallery: string[];
  onAdd: (photo: string) => void;
  onDelete: (index: number) => void;
}

export default function PhotoGallery({ gallery, onAdd, onDelete }: PhotoGalleryProps) {
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [showAddOptions, setShowAddOptions] = useState(false);

  const handleAddPhoto = () => {
    const newPhoto = `https://readdy.ai/api/search-image?query=College%20student%20lifestyle%20photo%2C%20campus%20activity%2C%20social%20gathering%2C%20vibrant%20colors%2C%20natural%20lighting%2C%20candid%20moment&width=200&height=200&seq=gallery${Date.now()}&orientation=squarish`;
    onAdd(newPhoto);
    setShowAddOptions(false);
  };

  const handleDeletePhoto = (index: number) => {
    onDelete(index);
    setSelectedPhoto(null);
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-lg mb-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <div className="w-10 h-10 flex items-center justify-center bg-purple-100 rounded-full mr-3">
            <i className="ri-gallery-line text-purple-600 text-lg"></i>
          </div>
          <h2 className="text-lg font-semibold">Photo Gallery</h2>
        </div>
        
        <button 
          onClick={() => setShowAddOptions(!showAddOptions)}
          className="w-10 h-10 flex items-center justify-center bg-purple-500 text-white rounded-full !rounded-button"
        >
          <i className="ri-add-line text-lg"></i>
        </button>
      </div>
      
      {gallery.length === 0 ? (
        <div className="text-center py-12">
          <div className="w-16 h-16 flex items-center justify-center bg-gray-100 rounded-full mx-auto mb-4">
            <i className="ri-image-line text-gray-400 text-2xl"></i>
          </div>
          <p className="text-gray-500 text-sm">No photos yet. Add some to showcase yourself!</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {gallery.map((photo, index) => (
            <div key={index} className="relative aspect-square rounded-2xl overflow-hidden bg-gray-100">
              <img 
                src={photo} 
                alt={`Gallery ${index + 1}`}
                className="w-full h-full object-cover object-top cursor-pointer"
                onClick={() => setSelectedPhoto(photo)}
              />
              
              <button 
                onClick={() => handleDeletePhoto(index)}
                className="absolute top-2 right-2 w-6 h-6 flex items-center justify-center bg-red-500 text-white rounded-full opacity-90 !rounded-button"
              >
                <i className="ri-close-line text-xs"></i>
              </button>
            </div>
          ))}
        </div>
      )}
      
      {showAddOptions && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end">
          <div className="w-full bg-white rounded-t-3xl p-6 space-y-4">
            <div className="w-12 h-1 bg-gray-300 rounded-full mx-auto"></div>
            <h3 className="text-lg font-semibold text-center">Add Photo</h3>
            
            <div className="space-y-3">
              <button 
                onClick={handleAddPhoto}
                className="w-full py-3 bg-purple-500 text-white rounded-2xl font-medium !rounded-button"
              >
                <i className="ri-camera-line mr-2"></i>
                Take Photo
              </button>
              
              <button 
                onClick={handleAddPhoto}
                className="w-full py-3 bg-gray-100 text-gray-700 rounded-2xl font-medium !rounded-button"
              >
                <i className="ri-image-line mr-2"></i>
                Choose from Gallery
              </button>
              
              <button 
                onClick={() => setShowAddOptions(false)}
                className="w-full py-3 bg-gray-100 text-gray-700 rounded-2xl font-medium !rounded-button"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedPhoto && (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4">
          <div className="relative max-w-sm w-full">
            <img 
              src={selectedPhoto} 
              alt="Preview"
              className="w-full rounded-2xl"
            />
            
            <button 
              onClick={() => setSelectedPhoto(null)}
              className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center bg-white/20 text-white rounded-full backdrop-blur-sm !rounded-button"
            >
              <i className="ri-close-line text-lg"></i>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
