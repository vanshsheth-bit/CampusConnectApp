import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import Ionicons from 'react-native-vector-icons/Ionicons';

interface VideoPlayerProps {
  uri: string;
  paused?: boolean;
  style?: any;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ uri, paused = true, style }) => {
  const videoRef = React.useRef<Video>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [playbackStatus, setPlaybackStatus] = React.useState<AVPlaybackStatus | null>(null);

  // Reset loading state when URI changes
  useEffect(() => {
    if (uri) {
      console.log('VideoPlayer loading URI:', uri);
      setIsLoading(true);
      setError(null);
    }
  }, [uri]);

  const handlePlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    setPlaybackStatus(status);
    if (status.isLoaded && !status.isBuffering) {
      setIsLoading(false);
    }
  };

  const handleRetry = () => {
    setError(null);
    setIsLoading(true);
    if (videoRef.current) {
      videoRef.current.loadAsync({ uri }, {}, false);
    }
  };

  return (
    <View style={[styles.container, style]}>
      <Video
        ref={videoRef}
        source={{ uri }}
        style={styles.video}
        useNativeControls
        resizeMode={ResizeMode.COVER}
        shouldPlay={!paused}
        onLoadStart={() => setIsLoading(true)}
        onLoad={() => setIsLoading(false)}
        onPlaybackStatusUpdate={handlePlaybackStatusUpdate}
        onError={e => {
          console.error('Video playback error:', e);
          console.error('Failed video URI:', uri);
          // If local file, don't treat as fatal error (optimistic/self-sent)
          if (uri && uri.startsWith('file:')) {
            setError(null);
            setIsLoading(false);
          } else {
            setError('Failed to load video');
            setIsLoading(false);
          }
        }}
      />
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color="#6366f1" size="large" />
          <Text style={styles.loadingText}>Loading video...</Text>
        </View>
      )}
      {error && (
        <View style={styles.errorOverlay}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={handleRetry}>
            <Ionicons name="refresh" size={20} color="#fff" />
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 180,
    height: 180,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#18181b',
  },
  video: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  loadingText: {
    color: '#fff',
    marginTop: 8,
    fontSize: 12,
    fontWeight: '500',
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    padding: 16,
  },
  errorText: {
    color: '#fff',
    marginBottom: 12,
    fontSize: 14,
    textAlign: 'center',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#6366f1',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  retryText: {
    color: '#fff',
    marginLeft: 6,
    fontSize: 14,
    fontWeight: '500',
  },
});

export default VideoPlayer;
