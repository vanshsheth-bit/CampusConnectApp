#!/usr/bin/env python
"""
Simple WebSocket test to isolate authentication issues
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

def get_valid_token():
    """Get a valid token from database"""
    user = CustomUser.objects.first()
    if not user:
        print("❌ No users found")
        return None
    
    token, created = Token.objects.get_or_create(user=user)
    print(f"✅ Using token: {token.key[:10]}... for user: {user.username}")
    return token.key

async def test_websocket_connection(token_key):
    """Test WebSocket connection"""
    
    # Test different WebSocket URLs
    test_urls = [
        f"ws://localhost:8000/ws/notifications/?token={token_key}",
        f"ws://localhost:8000/ws/chat/2/?token={token_key}",
        f"ws://localhost:8000/ws/chat/5/?token={token_key}",
    ]
    
    for url in test_urls:
        print(f"\n🔍 Testing: {url}")
        try:
            async with websockets.connect(url, timeout=5) as websocket:
                print("✅ Connected successfully!")
                
                # Send a simple message
                await websocket.send(json.dumps({"type": "ping"}))
                print("📤 Sent ping message")
                
                # Try to receive response
                try:
                    response = await asyncio.wait_for(websocket.recv(), timeout=3)
                    print(f"📥 Received: {response}")
                except asyncio.TimeoutError:
                    print("⏰ No response received (timeout)")
                
                await websocket.close()
                return True
                
        except Exception as e:
            print(f"❌ Failed: {e}")
    
    return False

async def test_without_auth():
    """Test WebSocket without authentication"""
    print("\n🔍 Testing WebSocket without authentication...")
    
    try:
        async with websockets.connect("ws://localhost:8000/ws/notifications/", timeout=5) as websocket:
            print("✅ Connected without auth!")
            await websocket.close()
            return True
    except Exception as e:
        print(f"❌ Failed without auth: {e}")
        return False

if __name__ == "__main__":
    print("🚀 Starting WebSocket Authentication Test...")
    print("=" * 60)
    
    # Check if server is running
    print("🔍 Checking if ASGI server is running...")
    
    # Get a valid token
    token_key = get_valid_token()
    if not token_key:
        print("❌ Cannot proceed without a valid token")
        exit(1)
    
    # Test without authentication first
    asyncio.run(test_without_auth())
    
    # Test with authentication
    success = asyncio.run(test_websocket_connection(token_key))
    
    if success:
        print("\n🎉 WebSocket is working!")
    else:
        print("\n❌ WebSocket connection failed")
        print("\n💡 Troubleshooting steps:")
        print("   1. Make sure ASGI server is running: daphne -b 0.0.0.0 -p 8000 campusconnect.asgi:application")
        print("   2. Check if port 8000 is available")
        print("   3. Try a different port if needed")
        print("   4. Check firewall settings")
    
    print("\n🎉 Test completed!") 