#!/usr/bin/env python
"""
Simple ASGI server runner for development
"""
import os
import sys
import django

# Add the backend directory to Python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

if __name__ == "__main__":
    print("🚀 Starting CampusConnect ASGI Server...")
    print("📡 WebSocket support enabled!")
    print("=" * 50)
    
    # Use Django's runserver with ASGI support
    from django.core.management import execute_from_command_line
    
    # Override the command to use Daphne
    if len(sys.argv) == 1:
        sys.argv = ['manage.py', 'runserver', '0.0.0.0:8000']
    
    execute_from_command_line(sys.argv) 