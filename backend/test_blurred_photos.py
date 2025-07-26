#!/usr/bin/env python
"""
Test script to check and generate blurred photos
"""
import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser

def check_blurred_photos():
    """Check and generate blurred photos for users"""
    users = CustomUser.objects.all()
    print(f"Total users: {users.count()}")
    
    users_with_profile_photos = 0
    users_with_blurred_photos = 0
    users_needing_blurred_photos = 0
    
    for user in users:
        if user.profile_photo:
            users_with_profile_photos += 1
            print(f"User {user.username} (ID: {user.id}):")
            print(f"  Profile photo: {user.profile_photo}")
            
            if user.blurred_profile_photo:
                users_with_blurred_photos += 1
                print(f"  Blurred photo: {user.blurred_profile_photo}")
            else:
                users_needing_blurred_photos += 1
                print(f"  No blurred photo - generating...")
                user.save()  # This should trigger blurred photo generation
                print(f"  Generated blurred photo: {user.blurred_profile_photo}")
            print()
    
    print(f"Summary:")
    print(f"  Users with profile photos: {users_with_profile_photos}")
    print(f"  Users with blurred photos: {users_with_blurred_photos}")
    print(f"  Users needing blurred photos: {users_needing_blurred_photos}")

if __name__ == "__main__":
    print("🔍 Checking blurred photos...")
    check_blurred_photos()
    print("✅ Done!") 