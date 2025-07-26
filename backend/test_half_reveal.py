#!/usr/bin/env python
"""
Test script to test half reveal API
"""
import os
import django
import requests
import json

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser
from rest_framework.authtoken.models import Token

def test_half_reveal():
    """Test the half reveal API"""
    
    # Get a test user and token
    user = CustomUser.objects.first()
    if not user:
        print("❌ No users found")
        return
    
    token, created = Token.objects.get_or_create(user=user)
    print(f"👤 Using user: {user.username} (ID: {user.id})")
    print(f"🔑 Token: {token.key[:10]}...")
    
    # Get another user to test with
    target_user = CustomUser.objects.exclude(id=user.id).first()
    if not target_user:
        print("❌ No other users found")
        return
    
    print(f"🎯 Target user: {target_user.username} (ID: {target_user.id})")
    print(f"📸 Target user profile photo: {target_user.profile_photo}")
    print(f"🖼️ Target user blurred photo: {target_user.blurred_profile_photo}")
    
    # Test the API
    url = "http://localhost:8000/api/matching/half-reveal-hint/"
    headers = {
        'Authorization': f'Token {token.key}',
        'Content-Type': 'application/json'
    }
    data = {
        'target_user_id': target_user.id
    }
    
    try:
        response = requests.post(url, headers=headers, json=data)
        print(f"\n📡 API Response Status: {response.status_code}")
        print(f"📄 API Response: {response.text}")
        
        if response.status_code == 200:
            data = response.json()
            print(f"\n✅ Success!")
            print(f"  Initial: {data.get('initial')}")
            print(f"  Blurred photo URL: {data.get('blurred_profile_photo')}")
            
            # Test if the URL is accessible
            if data.get('blurred_profile_photo'):
                photo_url = f"http://localhost:8000{data.get('blurred_profile_photo')}"
                print(f"  Full photo URL: {photo_url}")
                
                photo_response = requests.head(photo_url)
                print(f"  Photo accessible: {photo_response.status_code == 200}")
        else:
            print(f"❌ API Error: {response.status_code}")
            
    except Exception as e:
        print(f"❌ Error testing API: {e}")

if __name__ == "__main__":
    print("🔍 Testing Half Reveal API...")
    test_half_reveal()
    print("\n🎉 Test completed!") 