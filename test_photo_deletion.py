#!/usr/bin/env python
"""
Test script to verify photo deletion functionality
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

def test_photo_deletion():
    """Test the photo deletion functionality"""
    print("🧪 Testing photo deletion functionality...")
    
    # Create a test user
    user = CustomUser.objects.create_user(
        username='photodeletiontest',
        email='photodeletion@example.com',
        password='testpass123',
        gender='M',
        intent='DATING',
        bio='Test bio for photo deletion',
        hobbies='testing, coding'
    )
    
    # Create some test photos
    photo1 = Photo.objects.create(user=user, order=1)
    photo2 = Photo.objects.create(user=user, order=2)
    photo3 = Photo.objects.create(user=user, order=3)
    
    print(f"✅ Created test user: {user.username}")
    print(f"📸 Created {Photo.objects.filter(user=user).count()} photos")
    
    # Test serializer before deletion
    serializer = UserProfileSerializer(user)
    data = serializer.data
    print(f"📸 Photos before deletion: {len(data['extra_photos'])}")
    
    # Simulate photo deletion (what the backend does)
    Photo.objects.filter(user=user, id=photo2.id).delete()
    print(f"🗑️ Deleted photo with ID: {photo2.id}")
    
    # Test serializer after deletion
    serializer = UserProfileSerializer(user)
    data = serializer.data
    print(f"📸 Photos after deletion: {len(data['extra_photos'])}")
    
    # Verify the correct photo was deleted
    remaining_photos = Photo.objects.filter(user=user)
    remaining_ids = [p.id for p in remaining_photos]
    print(f"📸 Remaining photo IDs: {remaining_ids}")
    
    if photo2.id not in remaining_ids and photo1.id in remaining_ids and photo3.id in remaining_ids:
        print("✅ Photo deletion test PASSED!")
    else:
        print("❌ Photo deletion test FAILED!")
    
    # Cleanup
    user.delete()
    print("🧹 Test user and photos cleaned up")

if __name__ == "__main__":
    test_photo_deletion() 