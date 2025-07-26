'use client';

import { useState } from 'react';

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onEmojiClick: () => void;
  onImageClick: () => void;
  isDarkMode: boolean;
}

export function ChatInput({ 
  value, 
  onChange, 
  onSend, 
  onEmojiClick, 
  onImageClick, 
  isDarkMode 
}: ChatInputProps) {
  const [isFocused, setIsFocused] = useState(false);

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSend();
  };

  const themeClasses = {
    container: isDarkMode ? 'bg-gray-800/90' : 'bg-white/90',
    input: isDarkMode 
      ? 'bg-gray-700 text-white placeholder-gray-400 border-gray-600' 
      : 'bg-gray-100 text-gray-800 placeholder-gray-500 border-gray-200',
    button: isDarkMode 
      ? 'text-gray-400 hover:text-white' 
      : 'text-gray-500 hover:text-purple-600'
  };

  return (
    <form onSubmit={handleSubmit} className={`${themeClasses.container} backdrop-blur-md border-t border-pink-200 p-4`}>
      <div className="flex items-end space-x-3">
        {/* Emoji Button */}
        <button
          type="button"
          onClick={onEmojiClick}
          className={`w-10 h-10 flex items-center justify-center rounded-full hover:bg-purple-100 transition-colors ${themeClasses.button}`}
        >
          <i className="ri-emotion-line text-xl"></i>
        </button>

        {/* Image Button */}
        <button
          type="button"
          onClick={onImageClick}
          className={`w-10 h-10 flex items-center justify-center rounded-full hover:bg-purple-100 transition-colors ${themeClasses.button}`}
        >
          <i className="ri-image-line text-xl"></i>
        </button>

        {/* Message Input */}
        <div className="flex-1 relative">
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyPress={handleKeyPress}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="Type a message..."
            className={`w-full px-4 py-3 rounded-2xl border resize-none text-sm leading-relaxed min-h-[44px] max-h-32 ${themeClasses.input} ${
              isFocused ? 'border-purple-400 ring-2 ring-purple-100' : ''
            } transition-all`}
            rows={1}
            style={{ 
              scrollbarWidth: 'thin',
              scrollbarColor: isDarkMode ? '#6b7280 transparent' : '#d1d5db transparent'
            }}
          />
          
          {/* Character count indicator */}
          {value.length > 450 && (
            <div className="absolute -top-6 right-2 text-xs text-gray-500">
              {value.length}/500
            </div>
          )}
        </div>

        {/* Send Button */}
        <button
          type="submit"
          disabled={!value.trim()}
          className={`w-10 h-10 flex items-center justify-center rounded-full transition-all transform hover:scale-105 ${
            value.trim() 
              ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg' 
              : isDarkMode 
                ? 'bg-gray-700 text-gray-500' 
                : 'bg-gray-200 text-gray-400'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          <i className="ri-send-plane-2-fill text-lg"></i>
        </button>
      </div>
    </form>
  );
}