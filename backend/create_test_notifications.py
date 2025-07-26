#!/usr/bin/env python
"""
Create test notifications for debugging
"""
import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from notifications.models import Notification
from users.models import CustomUser

def create_test_notifications():
    """Create test notifications for all users"""
    users = CustomUser.objects.all()
    
    for user in users:
        # Create some test notifications
        notifications = [
            f"Welcome to CampusConnect, {user.username}! 🎉",
            "Someone liked your profile! Check out who it might be.",
            "You have a new match! Start chatting now.",
            "Your profile was viewed by 5 people today.",
            "Don't forget to complete your profile for better matches!"
        ]
        
        for i, message in enumerate(notifications):
            Notification.objects.get_or_create(
                user=user,
                message=message,
                defaults={
                    'is_read': i > 2  # First 3 notifications are unread
                }
            )
    
    print(f"✅ Created test notifications for {users.count()} users")

if __name__ == "__main__":
    create_test_notifications() 