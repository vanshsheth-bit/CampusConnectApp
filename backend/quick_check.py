#!/usr/bin/env python3
import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import CustomUser
from matching.models import WhoLikedYou

print('📊 Quick Status Check:')
print('=' * 40)

# Check users
users = CustomUser.objects.all()[:5]
print(f'Total users: {CustomUser.objects.count()}')

for user in users:
    print(f'\n👤 {user.username}:')
    print(f'  Has profile photo: {bool(user.profile_photo)}')
    print(f'  Has blurred photo: {bool(user.blurred_profile_photo)}')
    
    if user.profile_photo:
        try:
            print(f'  Profile URL: {user.profile_photo.url}')
        except:
            print(f'  Profile URL: ERROR')
    
    if user.blurred_profile_photo:
        try:
            print(f'  Blurred URL: {user.blurred_profile_photo.url}')
        except:
            print(f'  Blurred URL: ERROR')

# Check WhoLikedYou entries
print(f'\n💕 Who Liked You entries: {WhoLikedYou.objects.count()}')

likes = WhoLikedYou.objects.all()[:3]
for like in likes:
    print(f'\n💕 {like.liker.username} → {like.liked_user.username}')
    print(f'  Liker has profile: {bool(like.liker.profile_photo)}')
    print(f'  Liker has blurred: {bool(like.liker.blurred_profile_photo)}')
    print(f'  Is revealed: {like.is_revealed}')