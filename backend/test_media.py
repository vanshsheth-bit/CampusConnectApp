#!/usr/bin/env python
import os
import django
import requests
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from django.conf import settings

def test_media_files():
    try:
        print("🔍 Testing Media Files...")
        print(f"MEDIA_ROOT: {settings.MEDIA_ROOT}")
        print(f"MEDIA_URL: {settings.MEDIA_URL}")
        
        # Check if media directory exists
        if os.path.exists(settings.MEDIA_ROOT):
            print(f"✅ MEDIA_ROOT exists: {settings.MEDIA_ROOT}")
            
            # Check profile_photos directory
            profile_photos_dir = os.path.join(settings.MEDIA_ROOT, 'profile_photos')
            if os.path.exists(profile_photos_dir):
                print(f"✅ profile_photos directory exists")
                files = os.listdir(profile_photos_dir)
                print(f"📁 Found {len(files)} files in profile_photos")
                if files:
                    print(f"📄 First 3 files: {files[:3]}")
            else:
                print(f"❌ profile_photos directory does not exist")
        else:
            print(f"❌ MEDIA_ROOT does not exist: {settings.MEDIA_ROOT}")
        
        # Test media URL
        print("\n🌐 Testing media URL...")
        test_file = "profile_photos/cooperwesley8093.jpg"
        media_url = f"http://192.168.1.16:8000{settings.MEDIA_URL}{test_file}"
        print(f"Testing URL: {media_url}")
        
        response = requests.get(media_url)
        print(f"Response status: {response.status_code}")
        
        if response.status_code == 200:
            print("✅ Media file is accessible via HTTP")
        else:
            print(f"❌ Media file not accessible: {response.status_code}")
            
    except Exception as e:
        print(f"❌ Media test failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_media_files() 