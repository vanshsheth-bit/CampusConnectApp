#!/usr/bin/env python3
"""
Simple blurred photo generator that works without external dependencies
This creates a fallback approach for generating blurred photos
"""
import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import CustomUser
from django.core.files.base import ContentFile
import io

def create_simple_blurred_placeholder():
    """Create a simple blurred placeholder using Django's capabilities"""
    # Create a simple 1x1 pixel image as placeholder
    # This is a minimal approach that doesn't require PIL
    placeholder_data = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x00\x01\x00\x18\xdd\x8d\xb4\x1c\x00\x00\x00\x00IEND\xaeB`\x82'
    return ContentFile(placeholder_data, name='blurred_placeholder.png')

def fix_missing_blurred_photos():
    """Generate placeholder blurred photos for users who need them"""
    print('🔧 Fixing missing blurred photos...')
    
    users_with_photos = CustomUser.objects.exclude(profile_photo__isnull=True).exclude(profile_photo='')
    users_needing_blurred = users_with_photos.filter(blurred_profile_photo__isnull=True)
    
    print(f'👥 Found {users_with_photos.count()} users with profile photos')
    print(f'🌫️ {users_needing_blurred.count()} users need blurred photos')
    
    fixed_count = 0
    for user in users_needing_blurred[:10]:  # Fix first 10
        try:
            print(f'  Fixing {user.username}...')
            
            # Create a simple placeholder
            placeholder = create_simple_blurred_placeholder()
            user.blurred_profile_photo.save(
                f'blurred_{user.id}.png',
                placeholder,
                save=False
            )
            user.save(update_fields=['blurred_profile_photo'])
            
            print(f'  ✅ Fixed: {user.blurred_profile_photo.url}')
            fixed_count += 1
            
        except Exception as e:
            print(f'  ❌ Error fixing {user.username}: {e}')
    
    print(f'\n📊 Fixed {fixed_count} users')

if __name__ == '__main__':
    fix_missing_blurred_photos()