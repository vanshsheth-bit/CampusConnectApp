#!/usr/bin/env python
"""
Test Supabase PostgreSQL connection
Run this to verify database connection works before deploying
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
from django.db import connection
from users.models import College, CustomUser

def test_supabase_connection():
    """Test if Supabase connection works"""
    try:
        print("🔍 Testing Supabase connection...")
        
        # Test basic connection
        with connection.cursor() as cursor:
            cursor.execute("SELECT version();")
            version = cursor.fetchone()
            print(f"✅ PostgreSQL version: {version[0]}")
        
        # Test Django models
        print("🔍 Testing Django models...")
        
        # Test College model
        college_count = College.objects.count()
        print(f"✅ College count: {college_count}")
        
        # Test CustomUser model
        user_count = CustomUser.objects.count()
        print(f"✅ User count: {user_count}")
        
        # Test creating a test college
        test_college, created = College.objects.get_or_create(
            name="Test College",
            defaults={'city': 'Test City'}
        )
        if created:
            print("✅ Successfully created test college")
            test_college.delete()
            print("✅ Successfully deleted test college")
        else:
            print("✅ Test college already exists")
        
        print("🎉 All tests passed! Supabase connection is working perfectly!")
        return True
        
    except Exception as e:
        print(f"❌ Connection test failed: {e}")
        print(f"❌ Error type: {type(e)}")
        import traceback
        print(f"❌ Full traceback: {traceback.format_exc()}")
        return False

def test_migrations():
    """Test if migrations work"""
    try:
        print("🔍 Testing migrations...")
        
        # This will show if migrations can be applied
        from django.core.management import execute_from_command_line
        execute_from_command_line(['manage.py', 'showmigrations'])
        
        print("✅ Migrations test completed")
        return True
        
    except Exception as e:
        print(f"❌ Migration test failed: {e}")
        return False

if __name__ == '__main__':
    print("🚀 Starting Supabase connection tests...")
    print("=" * 50)
    
    # Check if DATABASE_URL is set
    database_url = os.environ.get('DATABASE_URL')
    if database_url:
        print(f"✅ DATABASE_URL found: {database_url[:50]}...")
    else:
        print("❌ DATABASE_URL not found. Please set it first.")
        print("💡 Set it like: export DATABASE_URL='your-supabase-connection-string'")
        sys.exit(1)
    
    # Run tests
    connection_ok = test_supabase_connection()
    migration_ok = test_migrations()
    
    print("=" * 50)
    if connection_ok and migration_ok:
        print("🎉 ALL TESTS PASSED! Ready for deployment!")
    else:
        print("❌ Some tests failed. Please fix issues before deploying.")
        sys.exit(1) 