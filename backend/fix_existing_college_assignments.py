#!/usr/bin/env python
"""
Fix existing users' college field for already promoted custom college submissions.
This script finds users who have approved CustomCollegeSubmission records but
their college field is still None, and updates it to point to the correct College.
"""

import os
import sys
import django

# Setup Django environment
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser, College, CustomCollegeSubmission
from fuzzywuzzy import fuzz

def fix_existing_college_assignments():
    """Fix college assignments for users with approved submissions but no college assigned."""
    
    # Find users with approved submissions but no college assigned
    users_to_fix = CustomUser.objects.filter(
        college_submissions__is_approved=True,
        college__isnull=True
    ).distinct()
    
    print(f"Found {users_to_fix.count()} users with approved submissions but no college assigned")
    
    fixed_count = 0
    
    for user in users_to_fix:
        # Get their approved submissions
        approved_submissions = user.college_submissions.filter(is_approved=True)
        
        for submission in approved_submissions:
            # Try to find matching college by exact name match first
            college = College.objects.filter(name__iexact=submission.college_name.strip()).first()
            
            if not college:
                # Try fuzzy matching if exact match fails
                colleges = College.objects.all()
                best_match = None
                best_score = 0
                
                for c in colleges:
                    score = fuzz.token_set_ratio(
                        submission.college_name.strip().title(),
                        c.name.strip().title()
                    )
                    if score > best_score and score >= 90:  # 90% similarity threshold
                        best_score = score
                        best_match = c
                
                college = best_match
            
            if college:
                print(f"Updating {user.username} ({user.email}) -> {college.name}")
                user.college = college
                user.save()
                fixed_count += 1
                break  # Only need to assign one college per user
            else:
                print(f"No matching college found for {user.username}'s submission: '{submission.college_name}'")
    
    print(f"\nFixed {fixed_count} users' college assignments")
    return fixed_count

if __name__ == "__main__":
    try:
        fixed_count = fix_existing_college_assignments()
        print(f"Successfully fixed {fixed_count} users")
    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)
