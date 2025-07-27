#!/usr/bin/env python
"""
Script to migrate existing local images to Cloudinary
Run this after Cloudinary is configured to move existing images
"""

import os
import django
from django.conf import settings

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import CustomUser, Photo
from django.core.files import File
import cloudinary
import cloudinary.uploader
from django.conf import settings

def migrate_images_to_cloudinary():
    """Migrate existing local images to Cloudinary"""
    print("🔄 Starting image migration to Cloudinary...")
    
    # Configure Cloudinary
    cloudinary.config(
        cloud_name=settings.CLOUDINARY_CLOUD_NAME,
        api_key=settings.CLOUDINARY_API_KEY,
        api_secret=settings.CLOUDINARY_API_SECRET
    )
    
    # Migrate profile photos
    users_with_profile_photos = CustomUser.objects.filter(profile_photo__isnull=False)
    print(f"📸 Found {users_with_profile_photos.count()} users with profile photos")
    
    for user in users_with_profile_photos:
        try:
            if user.profile_photo and hasattr(user.profile_photo, 'path'):
                local_path = user.profile_photo.path
                if os.path.exists(local_path):
                    print(f"🔄 Migrating profile photo for user {user.username}")
                    
                    # Upload to Cloudinary
                    result = cloudinary.uploader.upload(
                        local_path,
                        folder="profile_photos",
                        public_id=f"user_{user.id}_profile"
                    )
                    
                    # Update the model to use Cloudinary URL
                    user.profile_photo.name = result['secure_url']
                    user.save()
                    print(f"✅ Migrated profile photo for {user.username}")
                else:
                    print(f"⚠️ Profile photo file not found for {user.username}: {local_path}")
        except Exception as e:
            print(f"❌ Error migrating profile photo for {user.username}: {e}")
    
    # Migrate extra photos
    photos = Photo.objects.all()
    print(f"📸 Found {photos.count()} extra photos")
    
    for photo in photos:
        try:
            if photo.image and hasattr(photo.image, 'path'):
                local_path = photo.image.path
                if os.path.exists(local_path):
                    print(f"🔄 Migrating extra photo {photo.id} for user {photo.user.username}")
                    
                    # Upload to Cloudinary
                    result = cloudinary.uploader.upload(
                        local_path,
                        folder="extra_photos",
                        public_id=f"user_{photo.user.id}_extra_{photo.id}"
                    )
                    
                    # Update the model to use Cloudinary URL
                    photo.image.name = result['secure_url']
                    photo.save()
                    print(f"✅ Migrated extra photo {photo.id}")
                else:
                    print(f"⚠️ Extra photo file not found: {local_path}")
        except Exception as e:
            print(f"❌ Error migrating extra photo {photo.id}: {e}")
    
    # Migrate college ID photos
    users_with_college_photos = CustomUser.objects.filter(college_id_photo__isnull=False)
    print(f"📸 Found {users_with_college_photos.count()} users with college ID photos")
    
    for user in users_with_college_photos:
        try:
            if user.college_id_photo and hasattr(user.college_id_photo, 'path'):
                local_path = user.college_id_photo.path
                if os.path.exists(local_path):
                    print(f"🔄 Migrating college ID photo for user {user.username}")
                    
                    # Upload to Cloudinary
                    result = cloudinary.uploader.upload(
                        local_path,
                        folder="college_ids",
                        public_id=f"user_{user.id}_college_id"
                    )
                    
                    # Update the model to use Cloudinary URL
                    user.college_id_photo.name = result['secure_url']
                    user.save()
                    print(f"✅ Migrated college ID photo for {user.username}")
                else:
                    print(f"⚠️ College ID photo file not found for {user.username}: {local_path}")
        except Exception as e:
            print(f"❌ Error migrating college ID photo for {user.username}: {e}")
    
    print("🎉 Image migration completed!")

if __name__ == "__main__":
    migrate_images_to_cloudinary() 