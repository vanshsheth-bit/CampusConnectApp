#!/usr/bin/env python
"""
Test script to debug college filter toggle issue
"""
import os
import sys
import django

# Add the backend directory to the Python path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import CustomUser
from rest_framework.test import APIClient
from rest_framework.authtoken.models import Token

def test_college_filter():
    """Test the college filter toggle functionality"""
    print("🧪 Testing college filter toggle...")
    
    # Get a test user
    try:
        user = CustomUser.objects.filter(email__endswith='@test.com').first()
        if not user:
            print("❌ No test user found")
            return
        
        print(f"👤 Testing with user: {user.username} ({user.email})")
        print(f"🔧 Current filter_same_college: {user.filter_same_college}")
        
        # Create a token for the user
        token, created = Token.objects.get_or_create(user=user)
        print(f"🔑 Token: {token.key}")
        
        # Create API client
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')
        
        # Test the toggle endpoint
        url = '/api/users/toggle-college-filter/'
        data = {'filter_same_college': False}
        
        print(f"📡 Making PATCH request to {url}")
        print(f"📦 Data: {data}")
        
        response = client.patch(url, data, format='json')
        
        print(f"📊 Response status: {response.status_code}")
        print(f"📊 Response data: {response.data}")
        
        if response.status_code == 200:
            print("✅ College filter toggle successful!")
            
            # Check if the user was updated
            user.refresh_from_db()
            print(f"🔧 Updated filter_same_college: {user.filter_same_college}")
        else:
            print("❌ College filter toggle failed!")
            
    except Exception as e:
        print(f"❌ Error during test: {e}")
        import traceback
        print(f"❌ Traceback: {traceback.format_exc()}")

if __name__ == '__main__':
    test_college_filter() 