#!/usr/bin/env python
"""
Simple test script to verify the profile API functionality
"""
import os
import sys
import django
from django.conf import settings

# Add the backend directory to the Python path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser, Photo
from users.serializers import UserProfileSerializer

def test_profile_serializer():
    """Test the UserProfileSerializer"""
    print("🧪 Testing UserProfileSerializer...")
    
    # Create a test user
    user = CustomUser.objects.create_user(
        username='testuser',
        email='test@example.com',
        password='testpass123',
        gender='M',
        intent='DATING',
        bio='Test bio',
        hobbies='reading, gaming, sports'
    )
    
    # Test serializer
    serializer = UserProfileSerializer(user)
    data = serializer.data
    
    print(f"✅ Serializer test passed!")
    print(f"   User ID: {data['id']}")
    print(f"   Username: {data['username']}")
    print(f"   Bio: {data['bio']}")
    print(f"   Hobbies: {data['hobbies']}")
    print(f"   Extra photos count: {len(data['extra_photos'])}")
    
    # Cleanup
    user.delete()
    print("🧹 Test user cleaned up")

def test_photo_model():
    """Test the Photo model"""
    print("\n🧪 Testing Photo model...")
    
    # Create a test user
    user = CustomUser.objects.create_user(
        username='photouser',
        email='photo@example.com',
        password='testpass123',
        gender='F',
        intent='FRIEND'
    )
    
    # Test photo creation (without actual file)
    photo = Photo.objects.create(
        user=user,
        order=1
    )
    
    print(f"✅ Photo model test passed!")
    print(f"   Photo ID: {photo.id}")
    print(f"   User: {photo.user.username}")
    print(f"   Order: {photo.order}")
    
    # Cleanup
    photo.delete()
    user.delete()
    print("🧹 Test photo and user cleaned up")

if __name__ == '__main__':
    print("🚀 Starting Profile API Tests...\n")
    
    try:
        test_profile_serializer()
        test_photo_model()
        print("\n✅ All tests passed!")
    except Exception as e:
        print(f"\n❌ Test failed: {e}")
        import traceback
        traceback.print_exc() 