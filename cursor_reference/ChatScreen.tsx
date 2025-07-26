'use client';

import { useState, useEffect, useRef } from 'react';
import { ChatMessage } from './ChatMessage';
import { ChatInput } from './ChatInput';
import { EmojiPicker } from './EmojiPicker';

interface Message {
  id: string;
  senderId: string;
  text?: string;
  image?: string;
  timestamp: Date;
  status: 'sent' | 'delivered' | 'read';
  type: 'text' | 'image' | 'emoji';
}

interface User {
  id: string;
  name: string;
  avatar: string;
  isOnline: boolean;
  lastSeen?: Date;
}

interface ChatScreenProps {
  currentUserId: string;
  matchedUser: User;
  onBack: () => void;
}

export default function ChatScreen({ currentUserId, matchedUser, onBack }: ChatScreenProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Mock messages data
  const mockMessages: Message[] = [
    {
      id: '1',
      senderId: matchedUser.id,
      text: 'Hey! How are you doing? 😊',
      timestamp: new Date(Date.now() - 3600000),
      status: 'read',
      type: 'text'
    },
    {
      id: '2',
      senderId: currentUserId,
      text: 'Hi! I\'m doing great, thanks for asking! How about you?',
      timestamp: new Date(Date.now() - 3500000),
      status: 'read',
      type: 'text'
    },
    {
      id: '3',
      senderId: matchedUser.id,
      text: 'I\'m good too! I saw in your profile that you love hiking. I just went to this amazing trail last weekend!',
      timestamp: new Date(Date.now() - 3400000),
      status: 'read',
      type: 'text'
    },
    {
      id: '4',
      senderId: matchedUser.id,
      image: 'https://readdy.ai/api/search-image?query=Beautiful%20mountain%20hiking%20trail%2C%20scenic%20landscape%2C%20nature%20photography%2C%20outdoor%20adventure%2C%20hiking%20path%2C%20green%20trees%2C%20blue%20sky&width=300&height=200&seq=hiking1&orientation=landscape',
      timestamp: new Date(Date.now() - 3300000),
      status: 'read',
      type: 'image'
    },
    {
      id: '5',
      senderId: currentUserId,
      text: 'Wow, that looks absolutely stunning! 🏔️ Which trail is that?',
      timestamp: new Date(Date.now() - 3200000),
      status: 'read',
      type: 'text'
    },
    {
      id: '6',
      senderId: matchedUser.id,
      text: 'It\'s the Angels Landing trail in Zion! Have you been there before?',
      timestamp: new Date(Date.now() - 3100000),
      status: 'read',
      type: 'text'
    },
    {
      id: '7',
      senderId: currentUserId,
      text: 'No, but it\'s definitely on my bucket list now! Thanks for sharing 🙏',
      timestamp: new Date(Date.now() - 3000000),
      status: 'delivered',
      type: 'text'
    },
    {
      id: '8',
      senderId: currentUserId,
      text: 'Maybe we could plan a hiking trip together sometime? 😊',
      timestamp: new Date(Date.now() - 2900000),
      status: 'sent',
      type: 'text'
    }
  ];

  useEffect(() => {
    setMessages(mockMessages);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    // Simulate typing indicator
    const typingInterval = setInterval(() => {
      if (Math.random() > 0.8) {
        setIsTyping(true);
        setTimeout(() => setIsTyping(false), 2000);
      }
    }, 10000);

    return () => clearInterval(typingInterval);
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = () => {
    if (newMessage.trim() === '') return;

    const message: Message = {
      id: Date.now().toString(),
      senderId: currentUserId,
      text: newMessage,
      timestamp: new Date(),
      status: 'sent',
      type: 'text'
    };

    setMessages(prev => [...prev, message]);
    setNewMessage('');
    setShowEmojiPicker(false);

    // Simulate message delivery
    setTimeout(() => {
      setMessages(prev => 
        prev.map(msg => 
          msg.id === message.id ? { ...msg, status: 'delivered' } : msg
        )
      );
    }, 1000);

    // Simulate message read
    setTimeout(() => {
      setMessages(prev => 
        prev.map(msg => 
          msg.id === message.id ? { ...msg, status: 'read' } : msg
        )
      );
    }, 3000);
  };

  const handleEmojiSelect = (emoji: string) => {
    setNewMessage(prev => prev + emoji);
    setShowEmojiPicker(false);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const message: Message = {
          id: Date.now().toString(),
          senderId: currentUserId,
          image: e.target?.result as string,
          timestamp: new Date(),
          status: 'sent',
          type: 'image'
        };
        setMessages(prev => [...prev, message]);
      };
      reader.readAsDataURL(file);
    }
  };

  const themeClasses = {
    bg: isDarkMode ? 'bg-gray-900' : 'bg-gradient-to-br from-pink-50 via-purple-50 to-blue-50',
    header: isDarkMode ? 'bg-gray-800/90' : 'bg-white/90',
    text: isDarkMode ? 'text-white' : 'text-gray-800',
    messagesBg: isDarkMode ? 'bg-gray-800/50' : 'bg-white/50',
    inputBg: isDarkMode ? 'bg-gray-800/90' : 'bg-white/90'
  };

  return (
    <div className={`h-screen flex flex-col ${themeClasses.bg} relative`}>
      {/* Header */}
      <header className={`${themeClasses.header} backdrop-blur-md border-b border-pink-200 z-30`}>
        <div className="flex items-center px-4 py-3">
          <button
            onClick={onBack}
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-purple-100 transition-colors mr-3"
          >
            <i className="ri-arrow-left-line text-purple-600 text-xl"></i>
          </button>
          
          <div className="flex items-center flex-1">
            <div className="relative">
              <img
                src={matchedUser.avatar}
                alt={matchedUser.name}
                className="w-10 h-10 rounded-full object-cover"
              />
              {matchedUser.isOnline && (
                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-white"></div>
              )}
            </div>
            
            <div className="ml-3">
              <h2 className={`font-semibold ${themeClasses.text}`}>{matchedUser.name}</h2>
              {matchedUser.isOnline ? (
                <p className="text-green-500 text-sm">Online</p>
              ) : (
                <p className="text-gray-500 text-sm">
                  Last seen {matchedUser.lastSeen?.toLocaleTimeString() || 'recently'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-purple-100 transition-colors"
            >
              <i className={`${isDarkMode ? 'ri-sun-line' : 'ri-moon-line'} text-purple-600 text-xl`}></i>
            </button>
            
            <button className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-purple-100 transition-colors">
              <i className="ri-phone-line text-purple-600 text-xl"></i>
            </button>
            
            <button className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-purple-100 transition-colors">
              <i className="ri-vidicon-line text-purple-600 text-xl"></i>
            </button>
          </div>
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="space-y-4">
          {messages.map((message) => (
            <ChatMessage
              key={message.id}
              message={message}
              isOwn={message.senderId === currentUserId}
              isDarkMode={isDarkMode}
            />
          ))}
          
          {isTyping && (
            <div className="flex items-center space-x-2">
              <img
                src={matchedUser.avatar}
                alt={matchedUser.name}
                className="w-8 h-8 rounded-full"
              />
              <div className={`px-4 py-2 rounded-2xl ${isDarkMode ? 'bg-gray-700' : 'bg-gray-200'}`}>
                <div className="flex space-x-1">
                  <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce"></div>
                  <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                  <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                </div>
              </div>
            </div>
          )}
        </div>
        <div ref={messagesEndRef} />
      </div>

      {/* Emoji Picker */}
      {showEmojiPicker && (
        <EmojiPicker
          onEmojiSelect={handleEmojiSelect}
          onClose={() => setShowEmojiPicker(false)}
          isDarkMode={isDarkMode}
        />
      )}

      {/* Message Input */}
      <ChatInput
        value={newMessage}
        onChange={setNewMessage}
        onSend={handleSendMessage}
        onEmojiClick={() => setShowEmojiPicker(!showEmojiPicker)}
        onImageClick={() => fileInputRef.current?.click()}
        isDarkMode={isDarkMode}
      />

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="hidden"
      />
    </div>
  );
}