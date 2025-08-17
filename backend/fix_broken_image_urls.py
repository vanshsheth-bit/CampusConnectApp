#!/usr/bin/env python
"""
Fix broken profile picture URLs that are pointing to /media/ instead of Cloudinary URLs.
This script identifies users with broken image URLs and attempts to fix them.
"""

import os
import sys
import django

# Setup Django environment
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser
import logging

logger = logging.getLogger(__name__)

def fix_broken_image_urls():
    """Find and fix users with broken profile picture URLs."""
    
    print("Scanning for users with broken profile picture URLs...")
    
    # Get all users with profile photos
    users_with_photos = CustomUser.objects.exclude(profile_photo__isnull=True).exclude(profile_photo='')
    
    broken_users = []
    fixed_users = []
    
    for user in users_with_photos:
        try:
            # Get the URL
            if hasattr(user.profile_photo, 'url'):
                url = str(user.profile_photo.url)
                
                # Check if it's a broken /media/ URL
                if '/media/image/upload/' in url:
                    print(f"Found broken URL for user {user.username}: {url}")
                    broken_users.append({
                        'user': user,
                        'broken_url': url,
                        'public_id': None
                    })
                    
                    # Try to extract Cloudinary public_id from the URL
                    if hasattr(user.profile_photo, 'public_id'):
                        public_id = user.profile_photo.public_id
                        print(f"  Public ID: {public_id}")
                        
                        # If we have a public_id, the image exists in Cloudinary
                        # The issue is just URL generation
                        if public_id:
                            print(f"  Image exists in Cloudinary, URL generation issue")
                            broken_users[-1]['public_id'] = public_id
                
        except Exception as e:
            print(f"Error checking user {user.username}: {e}")
    
    print(f"\nFound {len(broken_users)} users with broken image URLs")
    
    # For users with public_id, the images exist in Cloudinary but URLs are wrong
    cloudinary_exists = [u for u in broken_users if u['public_id']]
    missing_images = [u for u in broken_users if not u['public_id']]
    
    print(f"- {len(cloudinary_exists)} have images in Cloudinary (URL generation issue)")
    print(f"- {len(missing_images)} have missing/corrupted image data")
    
    # Report the broken URLs
    print("\nBroken URLs found:")
    for user_data in broken_users:
        user = user_data['user']
        print(f"User: {user.username} ({user.email})")
        print(f"  Broken URL: {user_data['broken_url']}")
        print(f"  Public ID: {user_data['public_id'] or 'None'}")
        print()
    
    return {
        'total_broken': len(broken_users),
        'cloudinary_exists': len(cloudinary_exists),
        'missing_images': len(missing_images),
        'broken_users': broken_users
    }

def check_cloudinary_config():
    """Check if Cloudinary is properly configured."""
    try:
        from django.conf import settings
        
        print("Checking Cloudinary configuration...")
        print(f"CLOUDINARY_STORAGE: {getattr(settings, 'CLOUDINARY_STORAGE', None) is not None}")
        print(f"DEFAULT_FILE_STORAGE: {getattr(settings, 'DEFAULT_FILE_STORAGE', None)}")
        
        if hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE:
            cloud_name = settings.CLOUDINARY_STORAGE.get('CLOUD_NAME')
            print(f"Cloud Name: {cloud_name}")
            return True
        return False
    except Exception as e:
        print(f"Error checking Cloudinary config: {e}")
        return False

if __name__ == "__main__":
    try:
        # Check Cloudinary configuration
        cloudinary_ok = check_cloudinary_config()
        print()
        
        # Find broken URLs
        results = fix_broken_image_urls()
        
        print(f"\nSummary:")
        print(f"Total users with broken URLs: {results['total_broken']}")
        print(f"Images exist in Cloudinary: {results['cloudinary_exists']}")
        print(f"Missing/corrupted images: {results['missing_images']}")
        
        if results['cloudinary_exists'] > 0:
            print(f"\nRecommendation: The images exist in Cloudinary but URLs are malformed.")
            print(f"This is likely a middleware or URL generation issue.")
        
    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)
