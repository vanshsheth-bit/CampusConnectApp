#!/usr/bin/env python
"""
Script to create fake users in PRODUCTION database (FIXED)
This properly connects to the Render PostgreSQL database
"""

import os
import django
import subprocess
import sys

# Set the production database URL (replace with your actual URL)
PRODUCTION_DATABASE_URL = "postgresql://neondb_owner:npg_s5VnhQCZog1Y@ep-spring-sea-afog76is-pooler.c-2.us-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"

def create_fake_users_in_production():
    """Create fake users in the production database"""
    print("🎭 Creating fake users in PRODUCTION database (FIXED)...")
    
    # Set the production database URL
    os.environ['DATABASE_URL'] = PRODUCTION_DATABASE_URL
    print(f"🔗 Set DATABASE_URL: {PRODUCTION_DATABASE_URL[:50]}...")
    
    # Set Django settings for production
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
    
    try:
        # Run the Django management command
        result = subprocess.run([
            sys.executable, 'manage.py', 'populate_fake_users'
        ], capture_output=True, text=True, cwd='.')
        
        if result.returncode == 0:
            print("✅ Successfully populated production database!")
            print(result.stdout)
        else:
            print("❌ Error populating database:")
            print(result.stderr)
            
    except Exception as e:
        print(f"❌ Error running command: {e}")

if __name__ == "__main__":
    create_fake_users_in_production() 