#!/usr/bin/env python
"""
Manually unlock matches for testing
"""
import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from matching.models import Match
from users.models import CustomUser

def unlock_all_matches():
    """Unlock all matches for testing"""
    matches = Match.objects.all()
    print(f"Found {matches.count()} matches")
    
    for match in matches:
        print(f"Match {match.id}: {match.user1.username} <-> {match.user2.username}")
        print(f"  Current unlocked status: {match.is_unlocked}")
        
        if not match.is_unlocked:
            match.is_unlocked = True
            match.save()
            print(f"  ✅ Unlocked match {match.id}")
        else:
            print(f"  ✅ Already unlocked")
        print()

if __name__ == "__main__":
    print("🔓 Unlocking all matches for testing...")
    unlock_all_matches()
    print("🎉 Done!") 