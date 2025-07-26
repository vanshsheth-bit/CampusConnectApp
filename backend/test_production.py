#!/usr/bin/env python
import os
import django
import requests
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Set up Django with production settings
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from django.conf import settings

def test_production_settings():
    try:
        print("🔍 Testing Production Settings...")
        print(f"DEBUG: {settings.DEBUG}")
        print(f"ALLOWED_HOSTS: {settings.ALLOWED_HOSTS}")
        print(f"MEDIA_ROOT: {settings.MEDIA_ROOT}")
        print(f"MEDIA_URL: {settings.MEDIA_URL}")
        print(f"EMAIL_BACKEND: {settings.EMAIL_BACKEND}")
        print(f"EMAIL_HOST: {settings.EMAIL_HOST}")
        
        # Test media file access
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
            
        # Test API endpoints
        print("\n🌐 Testing API endpoints...")
        api_urls = [
            "http://192.168.1.16:8000/api/users/colleges/",
            "http://192.168.1.16:8000/api/matching/swipe/profile/?gender=F&intent=DATING",
        ]
        
        for url in api_urls:
            try:
                response = requests.get(url)
                print(f"✅ {url}: {response.status_code}")
            except Exception as e:
                print(f"❌ {url}: {e}")
            
    except Exception as e:
        print(f"❌ Production settings test failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_production_settings() 