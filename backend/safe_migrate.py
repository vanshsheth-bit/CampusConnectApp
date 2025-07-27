#!/usr/bin/env python
"""
Safe migration script for CampusConnect
Handles both SQLite and PostgreSQL migrations safely
"""

import os
import sys
from pathlib import Path

# Add the project directory to Python path
BASE_DIR = Path(__file__).resolve().parent
sys.path.append(str(BASE_DIR))

# Set Django settings
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')

import django
django.setup()

from django.conf import settings
from django.core.management import execute_from_command_line
from django.db import connection

def safe_migrate():
    """Run migrations safely"""
    try:
        print("🚀 Starting safe migration process...")
        
        # Check database type
        db_engine = settings.DATABASES['default']['ENGINE']
        if 'postgresql' in db_engine:
            print("✅ Using PostgreSQL database")
        else:
            print("✅ Using SQLite database")
        
        # Test connection
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1;")
        print("✅ Database connection successful")
        
        # Run migrations
        print("🔄 Running migrations...")
        execute_from_command_line(['manage.py', 'migrate', '--verbosity=2'])
        print("✅ Migrations completed successfully")
        
        # Populate colleges if needed
        print("🏫 Checking colleges...")
        from users.models import College
        college_count = College.objects.count()
        print(f"📊 Found {college_count} colleges in database")
        
        if college_count == 0:
            print("🏫 Populating colleges...")
            colleges = [
                "VJTI Mumbai", "Somaiya Vidyavihar", "SAKEC Mumbai", "DTU Delhi", "IIIT Delhi",
                "MIT Pune", "BITS Pilani", "IIT Bombay", "IIT Delhi", "IIT Madras",
                "NIT Trichy", "Delhi University", "Mumbai University", "Pune University",
                "Anna University", "JNU Delhi", "Jamia Millia Islamia", "Amity University",
                "Manipal University", "VIT Vellore", "SRM University", "Thapar University",
                "BITS Goa", "BITS Hyderabad", "IIT Kanpur", "IIT Kharagpur", "IIT Roorkee",
                "NIT Warangal", "NIT Surathkal", "NIT Calicut", "NIT Rourkela"
            ]
            
            created = 0
            for college_name in colleges:
                college, was_created = College.objects.get_or_create(
                    name=college_name,
                    defaults={'city': 'Mumbai'}
                )
                if was_created:
                    created += 1
            
            print(f"✅ Populated {created} colleges")
        else:
            print("✅ Colleges already exist")
        
        # Create superuser if needed
        print("👤 Checking superuser...")
        from django.contrib.auth import get_user_model
        User = get_user_model()
        
        if not User.objects.filter(is_superuser=True).exists():
            print("👤 Creating superuser...")
            try:
                User.objects.create_superuser(
                    username='admin',
                    email='admin@campusconnect.com',
                    password='admin123456'
                )
                print("✅ Superuser created: admin/admin123456")
            except Exception as e:
                print(f"⚠️ Could not create superuser: {e}")
        else:
            print("✅ Superuser already exists")
        
        print("🎉 All setup completed successfully!")
        return True
        
    except Exception as e:
        print(f"❌ Migration failed: {e}")
        import traceback
        print(f"❌ Full traceback: {traceback.format_exc()}")
        return False

if __name__ == '__main__':
    success = safe_migrate()
    if not success:
        sys.exit(1) 