#!/usr/bin/env python
"""
Debug script for blurred photos
"""
import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import CustomUser
from django.conf import settings

def debug_blurred_photos():
    """Debug blurred photo functionality"""
    print("🔍 Debugging Blurred Photos...")
    print("=" * 50)
    
    # Check settings
    print(f"📍 DEBUG: {settings.DEBUG}")
    print(f"📁 MEDIA_ROOT: {settings.MEDIA_ROOT}")
    print(f"🌐 MEDIA_URL: {settings.MEDIA_URL}")
    
    cloudinary_available = hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE is not None
    print(f"☁️ Cloudinary Available: {cloudinary_available}")
    
    if cloudinary_available:
        print(f"☁️ Cloudinary Storage: {settings.CLOUDINARY_STORAGE}")
    
    print("\n👥 User Photo Status:")
    print("-" * 30)
    
    users = CustomUser.objects.all()[:10]  # Check first 10 users
    print(f"Total users in DB: {CustomUser.objects.count()}")
    print(f"Checking first {len(users)} users...")
    
    users_with_photos = 0
    users_with_blurred = 0
    users_needing_blurred = 0
    
    for user in users:
        print(f"\n🧑 User: {user.username} (ID: {user.id})")
        
        if user.profile_photo:
            users_with_photos += 1
            print(f"  📸 Profile photo: {user.profile_photo}")
            print(f"  📸 Photo URL: {user.profile_photo.url if user.profile_photo else 'None'}")
            
            if user.blurred_profile_photo:
                users_with_blurred += 1
                print(f"  🌫️ Blurred photo: {user.blurred_profile_photo}")
                print(f"  🌫️ Blurred URL: {user.blurred_profile_photo.url if user.blurred_profile_photo else 'None'}")
            else:
                users_needing_blurred += 1
                print(f"  ❌ No blurred photo - generating...")
                try:
                    user.save()  # This should trigger blurred photo generation
                    user.refresh_from_db()
                    if user.blurred_profile_photo:
                        print(f"  ✅ Generated: {user.blurred_profile_photo}")
                        print(f"  ✅ Generated URL: {user.blurred_profile_photo.url}")
                        users_with_blurred += 1
                        users_needing_blurred -= 1
                    else:
                        print(f"  ❌ Failed to generate blurred photo")
                except Exception as e:
                    print(f"  ❌ Error generating: {e}")
        else:
            print(f"  ❌ No profile photo")
    
    print(f"\n📊 Summary:")
    print(f"  Users with profile photos: {users_with_photos}")
    print(f"  Users with blurred photos: {users_with_blurred}")
    print(f"  Users needing blurred photos: {users_needing_blurred}")
    
    # Test WhoLikedYou functionality
    print(f"\n💖 Who Liked You Test:")
    print("-" * 30)
    
    from matching.models import WhoLikedYou
    
    likes = WhoLikedYou.objects.all()[:5]
    print(f"Total likes in DB: {WhoLikedYou.objects.count()}")
    print(f"Checking first {len(likes)} likes...")
    
    for like in likes:
        print(f"\n💕 Like: {like}")
        print(f"  Liker: {like.liker.username}")
        print(f"  Liker has profile photo: {bool(like.liker.profile_photo)}")
        print(f"  Liker has blurred photo: {bool(like.liker.blurred_profile_photo)}")
        print(f"  Is revealed: {like.is_revealed}")
        print(f"  Hint revealed: {like.hint_revealed}")

if __name__ == "__main__":
    debug_blurred_photos()
    print("\n🎉 Debug completed!")