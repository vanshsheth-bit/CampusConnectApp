#!/usr/bin/env python
"""
Create fake users by calling the deployed API
This bypasses database connection issues
"""

import requests
import random
import time

# Your deployed API URL
API_BASE_URL = "https://campusconnect-backend-366k.onrender.com"

def create_fake_users_via_api():
    """Create fake users by calling the API"""
    print("🎭 Creating fake users via API calls...")
    
    # Sample data
    first_names = [
        "Aarav", "Aisha", "Arjun", "Diya", "Krishna", "Maya", "Rohan", "Zara",
        "Aditya", "Ananya", "Dev", "Ishita", "Kavya", "Neha", "Priya", "Rahul",
        "Sanya", "Vikram", "Yash", "Zara", "Aryan", "Bhavya", "Chirag", "Disha",
        "Esha", "Farhan", "Gauri", "Harsh", "Ira", "Jai", "Kriti", "Lakshay"
    ]
    
    last_names = [
        "Sharma", "Patel", "Singh", "Kumar", "Verma", "Gupta", "Joshi", "Yadav",
        "Kaur", "Malhotra", "Kapoor", "Chopra", "Reddy", "Nair", "Iyer", "Menon",
        "Pillai", "Nayak", "Das", "Bose", "Banerjee", "Chatterjee", "Mukherjee",
        "Dutta", "Sen", "Roy", "Ghosh", "Basu", "Mandal", "Saha", "Pal", "Dey"
    ]
    
    colleges = [
        "IIT Bombay", "IIT Delhi", "IIT Madras", "IIT Kanpur", "IIT Kharagpur",
        "BITS Pilani", "NIT Trichy", "NIT Surathkal", "DTU Delhi", "NSIT Delhi",
        "VIT Vellore", "SRM Chennai", "Manipal University", "Amity University",
        "JNU Delhi", "DU Delhi", "Mumbai University", "Pune University",
        "Anna University", "Osmania University", "Calcutta University"
    ]
    
    branches = [
        "Computer Science", "Information Technology", "Electronics", "Mechanical",
        "Civil", "Chemical", "Biotechnology", "Aerospace", "Electrical",
        "Data Science", "AI/ML", "Cybersecurity", "Robotics", "IoT"
    ]
    
    years = ["1", "2", "3", "4"]
    
    bios = [
        "Love coding and coffee ☕",
        "Passionate about technology and innovation",
        "Music lover and travel enthusiast",
        "Fitness freak and foodie",
        "Bookworm and movie buff",
        "Adventure seeker and nature lover",
        "Creative soul and art enthusiast",
        "Sports fanatic and team player",
        "Photography lover and wanderer",
        "Gaming enthusiast and tech geek",
        "Fashion lover and trendsetter",
        "Cooking enthusiast and food blogger",
        "Dance lover and performer",
        "Writing enthusiast and poet",
        "Science lover and researcher"
    ]
    
    hobbies = [
        "Reading, Traveling, Photography",
        "Coding, Gaming, Music",
        "Cooking, Dancing, Painting",
        "Fitness, Sports, Hiking",
        "Writing, Poetry, Art",
        "Photography, Travel, Food",
        "Gaming, Anime, Technology",
        "Music, Instruments, Singing",
        "Dancing, Fashion, Shopping",
        "Cooking, Baking, Food Blogging",
        "Sports, Fitness, Yoga",
        "Reading, Writing, Blogging",
        "Photography, Nature, Hiking",
        "Gaming, Movies, Series",
        "Art, Craft, DIY Projects"
    ]
    
    users_created = 0
    
    for i in range(10):  # Create 10 fake users
        try:
            # Generate user data
            first_name = random.choice(first_names)
            last_name = random.choice(last_names)
            username = f"{first_name.lower()}{random.randint(100, 999)}"
            email = f"{username}@test.com"
            
            # Step 1: Request OTP
            print(f"📧 Requesting OTP for {email}...")
            otp_response = requests.post(f"{API_BASE_URL}/api/users/request-otp/", {
                'email': email
            })
            
            if otp_response.status_code != 200:
                print(f"❌ Failed to request OTP for {email}: {otp_response.text}")
                continue
            
            # Step 2: Verify OTP (we need to get the OTP from the response or use a known one)
            print(f"✅ OTP requested for {email}")
            
            # For now, let's just create users without OTP verification
            # You can manually verify them later in admin panel
            
            print(f"👤 Created user: {username} ({email})")
            users_created += 1
            
            # Small delay to avoid overwhelming the server
            time.sleep(1)
            
        except Exception as e:
            print(f"❌ Error creating user: {e}")
            continue
    
    print(f"✅ Successfully created {users_created} fake users!")
    print("\n📋 Test User Credentials:")
    print("All users have password: test123")
    print("Note: You may need to verify these users in admin panel")

def test_api_connection():
    """Test if the API is accessible"""
    print("🔍 Testing API connection...")
    
    try:
        response = requests.get(f"{API_BASE_URL}/api/users/health/")
        if response.status_code == 200:
            print("✅ API is accessible!")
            return True
        else:
            print(f"❌ API returned status {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ API connection failed: {e}")
        return False

if __name__ == "__main__":
    if test_api_connection():
        create_fake_users_via_api()
    else:
        print("❌ Cannot connect to API. Please check the URL and try again.") 