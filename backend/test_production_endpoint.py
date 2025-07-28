import requests
import json

def test_production_endpoint():
    """Test the production endpoint directly"""
    
    # Production URL
    base_url = "https://campusconnect-backend-366k.onrender.com"
    
    # Test endpoints
    endpoints = [
        "/api/users/health/",
        "/api/matching/swipe/profile/",
        "/api/matching/",
        "/api/users/",
    ]
    
    print("🔍 Testing Production Endpoints")
    print("=" * 50)
    
    for endpoint in endpoints:
        try:
            url = base_url + endpoint
            print(f"\n📋 Testing: {url}")
            
            response = requests.get(url, timeout=10)
            
            print(f"Status: {response.status_code}")
            print(f"Headers: {dict(response.headers)}")
            
            if response.status_code == 200:
                print("✅ Endpoint working!")
                if response.headers.get('content-type', '').startswith('application/json'):
                    try:
                        data = response.json()
                        print(f"Response: {json.dumps(data, indent=2)[:200]}...")
                    except:
                        print(f"Response: {response.text[:200]}...")
                else:
                    print(f"Response: {response.text[:200]}...")
            elif response.status_code == 404:
                print("❌ Endpoint not found (404)")
            elif response.status_code == 401:
                print("⚠️ Unauthorized (401) - needs authentication")
            else:
                print(f"⚠️ Unexpected status: {response.status_code}")
                print(f"Response: {response.text[:200]}...")
                
        except requests.exceptions.RequestException as e:
            print(f"❌ Request failed: {e}")
        except Exception as e:
            print(f"❌ Error: {e}")
    
    print("\n" + "=" * 50)
    print("🔍 Summary:")
    print("If /api/matching/swipe/profile/ returns 404, the endpoint is not deployed yet")
    print("If it returns 401, the endpoint exists but needs authentication")
    print("If it returns 200, the endpoint is working correctly")

if __name__ == "__main__":
    test_production_endpoint() 