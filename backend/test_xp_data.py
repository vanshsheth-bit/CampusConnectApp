#!/usr/bin/env python
"""
Test script to check XP data
"""
import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser
from rest_framework.authtoken.models import Token
import requests

def test_xp_data():
    """Test XP data and API endpoints"""
    
    print("🔍 Testing XP Data...")
    print("=" * 50)
    
    # Get a test user
    user = CustomUser.objects.first()
    if not user:
        print("❌ No users found")
        return
    
    token, created = Token.objects.get_or_create(user=user)
    print(f"👤 Using user: {user.username} (ID: {user.id})")
    print(f"🔑 Token: {token.key[:10]}...")
    
    # Check user's XP data
    print(f"\n📊 User XP Data:")
    print(f"  Current XP: {user.xp}")
    print(f"  XP Data: {user.get_xp_data() if hasattr(user, 'get_xp_data') else 'No XP data method'}")
    
    # Test XP Status API
    print(f"\n📡 Testing XP Status API...")
    try:
        url = "http://localhost:8000/api/users/xp/status/"
        headers = {
            'Authorization': f'Token {token.key}',
            'Content-Type': 'application/json'
        }
        
        response = requests.get(url, headers=headers)
        print(f"Status: {response.status_code}")
        print(f"Response: {response.text}")
        
        if response.status_code == 200:
            data = response.json()
            print(f"✅ XP Status API working!")
            print(f"  XP: {data.get('xp')}")
            print(f"  Referral Earn XP: {data.get('referral_earn_xp')}")
            print(f"  Referral Friend XP: {data.get('referral_friend_xp')}")
        else:
            print(f"❌ XP Status API failed")
            
    except Exception as e:
        print(f"❌ Error testing XP Status API: {e}")
    
    # Test XP History API
    print(f"\n📡 Testing XP History API...")
    try:
        url = "http://localhost:8000/api/users/xp/history/"
        headers = {
            'Authorization': f'Token {token.key}',
            'Content-Type': 'application/json'
        }
        
        response = requests.get(url, headers=headers)
        print(f"Status: {response.status_code}")
        print(f"Response: {response.text}")
        
        if response.status_code == 200:
            data = response.json()
            print(f"✅ XP History API working!")
            print(f"  History entries: {len(data.get('history', []))}")
        else:
            print(f"❌ XP History API failed")
            
    except Exception as e:
        print(f"❌ Error testing XP History API: {e}")
    
    # Check if user needs initial XP
    if user.xp == 0:
        print(f"\n⚠️ User has 0 XP. Setting initial XP...")
        user.xp = 10  # Give some initial XP
        user.save()
        print(f"✅ Set initial XP to 10")

if __name__ == "__main__":
    print("🚀 Starting XP Data Test...")
    test_xp_data()
    print("\n🎉 Test completed!") 