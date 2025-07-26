
'use client';

import { useState } from 'react';

interface ProfileInfoProps {
  profileData: {
    username: string;
    college: string;
    gender: string;
    currentYear: string;
    branch: string;
  };
  onUpdate: (field: string, value: string) => void;
}

export default function ProfileInfo({ profileData, onUpdate }: ProfileInfoProps) {
  const [editingField, setEditingField] = useState<string | null>(null);
  const [tempValue, setTempValue] = useState('');

  const genderOptions = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];
  const yearOptions = ['Freshman', 'Sophomore', 'Junior', 'Senior', 'Graduate'];
  const branchOptions = ['Computer Science', 'Engineering', 'Business', 'Arts', 'Science', 'Medicine', 'Law'];

  const handleEdit = (field: string, currentValue: string) => {
    setEditingField(field);
    setTempValue(currentValue);
  };

  const handleSave = () => {
    if (editingField) {
      onUpdate(editingField, tempValue);
      setEditingField(null);
      setTempValue('');
    }
  };

  const handleCancel = () => {
    setEditingField(null);
    setTempValue('');
  };

  const renderField = (field: string, label: string, value: string, options?: string[]) => (
    <div className="flex items-center justify-between py-4 border-b border-gray-100 last:border-b-0">
      <div className="flex-1">
        <p className="text-sm text-gray-500">{label}</p>
        {editingField === field ? (
          options ? (
            <select 
              value={tempValue} 
              onChange={(e) => setTempValue(e.target.value)}
              className="mt-1 text-gray-900 font-medium bg-transparent border-none outline-none"
            >
              {options.map(option => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          ) : (
            <input 
              type="text" 
              value={tempValue} 
              onChange={(e) => setTempValue(e.target.value)}
              className="mt-1 text-gray-900 font-medium bg-transparent border-none outline-none w-full"
            />
          )
        ) : (
          <p className="text-gray-900 font-medium">{value}</p>
        )}
      </div>
      
      <div className="flex items-center space-x-2">
        {editingField === field ? (
          <>
            <button 
              onClick={handleSave}
              className="w-8 h-8 flex items-center justify-center bg-green-500 text-white rounded-full !rounded-button"
            >
              <i className="ri-check-line text-sm"></i>
            </button>
            <button 
              onClick={handleCancel}
              className="w-8 h-8 flex items-center justify-center bg-gray-400 text-white rounded-full !rounded-button"
            >
              <i className="ri-close-line text-sm"></i>
            </button>
          </>
        ) : (
          <button 
            onClick={() => handleEdit(field, value)}
            className="w-8 h-8 flex items-center justify-center bg-blue-100 text-blue-600 rounded-full !rounded-button"
          >
            <i className="ri-edit-line text-sm"></i>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="bg-white rounded-3xl p-6 shadow-lg mb-6">
      <div className="flex items-center mb-6">
        <div className="w-10 h-10 flex items-center justify-center bg-blue-100 rounded-full mr-3">
          <i className="ri-user-line text-blue-600 text-lg"></i>
        </div>
        <h2 className="text-lg font-semibold">Personal Information</h2>
      </div>
      
      <div className="space-y-2">
        {renderField('username', 'Username', profileData.username)}
        {renderField('college', 'College', profileData.college)}
        {renderField('gender', 'Gender', profileData.gender, genderOptions)}
        {renderField('currentYear', 'Current Year', profileData.currentYear, yearOptions)}
        {renderField('branch', 'Branch', profileData.branch, branchOptions)}
      </div>
    </div>
  );
}
