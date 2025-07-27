#!/usr/bin/env python
"""
Test script to debug Cloudinary environment variables
"""

import os

def test_cloudinary_env():
    """Test Cloudinary environment variables"""
    print("🔍 Testing Cloudinary Environment Variables...")
    
    # Check all possible environment variable names
    possible_names = [
        'CLOUDINARY_CLOUD_NAME',
        'CLOUDINARY_API_KEY', 
        'CLOUDINARY_API_SECRET',
        'CLOUD_NAME',
        'API_KEY',
        'API_SECRET'
    ]
    
    print("\n📋 Environment Variables Found:")
    for name in possible_names:
        value = os.environ.get(name, 'NOT_SET')
        if value != 'NOT_SET':
            # Show first few characters for security
            display_value = value[:10] + '...' if len(value) > 10 else value
            print(f"  ✅ {name}: {display_value}")
        else:
            print(f"  ❌ {name}: NOT_SET")
    
    # Check specific Cloudinary variables
    cloud_name = os.environ.get('CLOUDINARY_CLOUD_NAME', '')
    api_key = os.environ.get('CLOUDINARY_API_KEY', '')
    api_secret = os.environ.get('CLOUDINARY_API_SECRET', '')
    
    print(f"\n🎯 Cloudinary Configuration Status:")
    print(f"  CLOUDINARY_CLOUD_NAME: {'✅ Set' if cloud_name else '❌ Missing'}")
    print(f"  CLOUDINARY_API_KEY: {'✅ Set' if api_key else '❌ Missing'}")
    print(f"  CLOUDINARY_API_SECRET: {'✅ Set' if api_secret else '❌ Missing'}")
    
    if cloud_name and api_key and api_secret:
        print("\n✅ All Cloudinary variables are set!")
        print("🔍 The issue might be in the Django settings or deployment")
    else:
        print("\n❌ Some Cloudinary variables are missing!")
        print("💡 Check your Render environment variables")

if __name__ == "__main__":
    test_cloudinary_env() 