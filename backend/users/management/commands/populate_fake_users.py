from django.core.management.base import BaseCommand
from django.contrib.auth.hashers import make_password
from users.models import CustomUser, College
from matching.models import Match, SwipeHistory
from django.utils import timezone
import random

def generate_fake_users():
    """Generate fake users and return the count of users created"""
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
    
    # Generate fake users
    users_created = 0
    for i in range(10):  # Create 10 fake users
        try:
            # Generate user data
            first_name = random.choice(first_names)
            last_name = random.choice(last_names)
            username = f"{first_name.lower()}{random.randint(100, 999)}"
            email = f"{username}@test.com"
            
            # Check if user already exists
            if CustomUser.objects.filter(email=email).exists():
                continue
            
            # Create user
            user = CustomUser.objects.create(
                username=username,
                email=email,
                password=make_password('test123'),
                first_name=first_name,
                last_name=last_name,
                college_name=random.choice(colleges),
                gender=random.choice(['M', 'F']),
                intent=random.choice(['DATING', 'FRIEND', 'STUDY']),
                bio=random.choice(bios),
                hobbies=random.choice(hobbies),
                year=random.choice(years),
                branch=random.choice(branches),
                is_verified=True,  # Auto-verify for testing
                xp=random.randint(0, 100),  # Random XP
            )
            
            users_created += 1
            
        except Exception as e:
            print(f"Error creating user: {e}")
            continue
    
    return users_created

class Command(BaseCommand):
    help = 'Populate database with fake users for testing'

    def handle(self, *args, **options):
        self.stdout.write("🎭 Generating fake users for testing...")
        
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
                self.stdout.write(f"🏫 Created college: {college_name}")
        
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
                    continue
                
                # Create user
                user = CustomUser.objects.create(
                    username=username,
                    email=email,
                    password=make_password('test123'),
                    first_name=first_name,
                    last_name=last_name,
                    college_name=random.choice(colleges),
                    gender=random.choice(['M', 'F']),
                    intent=random.choice(['DATING', 'FRIEND', 'STUDY']),
                    bio=random.choice(bios),
                    hobbies=random.choice(hobbies),
                    year=random.choice(years),
                    branch=random.choice(branches),
                    is_verified=True,  # Auto-verify for testing
                    xp=random.randint(0, 100),  # Random XP
                )
                
                users_created += 1
                self.stdout.write(f"👤 Created user: {username} ({email})")
                
            except Exception as e:
                self.stdout.write(f"❌ Error creating user: {e}")
                continue
        
        self.stdout.write(f"✅ Successfully created {users_created} fake users!")
        
        # Create some matches
        self.create_some_matches()
        
        self.stdout.write("🎉 Fake user generation completed!")

    def create_some_matches(self):
        """Create some fake matches between users"""
        try:
            # Get all test users
            test_users = CustomUser.objects.filter(email__endswith='@test.com')
            if len(test_users) < 2:
                return
            
            matches_created = 0
            for i in range(min(5, len(test_users) // 2)):  # Create up to 5 matches
                user1 = test_users[i * 2]
                user2 = test_users[i * 2 + 1]
                
                # Ensure unique pair order
                if user1.id > user2.id:
                    user1, user2 = user2, user1
                
                # Create match if it doesn't exist
                match, created = Match.objects.get_or_create(
                    user1=user1,
                    user2=user2,
                    defaults={'is_unlocked': True}
                )
                
                if created:
                    matches_created += 1
                    
                    # Create some swipe history
                    SwipeHistory.objects.create(
                        swiper=user1,
                        target=user2,
                        action='like'
                    )
                    SwipeHistory.objects.create(
                        swiper=user2,
                        target=user1,
                        action='like'
                    )
            
            self.stdout.write(f"💕 Created {matches_created} fake matches!")
            
        except Exception as e:
            self.stdout.write(f"❌ Error creating matches: {e}") 