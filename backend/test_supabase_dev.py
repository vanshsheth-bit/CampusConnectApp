#!/usr/bin/env python
"""
Test Supabase PostgreSQL connection using development settings
"""

import os
import sys
from pathlib import Path

# Add the project directory to Python path
BASE_DIR = Path(__file__).resolve().parent
sys.path.append(str(BASE_DIR))

# Set Django settings to development
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')

import django
django.setup()

from django.conf import settings
from django.db import connection

def test_supabase_connection():
    """Test if Supabase connection works"""
    try:
        print("🔍 Testing Supabase connection...")
        
        # Override database settings for testing
        settings.DATABASES['default'] = {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': 'postgres',
            'USER': 'postgres',
            'PASSWORD': 'Vvjv@12345',
            'HOST': 'db.pmhkswefpurnnubzgglp.supabase.co',
            'PORT': '5432',
        }
        
        # Test basic connection
        with connection.cursor() as cursor:
            cursor.execute("SELECT version();")
            version = cursor.fetchone()
            print(f"✅ PostgreSQL version: {version[0]}")
        
        print("🎉 Supabase connection test successful!")
        return True
        
    except Exception as e:
        print(f"❌ Connection test failed: {e}")
        print(f"❌ Error type: {type(e)}")
        import traceback
        print(f"❌ Full traceback: {traceback.format_exc()}")
        return False

if __name__ == '__main__':
    print("🚀 Starting Supabase connection test...")
    print("=" * 50)
    
    success = test_supabase_connection()
    
    print("=" * 50)
    if success:
        print("🎉 CONNECTION SUCCESSFUL! Ready for deployment!")
    else:
        print("❌ Connection failed. Please check your Supabase settings.") 