import os
import django
from django.conf import settings

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from django.urls import reverse, resolve
from django.test import RequestFactory
from matching.views import SwipeProfileView

def test_endpoint():
    """Test if the swipe profile endpoint is accessible"""
    print("🔍 Testing SwipeProfileView endpoint...")
    
    try:
        # Test URL resolution
        url = '/api/matching/swipe/profile/'
        print(f"📋 Testing URL: {url}")
        
        # Create a request factory
        factory = RequestFactory()
        request = factory.get(url)
        
        # Test if the view can be instantiated
        view = SwipeProfileView()
        print("✅ SwipeProfileView can be instantiated")
        
        # Test URL patterns
        from matching.urls import urlpatterns
        print(f"📋 Matching URL patterns: {len(urlpatterns)}")
        for pattern in urlpatterns:
            print(f"  - {pattern.pattern}")
        
        # Test if the specific pattern exists
        swipe_pattern = None
        for pattern in urlpatterns:
            if 'swipe/profile/' in str(pattern.pattern):
                swipe_pattern = pattern
                break
        
        if swipe_pattern:
            print(f"✅ Found swipe/profile/ pattern: {swipe_pattern}")
        else:
            print("❌ swipe/profile/ pattern not found!")
        
        # Test the view class
        print(f"✅ SwipeProfileView class: {SwipeProfileView}")
        print(f"✅ SwipeProfileView methods: {[method for method in dir(SwipeProfileView) if not method.startswith('_')]}")
        
        return True
        
    except Exception as e:
        print(f"❌ Error testing endpoint: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    test_endpoint() 