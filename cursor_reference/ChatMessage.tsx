'use client';

import { useState } from 'react';

interface Message {
  id: string;
  senderId: string;
  text?: string;
  image?: string;
  timestamp: Date;
  status: 'sent' | 'delivered' | 'read';
  type: 'text' | 'image' | 'emoji';
}

interface ChatMessageProps {
  message: Message;
  isOwn: boolean;
  isDarkMode: boolean;
}

export function ChatMessage({ message, isOwn, isDarkMode }: ChatMessageProps) {
  const [imageLoaded, setImageLoaded] = useState(false);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'sent':
        return <i className="ri-check-line text-gray-400 text-sm"></i>;
      case 'delivered':
        return <i className="ri-check-double-line text-gray-400 text-sm"></i>;
      case 'read':
        return <i className="ri-check-double-line text-blue-500 text-sm"></i>;
      default:
        return null;
    }
  };

  const messageAlignment = isOwn ? 'flex-row-reverse' : 'flex-row';
  const messageBg = isOwn 
    ? isDarkMode 
      ? 'bg-gradient-to-r from-purple-600 to-pink-600' 
      : 'bg-gradient-to-r from-purple-500 to-pink-500'
    : isDarkMode 
      ? 'bg-gray-700' 
      : 'bg-white';
  
  const textColor = isOwn 
    ? 'text-white' 
    : isDarkMode 
      ? 'text-white' 
      : 'text-gray-800';

  const messageRadius = isOwn 
    ? 'rounded-2xl rounded-br-md' 
    : 'rounded-2xl rounded-bl-md';

  return (
    <div className={`flex ${messageAlignment} items-end space-x-2 max-w-[80%] ${isOwn ? 'ml-auto' : 'mr-auto'}`}>
      <div className={`${messageBg} ${messageRadius} px-4 py-2 shadow-lg`}>
        {message.type === 'image' && message.image && (
          <div className="relative">
            <img
              src={message.image}
              alt="Shared image"
              className={`max-w-48 max-h-48 rounded-lg object-cover ${imageLoaded ? 'opacity-100' : 'opacity-0'} transition-opacity`}
              onLoad={() => setImageLoaded(true)}
            />
            {!imageLoaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-200 rounded-lg">
                <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
              </div>
            )}
          </div>
        )}
        
        {message.text && (
          <p className={`${textColor} text-sm leading-relaxed whitespace-pre-wrap`}>
            {message.text}
          </p>
        )}
        
        <div className={`flex items-center justify-between mt-1 space-x-2`}>
          <span className={`text-xs ${isOwn ? 'text-white/70' : isDarkMode ? 'text-gray-300' : 'text-gray-500'}`}>
            {formatTime(message.timestamp)}
          </span>
          
          {isOwn && (
            <div className="flex items-center">
              {getStatusIcon(message.status)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}