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

from users.models import College

def test_college_api():
    try:
        print("🔍 Testing College API...")
        
        # Check if colleges exist in database
        colleges = College.objects.all()
        print(f"✅ Found {colleges.count()} colleges in database")
        
        if colleges.count() > 0:
            print("📋 First 5 colleges:")
            for college in colleges[:5]:
                print(f"  - {college.name} (ID: {college.id})")
        else:
            print("❌ No colleges found in database")
            
        # Test the actual API endpoint
        print("\n🌐 Testing API endpoint...")
        response = requests.get('http://192.168.1.16:8000/api/users/colleges/')
        print(f"✅ API Response Status: {response.status_code}")
        
        if response.status_code == 200:
            data = response.json()
            print(f"📄 API returned {len(data)} colleges")
            if data:
                print(f"📄 First 3 colleges from API: {data[:3]}")
        else:
            print(f"❌ API Error: {response.text}")
        
    except Exception as e:
        print(f"❌ College API test failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_college_api() 