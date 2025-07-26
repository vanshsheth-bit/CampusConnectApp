#!/usr/bin/env python
"""
Test Chat API to debug message sending issues
"""
import os
import django
import requests
import json

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser
from matching.models import Match
from rest_framework.authtoken.models import Token

def test_chat_api():
    """Test the chat API endpoints"""
    
    print("🔍 Testing Chat API...")
    print("=" * 50)
    
    # Get test users
    users = CustomUser.objects.all()[:2]
    if len(users) < 2:
        print("❌ Need at least 2 users in database")
        return
    
    user1, user2 = users[0], users[1]
    print(f"👤 User 1: {user1.username} (ID: {user1.id})")
    print(f"👤 User 2: {user2.username} (ID: {user2.id})")
    
    # Get or create tokens
    token1, _ = Token.objects.get_or_create(user=user1)
    token2, _ = Token.objects.get_or_create(user=user2)
    
    print(f"🔑 Token 1: {token1.key[:10]}...")
    print(f"🔑 Token 2: {token2.key[:10]}...")
    
    # Check if match exists
    user_ids = sorted([user1.id, user2.id])
    try:
        match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
        print(f"✅ Match found: ID {match.id}, Unlocked: {match.is_unlocked}")
    except Match.DoesNotExist:
        print("❌ No match found between users")
        return
    
    # Test API base URL
    base_url = "http://localhost:8000/api"
    headers = {
        'Authorization': f'Token {token1.key}',
        'Content-Type': 'application/json'
    }
    
    # Test 1: Check if users can access chat history
    print("\n📋 Test 1: Chat History")
    try:
        response = requests.get(
            f"{base_url}/chat/history/{user2.id}/",
            headers=headers
        )
        print(f"Status: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"Messages found: {len(data)}")
        else:
            print(f"Error: {response.text}")
    except Exception as e:
        print(f"❌ Error: {e}")
    
    # Test 2: Try to send a message
    print("\n📤 Test 2: Send Message")
    try:
        message_data = {
            'receiver_id': user2.id,
            'message': 'Test message from API'
        }
        
        response = requests.post(
            f"{base_url}/chat/send/",
            headers=headers,
            json=message_data
        )
        
        print(f"Status: {response.status_code}")
        print(f"Response: {response.text}")
        
        if response.status_code == 201:
            print("✅ Message sent successfully!")
            data = response.json()
            print(f"Message ID: {data.get('id')}")
        else:
            print("❌ Failed to send message")
            
    except Exception as e:
        print(f"❌ Error: {e}")
    
    # Test 3: Check match status
    print("\n🔍 Test 3: Match Status")
    try:
        match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
        print(f"Match ID: {match.id}")
        print(f"Is Unlocked: {match.is_unlocked}")
        print(f"User 1: {match.user1.username}")
        print(f"User 2: {match.user2.username}")
        
        # Check if there are any payment unlocks
        from payments.models import PaymentUnlock
        payment_unlocks = PaymentUnlock.objects.filter(match=match)
        print(f"Payment Unlocks: {payment_unlocks.count()}")
        
        # Check if there are any XP unlocks
        from xp.models import XPUnlock
        xp_unlocks = XPUnlock.objects.filter(match=match)
        print(f"XP Unlocks: {xp_unlocks.count()}")
        
    except Exception as e:
        print(f"❌ Error checking match: {e}")

if __name__ == "__main__":
    print("🚀 Starting Chat API Test...")
    test_chat_api()
    print("\n🎉 Test completed!") 