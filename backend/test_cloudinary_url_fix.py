#!/usr/bin/env python
"""
Test script to verify the fix for malformed Cloudinary URLs in ChatMessageSerializer.

This script creates mock ChatMessage objects with various malformed media URLs
and tests if the serializer correctly normalizes them.

Run with: python test_cloudinary_url_fix.py
"""

import os
import sys
import django
import logging
from unittest.mock import MagicMock

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(levelname)s: %(message)s')

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

# Import after Django setup
from matching.serializers import ChatMessageSerializer
from matching.models import ChatMessage

# Mock settings for testing
django.conf.settings.CLOUDINARY_STORAGE = {'CLOUD_NAME': 'test-cloud'}

def create_mock_message(media_value, media_type=None):
    """Create a mock ChatMessage with the given media value"""
    message = MagicMock(spec=ChatMessage)
    message.id = 1
    message.media = media_value
    message.media_type = media_type
    return message

def test_serializer(test_cases):
    """Test the serializer with various test cases"""
    serializer = ChatMessageSerializer()
    
    for i, test_case in enumerate(test_cases):
        media_value = test_case['media']
        media_type = test_case.get('media_type')
        expected = test_case['expected']
        
        message = create_mock_message(media_value, media_type)
        result = serializer.get_media(message)
        
        if result == expected:
            logging.info(f"✅ Test {i+1} PASSED: {media_value} -> {result}")
        else:
            logging.error(f"❌ Test {i+1} FAILED: {media_value} -> {result} (expected {expected})")

def main():
    """Run tests for various malformed URL scenarios"""
    logging.info("Testing ChatMessageSerializer.get_media URL normalization...")
    
    test_cases = [
        # Test case 1: Simple public_id (no URL)
        {
            'media': 'chat_media/abc123',
            'media_type': 'image',
            'expected': 'https://res.cloudinary.com/test-cloud/image/upload/chat_media/abc123'
        },
        # Test case 2: Simple public_id for video
        {
            'media': 'chat_media/video123',
            'media_type': 'video',
            'expected': 'https://res.cloudinary.com/test-cloud/video/upload/chat_media/video123'
        },
        # Test case 3: Malformed public_id with auto/upload prefix
        {
            'media': 'auto/upload/chat_media/abc123',
            'media_type': 'image',
            'expected': 'https://res.cloudinary.com/test-cloud/image/upload/chat_media/abc123'
        },
        # Test case 4: Malformed public_id with video/upload prefix
        {
            'media': 'video/upload/chat_media/video123',
            'media_type': 'video',
            'expected': 'https://res.cloudinary.com/test-cloud/video/upload/chat_media/video123'
        },
        # Test case 5: Malformed public_id with multiple prefixes
        {
            'media': 'auto/upload/auto/upload/chat_media/abc123',
            'media_type': 'image',
            'expected': 'https://res.cloudinary.com/test-cloud/image/upload/chat_media/abc123'
        },
        # Test case 6: Full URL with correct format
        {
            'media': 'https://res.cloudinary.com/test-cloud/image/upload/chat_media/abc123',
            'media_type': 'image',
            'expected': 'https://res.cloudinary.com/test-cloud/image/upload/chat_media/abc123'
        },
        # Test case 7: Full URL with malformed format (auto instead of video)
        {
            'media': 'https://res.cloudinary.com/test-cloud/auto/upload/chat_media/video123',
            'media_type': 'video',
            'expected': 'https://res.cloudinary.com/test-cloud/video/upload/chat_media/video123'
        },
        # Test case 8: Full URL with repeated segments
        {
            'media': 'https://res.cloudinary.com/test-cloud/auto/upload/auto/upload/chat_media/abc123',
            'media_type': 'image',
            'expected': 'https://res.cloudinary.com/test-cloud/auto/upload/chat_media/abc123'
        },
        # Test case 9: Full URL with multiple repeated segments
        {
            'media': 'https://res.cloudinary.com/test-cloud/auto/upload/v1/auto/upload/auto/upload/chat_media/abc123',
            'media_type': 'image',
            'expected': 'https://res.cloudinary.com/test-cloud/auto/upload/chat_media/abc123'
        },
        # Test case 10: HTTP URL (should be converted to HTTPS)
        {
            'media': 'http://res.cloudinary.com/test-cloud/image/upload/chat_media/abc123',
            'media_type': 'image',
            'expected': 'https://res.cloudinary.com/test-cloud/image/upload/chat_media/abc123'
        },
    ]
    
    test_serializer(test_cases)
    logging.info("Testing complete!")

if __name__ == "__main__":
    main()