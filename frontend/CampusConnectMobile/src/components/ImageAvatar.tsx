import React from 'react';
import { Image, View, StyleSheet } from 'react-native';

interface ImageAvatarProps {
  uri?: string | null;
  size?: number;
}

const ImageAvatar: React.FC<ImageAvatarProps> = ({ uri, size = 40 }) => {
  if (!uri) {
    return <View style={[styles.avatar, { width: size, height: size }]} />;
  }
  return (
    <Image
      source={{ uri }}
      style={[styles.avatar, { width: size, height: size }]}
      resizeMode="cover"
    />
  );
};

const styles = StyleSheet.create({
  avatar: {
    borderRadius: 100,
    backgroundColor: '#e5e7eb',
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
});

export default ImageAvatar;
