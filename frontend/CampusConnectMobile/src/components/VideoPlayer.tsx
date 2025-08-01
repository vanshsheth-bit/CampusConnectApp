import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import Ionicons from 'react-native-vector-icons/Ionicons';

interface VideoPlayerProps {
  uri: string;
  paused?: boolean;
  style?: any;
}

const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 2000;

const VideoPlayer: React.FC<VideoPlayerProps> = ({ uri, paused = true, style }) => {
  // State and refs (declare only once)
  const videoRef = React.useRef<Video>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [playbackStatus, setPlaybackStatus] = React.useState<AVPlaybackStatus | null>(null);
  const [attempts, setAttempts] = React.useState(0);
  const retryTimeout = React.useRef<NodeJS.Timeout | null>(null);

  // Log initial URI and handle missing URI
  React.useEffect(() => {
    if (!uri) {
      console.error('[VideoPlayer] No URI provided!');
      setError('No video URL provided.');
      setIsLoading(false);
      return;
    }
    console.log('[VideoPlayer] Loading video URI:', uri);
    setIsLoading(true);
    setError(null);
    setAttempts(0);
    if (retryTimeout.current) {
      clearTimeout(retryTimeout.current);
      retryTimeout.current = null;
    }
    // Cleanup on unmount
    return () => {
      if (retryTimeout.current) {
        clearTimeout(retryTimeout.current);
        retryTimeout.current = null;
      }
    };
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
    setAttempts(0);
    if (retryTimeout.current) {
      clearTimeout(retryTimeout.current);
      retryTimeout.current = null;
    }
    if (videoRef.current && uri) {
      videoRef.current.loadAsync({ uri }, {}, false);
    }
  };

  const handleError = (e: any) => {
    console.error('[VideoPlayer] Video playback error:', e);
    console.error('[VideoPlayer] Failed video URI:', uri);
    console.error('[VideoPlayer] Current playbackStatus:', playbackStatus);
    if (attempts < MAX_RETRIES) {
      setAttempts(a => a + 1);
      retryTimeout.current = setTimeout(() => {
        setIsLoading(true);
        setError(null);
        if (videoRef.current && uri) {
          videoRef.current.loadAsync({ uri }, {}, false);
        }
      }, RETRY_DELAY_MS);
    } else {
      setError(`Failed to load video after ${MAX_RETRIES} attempts.\nURI: ${uri}\nError: ${JSON.stringify(e)}`);
      setIsLoading(false);
    }
  };

  // Fallback UI if no valid URI
  if (!uri) {
    return (
      <View style={[styles.container, style, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#18181b' }]}> 
        <Ionicons name="alert-circle" size={36} color="#ef4444" />
        <Text style={{ color: '#fff', marginTop: 8, fontWeight: 'bold' }}>No video URL</Text>
        <Text style={{ color: '#fff', fontSize: 12, marginTop: 4 }}>This video is missing or broken.</Text>
      </View>
    );
  }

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
        onError={handleError}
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
