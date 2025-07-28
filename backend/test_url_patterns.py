import os
import django
from django.conf import settings

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from django.urls import get_resolver
from django.test import RequestFactory
from django.http import Http404

def test_url_patterns():
    """Test URL patterns to see what's happening"""
    print("🔍 Testing URL Patterns")
    print("=" * 50)
    
    # Get the URL resolver
    resolver = get_resolver()
    
    # Test URLs
    test_urls = [
        '/api/matching/swipe/profile/',
        '/api/matching/swipe/profile',  # without trailing slash
        '/api/matching/',
        '/api/matching',  # without trailing slash
        '/api/users/',
        '/api/users',  # without trailing slash
        '/api/users/health/',
        '/api/users/health',  # without trailing slash
    ]
    
    for url in test_urls:
        try:
            print(f"\n📋 Testing URL: {url}")
            
            # Try to resolve the URL
            match = resolver.resolve(url)
            print(f"✅ Resolved to: {match}")
            print(f"   View: {match.func}")
            print(f"   Args: {match.args}")
            print(f"   Kwargs: {match.kwargs}")
            
        except Http404:
            print(f"❌ 404 - URL not found")
        except Exception as e:
            print(f"❌ Error: {e}")
    
    # Test the matching URLs specifically
    print(f"\n🔍 Testing Matching URLs specifically:")
    try:
        from matching.urls import urlpatterns as matching_urls
        print(f"📋 Matching URL patterns ({len(matching_urls)}):")
        for i, pattern in enumerate(matching_urls):
            print(f"  {i+1}. {pattern.pattern} -> {pattern.callback}")
    except Exception as e:
        print(f"❌ Error loading matching URLs: {e}")
    
    # Test the main URLs
    print(f"\n🔍 Testing Main URLs:")
    try:
        from campusconnect.urls import urlpatterns as main_urls
        print(f"📋 Main URL patterns ({len(main_urls)}):")
        for i, pattern in enumerate(main_urls):
            print(f"  {i+1}. {pattern.pattern} -> {pattern.callback}")
    except Exception as e:
        print(f"❌ Error loading main URLs: {e}")

if __name__ == "__main__":
    test_url_patterns() 