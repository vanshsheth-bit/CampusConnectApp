#!/usr/bin/env python
"""
Check the college status of specific users mentioned by the user.
"""

import os
import sys
import django

# Setup Django environment
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser, College, CustomCollegeSubmission

def check_specific_users():
    """Check college status for tp, shantanu, Denil_Shah, Vansh"""
    
    usernames = ['tp', 'shantanu', 'Denil_Shah', 'Vansh']
    
    print("Checking college status for specific users:")
    print("-" * 60)
    
    for username in usernames:
        try:
            user = CustomUser.objects.get(username=username)
            print(f"\nUser: {user.username} ({user.email})")
            print(f"College: {user.college}")
            print(f"College Name: {user.college_name if hasattr(user, 'college_name') else 'N/A'}")
            
            # Check their custom college submissions
            submissions = user.college_submissions.all()
            print(f"Custom College Submissions ({submissions.count()}):")
            for sub in submissions:
                print(f"  - '{sub.college_name}' (approved: {sub.is_approved})")
                
        except CustomUser.DoesNotExist:
            print(f"User '{username}' not found")
    
    print("\n" + "=" * 60)
    print("All colleges in database:")
    colleges = College.objects.all()
    for college in colleges:
        print(f"  - {college.name}")

if __name__ == "__main__":
    check_specific_users()
