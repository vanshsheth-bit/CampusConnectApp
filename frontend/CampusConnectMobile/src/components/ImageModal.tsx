import React from 'react';
import { Modal, View, Image, TouchableOpacity, Text, StyleSheet, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getProfileImageSource } from '../utils/imageUtils';

interface ImageModalProps {
  photos: string[];
  currentIndex: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

const { width, height } = Dimensions.get('window');

const ImageModal: React.FC<ImageModalProps> = ({ photos, currentIndex, onClose, onIndexChange }) => {
  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.overlay}>
        {/* Close Button */}
        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>
        {/* Previous Button */}
        {currentIndex > 0 && (
          <TouchableOpacity style={styles.leftBtn} onPress={() => onIndexChange(currentIndex - 1)}>
            <Ionicons name="chevron-back" size={32} color="#fff" />
          </TouchableOpacity>
        )}
        {/* Next Button */}
        {currentIndex < photos.length - 1 && (
          <TouchableOpacity style={styles.rightBtn} onPress={() => onIndexChange(currentIndex + 1)}>
            <Ionicons name="chevron-forward" size={32} color="#fff" />
          </TouchableOpacity>
        )}
        {/* Main Image */}
        <View style={styles.imageWrap}>
          <Image source={getProfileImageSource(photos[currentIndex]) || require('../assets/placeholder-profile.png')} style={styles.image} />
        </View>
        {/* Photo Counter */}
        <View style={styles.counter}>
          <Text style={styles.counterText}>{currentIndex + 1} / {photos.length}</Text>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: 40,
    right: 24,
    zIndex: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 20,
    padding: 8,
  },
  leftBtn: {
    position: 'absolute',
    left: 16,
    top: height / 2 - 24,
    zIndex: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 20,
    padding: 8,
  },
  rightBtn: {
    position: 'absolute',
    right: 16,
    top: height / 2 - 24,
    zIndex: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 20,
    padding: 8,
  },
  imageWrap: {
    width: width - 32,
    height: height * 0.7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
    borderRadius: 16,
  },
  counter: {
    position: 'absolute',
    bottom: 40,
    left: width / 2 - 40,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  counterText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
  },
});

export default ImageModal; 