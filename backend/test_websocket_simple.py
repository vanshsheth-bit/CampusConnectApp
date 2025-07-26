#!/usr/bin/env python
"""
Simple WebSocket test script
"""
import asyncio
import websockets
import json

async def test_websocket():
    """Test WebSocket connection"""
    uri = "ws://localhost:8000/ws/chat/5/?token=test_token"
    
    try:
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
        print("💡 Make sure the ASGI server is running with: daphne -b 0.0.0.0 -p 8000 campusconnect.asgi:application")

if __name__ == "__main__":
    print("🚀 Starting WebSocket Test...")
    asyncio.run(test_websocket())
    print("🎉 Test completed!") 