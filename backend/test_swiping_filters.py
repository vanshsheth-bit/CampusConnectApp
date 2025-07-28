import requests
import json

# Test the swiping endpoint with different filter combinations
BASE_URL = "http://127.0.0.1:8000"

def test_swiping_filters():
    """Test different swiping filter scenarios"""
    
    # You'll need to get a valid token first
    print("🔍 Testing Swiping Filters")
    print("=" * 50)
    
    # Test scenarios
    scenarios = [
        {
            "name": "Default (same intent, same college)",
            "params": {},
            "description": "Should show users with same intent and same college"
        },
        {
            "name": "Different intent (FRIEND)",
            "params": {"intent": "FRIEND"},
            "description": "Should show users with FRIEND intent"
        },
        {
            "name": "Different intent (DATING)",
            "params": {"intent": "DATING"},
            "description": "Should show users with DATING intent"
        },
        {
            "name": "All colleges (same_college=false)",
            "params": {"same_college": "false"},
            "description": "Should show users from all colleges"
        },
        {
            "name": "Same college only (same_college=true)",
            "params": {"same_college": "true"},
            "description": "Should show only users from same college"
        },
        {
            "name": "FRIEND intent + all colleges",
            "params": {"intent": "FRIEND", "same_college": "false"},
            "description": "Should show FRIEND users from all colleges"
        },
        {
            "name": "DATING intent + all colleges",
            "params": {"intent": "DATING", "same_college": "false"},
            "description": "Should show DATING users from all colleges"
        }
    ]
    
    print("📋 Test Scenarios:")
    for i, scenario in enumerate(scenarios, 1):
        print(f"{i}. {scenario['name']}")
        print(f"   {scenario['description']}")
        print()
    
    print("⚠️  To test these scenarios:")
    print("1. Get a valid authentication token")
    print("2. Use the token in the Authorization header")
    print("3. Make GET requests to /api/matching/swipe/profile/ with different params")
    print()
    print("Example curl command:")
    print("curl -H 'Authorization: Token YOUR_TOKEN' 'http://127.0.0.1:8000/api/matching/swipe/profile/?intent=DATING&same_college=false'")
    print()
    print("The debug logs will show exactly what's happening with the filters!")

if __name__ == "__main__":
    test_swiping_filters() 