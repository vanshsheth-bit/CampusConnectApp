#!/usr/bin/env python
"""
Give initial XP to users who don't have any
"""
import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser

def give_initial_xp():
    """Give initial XP to users who don't have any"""
    users_with_zero_xp = CustomUser.objects.filter(xp=0)
    print(f"Found {users_with_zero_xp.count()} users with 0 XP")
    
    for user in users_with_zero_xp:
        print(f"Giving 10 XP to {user.username} (ID: {user.id})")
        user.xp = 10
        user.save()
    
    print(f"✅ Gave initial XP to {users_with_zero_xp.count()} users")

if __name__ == "__main__":
    print("🚀 Giving initial XP to users...")
    give_initial_xp()
    print("🎉 Done!") 