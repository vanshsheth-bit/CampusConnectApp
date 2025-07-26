#!/usr/bin/env python
"""
Development server script with WebSocket support
"""
import os
import sys
import django
from django.core.management import execute_from_command_line

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

if __name__ == "__main__":
    print("🚀 Starting CampusConnect Development Server with WebSocket Support...")
    print("📡 WebSocket URLs:")
    print("   - ws://localhost:8000/ws/notifications/")
    print("   - ws://localhost:8000/ws/chat/{match_id}/")
    print("🌐 HTTP URLs:")
    print("   - http://localhost:8000/admin/")
    print("   - http://localhost:8000/api/")
    print("=" * 60)
    
    # Use Daphne for ASGI support
    sys.argv = ['manage.py', 'runserver', '0.0.0.0:8000']
    execute_from_command_line(sys.argv) 