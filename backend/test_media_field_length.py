#!/usr/bin/env python
"""
Test script to verify the fix for the media field length issue in ChatMessage model.

This script creates a ChatMessage with a very long media URL and verifies that it can be saved
without causing a string truncation error.

Run with: python test_media_field_length.py
"""

import os
import sys
import django
import logging

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(levelname)s: %(message)s')

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

# Import after Django setup
from matching.models import ChatMessage
from django.contrib.auth import get_user_model

User = get_user_model()

def create_test_message_with_long_url():
    """Create a test message with a very long media URL"""
    # Get or create test users
    try:
        sender = User.objects.get(username='test_sender')
    except User.DoesNotExist:
        sender = User.objects.create_user(
            username='test_sender',
            email='test_sender@example.com',
            password='password123',
            college_name='Test College'
        )
    
    try:
        receiver = User.objects.get(username='test_receiver')
    except User.DoesNotExist:
        receiver = User.objects.create_user(
            username='test_receiver',
            email='test_receiver@example.com',
            password='password123',
            college_name='Test College'
        )
    
    # Create a very long Cloudinary URL (over 255 characters)
    long_url = 'https://res.cloudinary.com/test-cloud/video/upload/v1/video/upload/v1/auto/upload/v1/video/upload/'
    long_url += 'chat_media/very_long_file_name_with_many_characters_to_test_the_length_limit_of_the_media_field_'
    long_url += 'and_ensure_that_it_can_handle_urls_longer_than_255_characters_without_causing_truncation_errors_'
    long_url += 'this_is_a_very_long_url_indeed_but_it_should_work_now_with_our_fix.mp4'
    
    # Create and save the message
    message = ChatMessage(
        sender=sender,
        receiver=receiver,
        message='Test message with long media URL',
        match_id=1,
        media=long_url,
        media_type='video'
    )
    
    logging.info(f"Created message with media URL length: {len(long_url)}")
    
    try:
        message.save()
        logging.info("✅ SUCCESS: Message saved successfully with long media URL")
        logging.info(f"Saved media field length: {len(str(message.media))}")
        return True
    except Exception as e:
        logging.error(f"❌ ERROR: Failed to save message: {e}")
        return False

def main():
    """Run the test"""
    logging.info("Testing ChatMessage media field length fix...")
    success = create_test_message_with_long_url()
    
    if success:
        logging.info("Test completed successfully. The fix is working!")
    else:
        logging.error("Test failed. The fix is not working correctly.")

if __name__ == "__main__":
    main()