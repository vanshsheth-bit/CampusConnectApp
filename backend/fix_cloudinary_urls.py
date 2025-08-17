#!/usr/bin/env python
"""
Fix broken Cloudinary URLs by updating the middleware and checking for missing cloud name.
"""

import os
import sys
import django

# Setup Django environment
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser
from django.conf import settings
import re

def extract_cloud_name_from_existing_urls():
    """Try to extract the Cloudinary cloud name from existing working URLs."""
    
    users_with_photos = CustomUser.objects.exclude(profile_photo__isnull=True).exclude(profile_photo='')
    
    for user in users_with_photos[:10]:  # Check first 10 users
        try:
            if hasattr(user.profile_photo, 'url'):
                url = str(user.profile_photo.url)
                
                # Look for Cloudinary URL pattern: https://res.cloudinary.com/{cloud_name}/
                cloudinary_match = re.search(r'https://res\.cloudinary\.com/([^/]+)/', url)
                if cloudinary_match:
                    cloud_name = cloudinary_match.group(1)
                    print(f"Found cloud name from existing URL: {cloud_name}")
                    return cloud_name
                    
        except Exception as e:
            continue
    
    return None

def check_broken_urls():
    """Check for users with broken /media/ URLs."""
    
    print("Checking for broken image URLs...")
    
    users_with_photos = CustomUser.objects.exclude(profile_photo__isnull=True).exclude(profile_photo='')
    broken_count = 0
    
    for user in users_with_photos:
        try:
            if hasattr(user.profile_photo, 'url'):
                url = str(user.profile_photo.url)
                
                # Check for broken /media/ URLs with Cloudinary pattern
                if '/media/image/upload/v' in url:
                    print(f"Broken URL found for {user.username}: {url}")
                    broken_count += 1
                    
                    # Try to extract public_id if available
                    if hasattr(user.profile_photo, 'public_id'):
                        print(f"  Public ID: {user.profile_photo.public_id}")
                        
        except Exception as e:
            print(f"Error checking {user.username}: {e}")
    
    print(f"Total broken URLs found: {broken_count}")
    return broken_count

def main():
    print("=== Cloudinary URL Fix Tool ===\n")
    
    # Check current settings
    print("Current settings:")
    print(f"CLOUDINARY_STORAGE: {getattr(settings, 'CLOUDINARY_STORAGE', None)}")
    print(f"DEFAULT_FILE_STORAGE: {getattr(settings, 'DEFAULT_FILE_STORAGE', None)}")
    
    # Try to extract cloud name from existing URLs
    cloud_name = extract_cloud_name_from_existing_urls()
    if cloud_name:
        print(f"\nDetected cloud name: {cloud_name}")
    else:
        print("\nCould not detect cloud name from existing URLs")
    
    # Check for broken URLs
    print()
    broken_count = check_broken_urls()
    
    if broken_count > 0:
        print(f"\nFound {broken_count} users with broken image URLs.")
        print("The middleware has been updated to redirect these URLs to Cloudinary.")
        
        if cloud_name:
            print(f"URLs will be redirected to: https://res.cloudinary.com/{cloud_name}/image/upload/...")
        else:
            print("WARNING: Could not determine cloud name. Manual configuration may be needed.")
    else:
        print("\nNo broken URLs found.")

if __name__ == "__main__":
    main()
