#!/usr/bin/env python
"""
Script to populate production database with fake users
Run this locally to add test users to the production database
"""

import os
import django
import subprocess
import sys

def populate_production_db():
    """Populate production database with fake users"""
    print("🎭 Populating production database with fake users...")
    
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
    populate_production_db() 