'use client';

import { useState } from 'react';
import Link from 'next/link';
import ChatScreen from '../../components/ChatScreen';

interface Match {
  id: string;
  name: string;
  avatar: string;
  lastMessage: string;
  timestamp: Date;
  isOnline: boolean;
  unreadCount: number;
}

const mockMatches: Match[] = [
  {
    id: '1',
    name: 'Emma',
    avatar: 'https://readdy.ai/api/search-image?query=Beautiful%20college%20student%20smiling%20outdoors%2C%20natural%20lighting%2C%20casual%20style%2C%20authentic%20portrait%20photography%2C%20warm%20tones%2C%20genuine%20expression%2C%20university%20campus%20background&width=100&height=100&seq=emma_match&orientation=squarish',
    lastMessage: 'Maybe we could plan a hiking trip together sometime? 😊',
    timestamp: new Date(Date.now() - 3600000),
    isOnline: true,
    unreadCount: 2
  },
  {
    id: '2',
    name: 'Alex',
    avatar: 'https://readdy.ai/api/search-image?query=Young%20male%20college%20student%2C%20friendly%20smile%2C%20engineering%20lab%20background%2C%20casual%20clothing%2C%20natural%20lighting%2C%20authentic%20portrait&width=100&height=100&seq=alex_match&orientation=squarish',
    lastMessage: 'That sounds like a great idea! When are you free?',
    timestamp: new Date(Date.now() - 7200000),
    isOnline: false,
    unreadCount: 0
  },
  {
    id: '3',
    name: 'Sophia',
    avatar: 'https://readdy.ai/api/search-image?query=College%20student%20in%20library%2C%20studying%20biology%2C%20books%20and%20microscope%2C%20focused%20expression%2C%20academic%20environment%2C%20natural%20lighting&width=100&height=100&seq=sophia_match&orientation=squarish',
    lastMessage: 'Thanks for the study tips! Really helpful 📚',
    timestamp: new Date(Date.now() - 14400000),
    isOnline: true,
    unreadCount: 1
  },
  {
    id: '4',
    name: 'Marcus',
    avatar: 'https://readdy.ai/api/search-image?query=Confident%20young%20businessman%2C%20college%20senior%2C%20professional%20casual%20attire%2C%20urban%20background%2C%20natural%20lighting%2C%20entrepreneurial%20spirit&width=100&height=100&seq=marcus_match&orientation=squarish',
    lastMessage: 'Let\'s grab coffee sometime!',
    timestamp: new Date(Date.now() - 21600000),
    isOnline: false,
    unreadCount: 0
  },
  {
    id: '5',
    name: 'Zara',
    avatar: 'https://readdy.ai/api/search-image?query=Artistic%20college%20student%20in%20art%20museum%2C%20surrounded%20by%20paintings%2C%20creative%20expression%2C%20cultural%20environment%2C%20soft%20lighting&width=100&height=100&seq=zara_match&orientation=squarish',
    lastMessage: 'The art exhibition was amazing! 🎨',
    timestamp: new Date(Date.now() - 28800000),
    isOnline: true,
    unreadCount: 0
  }
];

export default function MatchesPage() {
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);

  const formatTimestamp = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 60) return `${minutes}m`;
    if (hours < 24) return `${hours}h`;
    return `${days}d`;
  };

  if (selectedMatch) {
    return (
      <ChatScreen
        currentUserId="current-user"
        matchedUser={{
          id: selectedMatch.id,
          name: selectedMatch.name,
          avatar: selectedMatch.avatar,
          isOnline: selectedMatch.isOnline,
          lastSeen: selectedMatch.timestamp
        }}
        onBack={() => setSelectedMatch(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-pink-50 via-purple-50 to-blue-50">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 bg-white/80 backdrop-blur-md border-b border-pink-200 z-30">
        <div className="flex items-center justify-between px-4 py-3">
          <Link href="/" className="w-8 h-8 flex items-center justify-center">
            <i className="ri-arrow-left-line text-purple-600 text-xl"></i>
          </Link>
          <h1 className="text-xl font-bold text-pink-600 font-pacifico">
            Matches
          </h1>
          <div className="w-8 h-8 flex items-center justify-center">
            <i className="ri-search-line text-purple-600 text-xl"></i>
          </div>
        </div>
      </header>

      {/* Matches List */}
      <main className="pt-16 pb-20">
        <div className="px-4 py-4">
          <div className="space-y-2">
            {mockMatches.map((match) => (
              <div
                key={match.id}
                onClick={() => setSelectedMatch(match)}
                className="flex items-center p-4 bg-white/70 backdrop-blur-sm rounded-2xl shadow-sm hover:shadow-md transition-all cursor-pointer hover:bg-white/80"
              >
                <div className="relative">
                  <img
                    src={match.avatar}
                    alt={match.name}
                    className="w-14 h-14 rounded-full object-cover"
                  />
                  {match.isOnline && (
                    <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-white"></div>
                  )}
                </div>

                <div className="flex-1 ml-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-gray-800">{match.name}</h3>
                    <span className="text-xs text-gray-500">
                      {formatTimestamp(match.timestamp)}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mt-1 truncate">
                    {match.lastMessage}
                  </p>
                </div>

                {match.unreadCount > 0 && (
                  <div className="w-6 h-6 bg-gradient-to-r from-pink-500 to-purple-500 rounded-full flex items-center justify-center ml-2">
                    <span className="text-white text-xs font-bold">
                      {match.unreadCount}
                    </span>
                  </div>
                )}

                <div className="ml-2">
                  <i className="ri-arrow-right-s-line text-gray-400"></i>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Empty State */}
        {mockMatches.length === 0 && (
          <div className="flex flex-col items-center justify-center h-96 px-6">
            <div className="w-24 h-24 bg-gradient-to-br from-pink-200 to-purple-200 rounded-full flex items-center justify-center mb-6">
              <i className="ri-message-3-line text-pink-600 text-4xl"></i>
            </div>
            <h2 className="text-2xl font-bold text-purple-800 mb-2">
              No Matches Yet
            </h2>
            <p className="text-purple-600 text-center mb-8">
              Start swiping to find your perfect match and start chatting!
            </p>
            <Link
              href="/"
              className="px-6 py-3 bg-gradient-to-r from-pink-500 to-purple-500 text-white rounded-full font-medium !rounded-button shadow-lg hover:shadow-xl transition-all"
            >
              Start Swiping
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}