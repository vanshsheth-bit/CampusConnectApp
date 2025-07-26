#!/usr/bin/env python
"""
Test API connection and endpoints
"""
import requests
import json

def test_api_endpoints():
    base_url = "http://192.168.1.16:8000/api"
    
    endpoints = [
        "/users/colleges/",
        "/users/choices/",
        "/notifications/",
        "/matching/matches/",
    ]
    
    print("🔍 Testing API endpoints...")
    
    for endpoint in endpoints:
        try:
            url = f"{base_url}{endpoint}"
            response = requests.get(url)
            print(f"✅ {endpoint}: {response.status_code}")
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    print(f"   📊 Response: {len(data)} items")
                elif isinstance(data, dict):
                    print(f"   📊 Response: {list(data.keys())}")
            else:
                print(f"   ❌ Error: {response.text[:100]}")
                
        except Exception as e:
            print(f"❌ {endpoint}: {str(e)}")
    
    print("\n🎉 API test completed!")

if __name__ == "__main__":
    test_api_endpoints() 