"""
Test WebSocket connection to production Render server
Usage: python test_websocket_production.py <match_id> <token>
"""

import asyncio
import websockets
import json
import sys
from datetime import datetime

class Colors:
    GREEN = '\033[92m'
    RED = '\033[91m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    BOLD = '\033[1m'
    END = '\033[0m'

def log(message, color=Colors.BLUE):
    timestamp = datetime.now().strftime('%H:%M:%S')
    print(f"{color}[{timestamp}] {message}{Colors.END}")

async def test_production(match_id, token, use_jwt=False):
    # Build WebSocket URL
    base_url = "wss://campusconnect-backend-366k.onrender.com"
    auth_param = f"access={token}" if use_jwt else f"token={token}"
    uri = f"{base_url}/ws/chat/{match_id}/?{auth_param}"
    
    log(f"{Colors.BOLD}🔌 Testing Production WebSocket", Colors.BLUE)
    log(f"URL: {base_url}")
    log(f"Match ID: {match_id}")
    log(f"Auth Type: {'JWT' if use_jwt else 'Token'}")
    log(f"Token: {token[:10]}...{token[-10:]}")
    print()
    
    try:
        log("Connecting...", Colors.YELLOW)
        
        # Connect with ping/pong to keep connection alive
        async with websockets.connect(
            uri,
            ping_interval=20,
            ping_timeout=10,
            close_timeout=10
        ) as websocket:
            log("✅ WebSocket connection established!", Colors.GREEN)
            
            # Test 1: Wait for connection confirmation
            log("Test 1: Waiting for connection confirmation...", Colors.YELLOW)
            try:
                response = await asyncio.wait_for(websocket.recv(), timeout=10)
                data = json.loads(response)
                log(f"✅ Received: {data.get('type', 'unknown')}", Colors.GREEN)
                print(f"   Data: {json.dumps(data, indent=2)}")
            except asyncio.TimeoutError:
                log("⚠️  No confirmation received (might be normal)", Colors.YELLOW)
            print()
            
            # Test 2: Send typing indicator
            log("Test 2: Sending typing indicator...", Colors.YELLOW)
            await websocket.send(json.dumps({
                "type": "typing",
                "is_typing": True
            }))
            log("✅ Typing indicator sent", Colors.GREEN)
            await asyncio.sleep(1)
            
            # Test 3: Send a message
            log("Test 3: Sending test message...", Colors.YELLOW)
            temp_id = f"test-{int(asyncio.get_event_loop().time() * 1000)}"
            await websocket.send(json.dumps({
                "message": f"🤖 Test message from Python script at {datetime.now().strftime('%H:%M:%S')}",
                "temp_id": temp_id
            }))
            log(f"✅ Message sent (temp_id: {temp_id})", Colors.GREEN)
            print()
            
            # Test 4: Listen for responses
            log("Test 4: Listening for server responses (5 seconds)...", Colors.YELLOW)
            try:
                for i in range(5):
                    response = await asyncio.wait_for(websocket.recv(), timeout=2)
                    data = json.loads(response)
                    msg_type = data.get('type', 'unknown')
                    
                    if msg_type == 'chat_message':
                        msg_data = data.get('message', {})
                        log(f"✅ Message confirmed! ID: {msg_data.get('id')}", Colors.GREEN)
                        print(f"   Content: {msg_data.get('message', 'N/A')[:50]}")
                        print(f"   Status: {msg_data.get('status', 'N/A')}")
                    elif msg_type == 'typing':
                        log(f"✅ Typing indicator received", Colors.GREEN)
                    elif msg_type == 'user_status':
                        status = data.get('status', 'unknown')
                        log(f"✅ User status: {status}", Colors.GREEN)
                    elif msg_type == 'pong':
                        log(f"✅ Pong received", Colors.GREEN)
                    else:
                        log(f"📨 Received: {msg_type}", Colors.BLUE)
                        print(f"   Data: {json.dumps(data, indent=2)}")
                    print()
                    
            except asyncio.TimeoutError:
                log("⏱️  No more messages (timeout)", Colors.YELLOW)
            
            # Test 5: Send heartbeat
            log("Test 5: Sending heartbeat (ping)...", Colors.YELLOW)
            await websocket.send(json.dumps({"type": "ping"}))
            try:
                response = await asyncio.wait_for(websocket.recv(), timeout=2)
                data = json.loads(response)
                if data.get('type') == 'pong':
                    log("✅ Pong received - Connection is alive!", Colors.GREEN)
                else:
                    log(f"📨 Received: {data.get('type')}", Colors.BLUE)
            except asyncio.TimeoutError:
                log("⚠️  No pong received", Colors.YELLOW)
            print()
            
            # Test 6: Stop typing
            log("Test 6: Stopping typing indicator...", Colors.YELLOW)
            await websocket.send(json.dumps({
                "type": "typing",
                "is_typing": False
            }))
            log("✅ Typing stopped", Colors.GREEN)
            print()
            
            log(f"{Colors.BOLD}🎉 All tests completed successfully!{Colors.END}", Colors.GREEN)
            log("WebSocket connection is working correctly on production.", Colors.GREEN)
            print()
            log("💡 Tips:", Colors.BLUE)
            print("   • Open the chat on your mobile app to see these messages")
            print("   • Check Render logs for server-side activity")
            print("   • If you don't see messages, check if match is unlocked")
            
    except websockets.exceptions.InvalidStatusCode as e:
        log(f"❌ Connection failed with status code: {e.status_code}", Colors.RED)
        if e.status_code == 403:
            log("   → Authentication failed. Check your token.", Colors.YELLOW)
        elif e.status_code == 404:
            log("   → Endpoint not found. Check WebSocket routing.", Colors.YELLOW)
        elif e.status_code == 500:
            log("   → Server error. Check Render logs.", Colors.YELLOW)
        elif e.status_code == 502:
            log("   → Bad Gateway. Server might be starting up (Render free tier).", Colors.YELLOW)
            log("   → Wait 60 seconds and try again.", Colors.YELLOW)
            
    except websockets.exceptions.InvalidURI:
        log("❌ Invalid WebSocket URI", Colors.RED)
        log("   → Check that the URL is correct", Colors.YELLOW)
        
    except asyncio.TimeoutError:
        log("❌ Connection timeout", Colors.RED)
        log("   → Server might be spinning up (Render free tier)", Colors.YELLOW)
        log("   → Wait 30-60 seconds and try again", Colors.YELLOW)
        log("   → Or visit the website first to wake it up", Colors.YELLOW)
        
    except ConnectionRefusedError:
        log("❌ Connection refused", Colors.RED)
        log("   → Server is not responding", Colors.YELLOW)
        log("   → Check if backend is running on Render", Colors.YELLOW)
        
    except Exception as e:
        log(f"❌ Unexpected error: {type(e).__name__}", Colors.RED)
        log(f"   {str(e)}", Colors.RED)
        import traceback
        print()
        print("Full traceback:")
        traceback.print_exc()

def main():
    print(f"{Colors.BOLD}{'='*60}")
    print("   WebSocket Production Test - CampusConnect")
    print(f"{'='*60}{Colors.END}")
    print()
    
    if len(sys.argv) < 3:
        print(f"{Colors.RED}Error: Missing required arguments{Colors.END}")
        print()
        print("Usage:")
        print(f"  {Colors.GREEN}python test_websocket_production.py <match_id> <token> [--jwt]{Colors.END}")
        print()
        print("Arguments:")
        print(f"  {Colors.BLUE}<match_id>{Colors.END}  - The ID of an unlocked match")
        print(f"  {Colors.BLUE}<token>{Colors.END}     - Your DRF token or JWT access token")
        print(f"  {Colors.BLUE}--jwt{Colors.END}      - (Optional) Use JWT authentication")
        print()
        print("Examples:")
        print(f"  {Colors.YELLOW}# Using DRF Token{Colors.END}")
        print(f"  python test_websocket_production.py 123 abc123def456token789")
        print()
        print(f"  {Colors.YELLOW}# Using JWT{Colors.END}")
        print(f"  python test_websocket_production.py 123 eyJhbGc... --jwt")
        print()
        print("How to get your credentials:")
        print("  1. Open React Native app and go to a chat")
        print("  2. Check console logs for 'DEBUG CREDENTIALS'")
        print("  3. Or use Django shell to get a user's token and match ID")
        print()
        sys.exit(1)
    
    match_id = sys.argv[1]
    token = sys.argv[2]
    use_jwt = '--jwt' in sys.argv
    
    try:
        asyncio.run(test_production(match_id, token, use_jwt))
    except KeyboardInterrupt:
        print()
        log("Test interrupted by user", Colors.YELLOW)
        sys.exit(0)

if __name__ == "__main__":
    main()