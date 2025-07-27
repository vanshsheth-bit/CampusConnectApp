#!/usr/bin/env python
"""
Direct script to create fake users in production database
"""

import os
import django
import random
from django.contrib.auth.hashers import make_password

# Set the production database URL
os.environ['DATABASE_URL'] = "postgresql://neondb_owner:npg_s5VnhQCZog1Y@ep-spring-sea-afog76is-pooler.c-2.us-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"

# Set Django settings for production
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')

def create_fake_users_direct():
    """Create fake users directly in production database"""
    print("🎭 Creating fake users directly in PRODUCTION database...")
    
    try:
        django.setup()
        
        from users.models import CustomUser, College
        from matching.models import Match, SwipeHistory
        from django.utils import timezone
        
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
        
        # Create colleges if they don't exist
        college_objects = []
        for college_name in colleges:
            college, created = College.objects.get_or_create(name=college_name)
            college_objects.append(college)
            if created:
                print(f"🏫 Created college: {college_name}")
        
        # Generate fake users
        users_created = 0
        for i in range(20):  # Create 20 fake users
            try:
                # Generate user data
                first_name = random.choice(first_names)
                last_name = random.choice(last_names)
                username = f"{first_name.lower()}{random.randint(100, 999)}"
                email = f"{username}@test.com"
                
                # Check if user already exists
                if CustomUser.objects.filter(email=email).exists():
                    print(f"⚠️ User {email} already exists, skipping...")
                    continue
                
                # Create user
                user = CustomUser.objects.create(
                    username=username,
                    email=email,
                    password=make_password("test123"),  # All users have password: test123
                    first_name=first_name,
                    last_name=last_name,
                    college_name=random.choice(colleges),
                    college=random.choice(college_objects),
                    gender=random.choice(['M', 'F']),
                    intent=random.choice(['DATING', 'FRIEND', 'STUDY']),
                    bio=random.choice(bios),
                    hobbies=random.choice(hobbies),
                    year=random.choice(years),
                    branch=random.choice(branches),
                    is_verified=True,  # Make them verified for testing
                    email_verified=True,
                    xp=random.randint(50, 500),  # Random XP
                    daily_streak=random.randint(0, 30),  # Random streak
                    available_swipes=random.randint(10, 50),  # Random swipes
                    filter_same_college=random.choice([True, False])
                )
                
                print(f"👤 Created user: {user.username} ({user.email})")
                users_created += 1
                
            except Exception as e:
                print(f"❌ Error creating user: {e}")
                continue
        
        print(f"✅ Successfully created {users_created} fake users!")
        print("\n📋 Test User Credentials:")
        print("All users have password: test123")
        
        # Show some created users
        fake_users = CustomUser.objects.filter(email__endswith='@test.com')[:5]
        for user in fake_users:
            print(f"  Username: {user.username}, Email: {user.email}")
        
        print(f"\n🎯 Total users in database: {CustomUser.objects.count()}")
        print("🚀 You can now test swiping and matching features!")
        
        # Create some matches
        create_some_matches()
        
    except Exception as e:
        print(f"❌ Error: {e}")

def create_some_matches():
    """Create some random matches for testing"""
    print("\n💕 Creating some random matches...")
    
    from users.models import CustomUser
    from matching.models import Match, SwipeHistory
    from django.utils import timezone
    
    users = list(CustomUser.objects.filter(email__endswith='@test.com'))
    if len(users) < 2:
        print("❌ Need at least 2 users to create matches")
        return
    
    matches_created = 0
    for i in range(min(10, len(users) // 2)):  # Create up to 10 matches
        try:
            user1 = random.choice(users)
            user2 = random.choice(users)
            
            if user1 != user2 and not Match.objects.filter(
                user1=user1, user2=user2
            ).exists() and not Match.objects.filter(
                user1=user2, user2=user1
            ).exists():
                
                # Create mutual likes
                SwipeHistory.objects.get_or_create(
                    swiper=user1,
                    target=user2,
                    action='like',
                    defaults={'timestamp': timezone.now()}
                )
                SwipeHistory.objects.get_or_create(
                    swiper=user2,
                    target=user1,
                    action='like',
                    defaults={'timestamp': timezone.now()}
                )
                
                # Create match
                match = Match.objects.create(
                    user1=user1,
                    user2=user2,
                    created_at=timezone.now()
                )
                
                print(f"💕 Created match: {user1.username} ↔ {user2.username}")
                matches_created += 1
                
        except Exception as e:
            print(f"❌ Error creating match: {e}")
            continue
    
    print(f"✅ Created {matches_created} matches!")

if __name__ == "__main__":
    create_fake_users_direct() 