#!/usr/bin/env python
"""
Debug script to check database connection
"""

import os
import django

def debug_database():
    """Debug which database we're connecting to"""
    print("🔍 Debugging Database Connection...")
    
    # Check environment variables
    print("\n📋 Environment Variables:")
    database_url = os.environ.get('DATABASE_URL', 'NOT_SET')
    print(f"  DATABASE_URL: {database_url[:50] if database_url != 'NOT_SET' else 'NOT_SET'}...")
    
    # Check Django settings
    print("\n🎯 Django Settings:")
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
    
    try:
        django.setup()
        from django.conf import settings
        
        print(f"  SETTINGS_MODULE: {os.environ.get('DJANGO_SETTINGS_MODULE')}")
        print(f"  DATABASE ENGINE: {settings.DATABASES['default']['ENGINE']}")
        print(f"  DATABASE NAME: {settings.DATABASES['default'].get('NAME', 'N/A')}")
        print(f"  DATABASE HOST: {settings.DATABASES['default'].get('HOST', 'N/A')}")
        
        # Test database connection
        from django.db import connection
        with connection.cursor() as cursor:
            cursor.execute("SELECT version();")
            version = cursor.fetchone()
            print(f"  DATABASE VERSION: {version[0] if version else 'Unknown'}")
            
        print("✅ Database connection successful!")
        
    except Exception as e:
        print(f"❌ Database connection failed: {e}")

if __name__ == "__main__":
    debug_database() 