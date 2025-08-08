import requests

API_KEY = "62ZHsmuxMatjhgBt.xq14Ft1C__tQZXjqpH6o3ZVRXXVDzFpUhrjg0nM9SepX3oKR"  # <-- Replace with your actual Dodo test API key
API_URL = "https://test.dodopayments.com/payments"  # Updated to correct test mode endpoint

payload = {
    "payment_link": True,
    "billing": {
        "city": "TestCity",
        "country": "IN",
        "state": "TestState",
        "street": "123 Test Street",
        "zipcode": "123456"
    },
    "customer": {
        "email": "testuser@example.com",
        "name": "Test User"
    },
    "product_cart": [
        {
            "product_id": "pdt_31lZsWIWZYrYaOPHI1Ub4",  # <-- Replace with your Dodo test product ID
            "quantity": 1
        }
    ],
    "upi_id": "testsuccess@gocash"  # <-- Added for UPI sandbox testing
}

headers = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json",
}

if __name__ == "__main__":
    response = requests.post(API_URL, json=payload, headers=headers)
    print("Status Code:", response.status_code)
    try:
        print("Response:", response.json())
    except Exception as e:
        print("Failed to decode JSON response:", e)
        print(response.text)
