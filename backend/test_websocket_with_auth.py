#!/usr/bin/env python
"""
WebSocket test with proper authentication
"""
import os
import django
import asyncio
import websockets
import json

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from rest_framework.authtoken.models import Token
from users.models import CustomUser
from matching.models import Match
from channels.db import database_sync_to_async

async def get_test_data():
    """Get test data using sync_to_async"""
    
    @database_sync_to_async
    def get_user_and_token():
        user = CustomUser.objects.first()
        if not user:
            return None, None
        token, created = Token.objects.get_or_create(user=user)
        return user, token
    
    @database_sync_to_async
    def get_match():
        return Match.objects.filter(is_unlocked=True).first()
    
    user, token = await get_user_and_token()
    match = await get_match()
    
    return user, token, match

async def test_websocket_with_auth():
    """Test WebSocket connection with valid authentication"""
    
    try:
        # Get a valid user and token
        user, token, match = await get_test_data()
        
        if not user:
            print("❌ No users found in database. Please create a user first.")
            return
            
        print(f"✅ Using token for user: {user.username}")
        
        if not match:
            print("❌ No unlocked matches found. Please create a match first.")
            return
            
        print(f"✅ Using match ID: {match.id}")
        
        # Test WebSocket connection
        uri = f"ws://localhost:8000/ws/chat/{match.id}/?token={token.key}"
        print(f"🔍 Testing WebSocket connection to: {uri}")
        
        async with websockets.connect(uri) as websocket:
            print("✅ WebSocket connected successfully!")
            
            # Send a test message
            test_message = {
                "type": "typing",
                "is_typing": True
            }
            
            await websocket.send(json.dumps(test_message))
            print(f"📤 Sent message: {test_message}")
            
            # Wait for response
            response = await websocket.recv()
            print(f"📥 Received response: {response}")
            
    except Exception as e:
        print(f"❌ WebSocket test failed: {e}")
        print("💡 Make sure:")
        print("   1. ASGI server is running: daphne -b 0.0.0.0 -p 8000 campusconnect.asgi:application")
        print("   2. You have users in the database")
        print("   3. You have unlocked matches in the database")

def check_database():
    """Check database for required data"""
    print("🔍 Checking database...")
    
    user_count = CustomUser.objects.count()
    print(f"   Users: {user_count}")
    
    match_count = Match.objects.filter(is_unlocked=True).count()
    print(f"   Unlocked matches: {match_count}")
    
    token_count = Token.objects.count()
    print(f"   Tokens: {token_count}")
    
    if user_count == 0:
        print("❌ No users found. Please create a user first.")
        return False
        
    if match_count == 0:
        print("❌ No unlocked matches found. Please create a match first.")
        return False
        
    return True

if __name__ == "__main__":
    print("🚀 Starting WebSocket Test with Authentication...")
    print("=" * 60)
    
    if check_database():
        asyncio.run(test_websocket_with_auth())
    
    print("🎉 Test completed!") 