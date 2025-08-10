#!/usr/bin/env python
"""
Script to create a superuser for production database
Run this on Render using the shell feature
"""

import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from django.contrib.auth import get_user_model
from users.models import CustomUser

User = get_user_model()

def create_superuser():
    try:
        # Check if superuser already exists
        if User.objects.filter(is_superuser=True).exists():
            print("✅ Superuser already exists!")
            return
        
        # Create superuser
        user = User.objects.create_superuser(
            username='admin',
            email='admin@campusconnect.com',
            password='admin123456',
            is_active=True,
            is_verified=True,
            college_name='Test College',
            gender='M',
            intent='DATING'
        )
        print(f"✅ Superuser created successfully!")
        print(f"   Username: {user.username}")
        print(f"   Email: {user.email}")
        print(f"   Password: [REDACTED - Check script source for credentials]")
        
    except Exception as e:
        print(f"❌ Error creating superuser: {e}")

if __name__ == '__main__':
    create_superuser() 