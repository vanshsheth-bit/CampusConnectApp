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
    logger.info("Verifying WebSocket Setup...")
    print("=" * 50)
    
    # Check 1: Import notifications utils
    try:
        from notifications.utils import send_notification
        logger.info("notifications.utils imported successfully")
    except Exception as e:
        logger.warning(f"Error importing notifications.utils: {e}")
        return False
    
    # Check 2: Import consumer
    try:
        from notifications.consumers import NotificationConsumer
        logger.info("NotificationConsumer imported successfully")
    except Exception as e:
        logger.warning(f"Error importing NotificationConsumer: {e}")
        return False
    
    # Check 3: Check routing
    try:
        from notifications.routing import websocket_urlpatterns
        logger.info(f"WebSocket URL patterns: {len(websocket_urlpatterns)} patterns found")
        for pattern in websocket_urlpatterns:
            logger.debug(f"WebSocket pattern: {pattern.pattern}")
    except Exception as e:
        logger.warning(f"Error importing routing: {e}")
        return False
    
    # Check 4: Check ASGI configuration
    try:
        from campusconnect.asgi import application
        logger.info("ASGI application configured")
    except Exception as e:
        logger.warning(f"Error with ASGI configuration: {e}")
        return False
    
    # Check 5: Check channel layer
    try:
        from channels.layers import get_channel_layer
        channel_layer = get_channel_layer()
        logger.info(f"Channel layer: {type(channel_layer).__name__}")
    except Exception as e:
        logger.warning(f"Error with channel layer: {e}")
        return False
    
    # Check 6: Check if users exist
    try:
        from users.models import CustomUser
        user_count = CustomUser.objects.count()
        logger.info(f"Users in database: {user_count}")
        if user_count > 0:
            first_user = CustomUser.objects.first()
            logger.debug(f"First user: ID={first_user.id}")
    except Exception as e:
        logger.warning(f"Error checking users: {e}")
        return False
    
    logger.info("Setup Verification Complete!")
    print("=" * 50)
    return True

if __name__ == "__main__":
    verify_setup() 