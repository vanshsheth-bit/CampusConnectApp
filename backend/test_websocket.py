#!/usr/bin/env python
"""
Test script to verify WebSocket setup and routing
"""
import os
import django
import asyncio
from channels.testing import WebsocketCommunicator
from campusconnect.asgi import application

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

async def test_websocket_connection():
    """Test WebSocket connection"""
    print("🔍 Testing WebSocket Connection...")
    print("=" * 50)
    
    # Test chat WebSocket
    communicator = WebsocketCommunicator(
        application,
        "/ws/chat/5/?token=test_token"
    )
    
    try:
        connected, _ = await communicator.connect()
        print(f"✅ WebSocket connection result: {connected}")
        
        if connected:
            # Send a test message
            await communicator.send_json_to({
                "type": "typing",
                "is_typing": True
            })
            
            # Wait for response
            response = await communicator.receive_json_from()
            print(f"✅ Received response: {response}")
            
            await communicator.disconnect()
        else:
            print("❌ Failed to connect to WebSocket")
            
    except Exception as e:
        print(f"❌ Error testing WebSocket: {e}")
    
    print("=" * 50)

def test_url_patterns():
    """Test URL patterns"""
    print("🔍 Testing URL Patterns...")
    print("=" * 50)
    
    try:
        from notifications.routing import websocket_urlpatterns
        print(f"✅ Found {len(websocket_urlpatterns)} WebSocket URL patterns:")
        
        for pattern in websocket_urlpatterns:
            print(f"   - {pattern.pattern}")
            
    except Exception as e:
        print(f"❌ Error testing URL patterns: {e}")
    
    print("=" * 50)

def test_consumer_import():
    """Test consumer imports"""
    print("🔍 Testing Consumer Imports...")
    print("=" * 50)
    
    try:
        from notifications.consumers import ChatConsumer, NotificationConsumer
        print("✅ ChatConsumer imported successfully")
        print("✅ NotificationConsumer imported successfully")
        
        # Test consumer instantiation
        chat_consumer = ChatConsumer()
        print("✅ ChatConsumer instantiated successfully")
        
    except Exception as e:
        print(f"❌ Error testing consumer imports: {e}")
    
    print("=" * 50)

def test_middleware():
    """Test middleware"""
    print("🔍 Testing Middleware...")
    print("=" * 50)
    
    try:
        from users.middleware.token_auth_middleware import TokenAuthMiddleware
        print("✅ TokenAuthMiddleware imported successfully")
        
    except Exception as e:
        print(f"❌ Error testing middleware: {e}")
    
    print("=" * 50)

if __name__ == "__main__":
    print("🚀 Starting WebSocket Tests...")
    print()
    
    test_url_patterns()
    test_consumer_import()
    test_middleware()
    
    # Run async test
    asyncio.run(test_websocket_connection())
    
    print("🎉 WebSocket tests completed!") 