#!/usr/bin/env python
"""
Test script to verify WebSocket notifications
Run this after starting your Django server and connecting with Postman
"""
import os
import django
import sys

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser
from notifications.utils import send_notification

def test_notification():
    print("🔍 Testing WebSocket Notifications...")
    print("=" * 50)
    
    # Get all users (you can modify this to test with a specific user)
    users = CustomUser.objects.all()
    
    if not users.exists():
        print("❌ No users found in database")
        return
    
    # Test with the first user
    test_user = users.first()
    print(f"👤 Testing with user: {test_user.username} (ID: {test_user.id})")
    print(f"📧 User email: {test_user.email}")
    
    # Test message
    test_message = f"🧪 Test notification at {django.utils.timezone.now()}"
    print(f"📝 Sending message: {test_message}")
    
    try:
        # Send the notification
        send_notification(test_user, test_message)
        print("✅ Notification sent successfully!")
        print(f"📡 Message should appear in WebSocket for user_{test_user.id}")
        
        # Check if it was saved to database
        from notifications.models import Notification
        latest_notification = Notification.objects.filter(user=test_user).order_by('-created_at').first()
        if latest_notification:
            print(f"💾 Saved to database: {latest_notification.message}")
        else:
            print("❌ Not saved to database")
            
    except Exception as e:
        print(f"❌ Error sending notification: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_notification() 