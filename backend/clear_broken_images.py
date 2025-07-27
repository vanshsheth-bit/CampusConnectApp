#!/usr/bin/env python
"""
Script to clear broken image references from the database
Run this when local image files are lost but database still has references
"""

import os
import django
from django.conf import settings

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import CustomUser, Photo

def clear_broken_image_references():
    """Clear broken image references from the database"""
    print("🧹 Clearing broken image references...")
    
    # Clear profile photos that don't exist
    users_with_profile_photos = CustomUser.objects.filter(profile_photo__isnull=False)
    print(f"📸 Found {users_with_profile_photos.count()} users with profile photos")
    
    cleared_profile_photos = 0
    for user in users_with_profile_photos:
        try:
            if user.profile_photo and hasattr(user.profile_photo, 'path'):
                local_path = user.profile_photo.path
                if not os.path.exists(local_path):
                    print(f"🧹 Clearing broken profile photo for {user.username}")
                    user.profile_photo = None
                    user.save()
                    cleared_profile_photos += 1
        except Exception as e:
            print(f"❌ Error checking profile photo for {user.username}: {e}")
            # Clear it anyway since we can't access it
            user.profile_photo = None
            user.save()
            cleared_profile_photos += 1
    
    print(f"✅ Cleared {cleared_profile_photos} broken profile photos")
    
    # Clear extra photos that don't exist
    photos = Photo.objects.all()
    print(f"📸 Found {photos.count()} extra photos")
    
    cleared_extra_photos = 0
    for photo in photos:
        try:
            if photo.image and hasattr(photo.image, 'path'):
                local_path = photo.image.path
                if not os.path.exists(local_path):
                    print(f"🧹 Clearing broken extra photo {photo.id}")
                    photo.delete()
                    cleared_extra_photos += 1
        except Exception as e:
            print(f"❌ Error checking extra photo {photo.id}: {e}")
            # Delete it anyway since we can't access it
            photo.delete()
            cleared_extra_photos += 1
    
    print(f"✅ Cleared {cleared_extra_photos} broken extra photos")
    
    # Clear college ID photos that don't exist
    users_with_college_photos = CustomUser.objects.filter(college_id_photo__isnull=False)
    print(f"📸 Found {users_with_college_photos.count()} users with college ID photos")
    
    cleared_college_photos = 0
    for user in users_with_college_photos:
        try:
            if user.college_id_photo and hasattr(user.college_id_photo, 'path'):
                local_path = user.college_id_photo.path
                if not os.path.exists(local_path):
                    print(f"🧹 Clearing broken college ID photo for {user.username}")
                    user.college_id_photo = None
                    user.save()
                    cleared_college_photos += 1
        except Exception as e:
            print(f"❌ Error checking college ID photo for {user.username}: {e}")
            # Clear it anyway since we can't access it
            user.college_id_photo = None
            user.save()
            cleared_college_photos += 1
    
    print(f"✅ Cleared {cleared_college_photos} broken college ID photos")
    
    print("🎉 Cleanup completed! Users can now re-upload their images to Cloudinary.")

if __name__ == "__main__":
    clear_broken_image_references() 