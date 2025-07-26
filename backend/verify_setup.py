#!/usr/bin/env python
"""
Verification script to check WebSocket setup
"""
import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

def verify_setup():
    print("🔍 Verifying WebSocket Setup...")
    print("=" * 50)
    
    # Check 1: Import notifications utils
    try:
        from notifications.utils import send_notification
        print("✅ notifications.utils imported successfully")
    except Exception as e:
        print(f"❌ Error importing notifications.utils: {e}")
        return False
    
    # Check 2: Import consumer
    try:
        from notifications.consumers import NotificationConsumer
        print("✅ NotificationConsumer imported successfully")
    except Exception as e:
        print(f"❌ Error importing NotificationConsumer: {e}")
        return False
    
    # Check 3: Check routing
    try:
        from notifications.routing import websocket_urlpatterns
        print(f"✅ WebSocket URL patterns: {len(websocket_urlpatterns)} patterns found")
        for pattern in websocket_urlpatterns:
            print(f"   - {pattern.pattern}")
    except Exception as e:
        print(f"❌ Error importing routing: {e}")
        return False
    
    # Check 4: Check ASGI configuration
    try:
        from campusconnect.asgi import application
        print("✅ ASGI application configured")
    except Exception as e:
        print(f"❌ Error with ASGI configuration: {e}")
        return False
    
    # Check 5: Check channel layer
    try:
        from channels.layers import get_channel_layer
        channel_layer = get_channel_layer()
        print(f"✅ Channel layer: {type(channel_layer).__name__}")
    except Exception as e:
        print(f"❌ Error with channel layer: {e}")
        return False
    
    # Check 6: Check if users exist
    try:
        from users.models import CustomUser
        user_count = CustomUser.objects.count()
        print(f"✅ Users in database: {user_count}")
        if user_count > 0:
            first_user = CustomUser.objects.first()
            print(f"   - First user: {first_user.username} (ID: {first_user.id})")
    except Exception as e:
        print(f"❌ Error checking users: {e}")
        return False
    
    print("\n🎯 Setup Verification Complete!")
    print("=" * 50)
    return True

if __name__ == "__main__":
    verify_setup() 