#!/usr/bin/env python
"""
List all users and their profile/blurred photo status for debugging.
"""
import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser

def list_user_photos():
    users = CustomUser.objects.all()
    print(f"Total users: {users.count()}")
    for user in users:
        print(f"User: {user.username} (ID: {user.id})")
        print(f"  Profile photo: {user.profile_photo if user.profile_photo else 'None'}")
        print(f"  Blurred photo: {user.blurred_profile_photo if user.blurred_profile_photo else 'None'}")
        print()

if __name__ == "__main__":
    list_user_photos() 