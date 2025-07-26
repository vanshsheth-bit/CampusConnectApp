#!/usr/bin/env python
"""
ASGI Development Server with WebSocket Support
"""
import os
import sys
import django
from daphne.server import Server
from daphne.endpoints import build_endpoint_description_strings
from twisted.internet import reactor

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

if __name__ == "__main__":
    print("🚀 Starting CampusConnect ASGI Server with WebSocket Support...")
    print("📡 WebSocket URLs:")
    print("   - ws://localhost:8000/ws/notifications/")
    print("   - ws://localhost:8000/ws/chat/{match_id}/")
    print("🌐 HTTP URLs:")
    print("   - http://localhost:8000/admin/")
    print("   - http://localhost:8000/api/")
    print("=" * 60)
    
    # Import the ASGI application
    from campusconnect.asgi import application
    
    # Create server
    server = Server(
        application=application,
        endpoints=build_endpoint_description_strings(host="0.0.0.0", port=8000),
        signal_handlers=True,
    )
    
    # Start the server
    server.run() 