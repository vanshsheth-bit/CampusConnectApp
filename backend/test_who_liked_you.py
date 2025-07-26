#!/usr/bin/env python
"""
Test script to verify WhoLikedYou feature
Run this after starting your Django server
"""
import os
import django
import sys

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser
from matching.models import WhoLikedYou, SwipeHistory
from notifications.utils import send_notification
from users.utils.xp_config import initialize_default_xp_configs

REVEAL_IN_TEST = False  # Set to True to test reveal, False to test hidden

def test_who_liked_you_feature():
    print("🔍 Testing WhoLikedYou Feature...")
    print("=" * 50)
    
    # Initialize XP configs
    initialize_default_xp_configs()
    print("✅ XP configs initialized")
    
    # Get test users
    users = CustomUser.objects.all()
    if users.count() < 2:
        print("❌ Need at least 2 users to test")
        return
    
    user1 = users[30]
    user2 = CustomUser.objects.get(username="vanshv")    
    print(f"👤 User 1: {user1.username} (ID: {user1.id})")
    print(f"👤 User 2: {user2.username} (ID: {user2.id})")
    
    # Test 1: Create a like
    print("\n📝 Test 1: Creating a like...")
    try:
        # Create WhoLikedYou entry
        who_liked, created = WhoLikedYou.objects.get_or_create(
            liked_user=user2,
            liker=user1,
            defaults={'is_revealed': False}
        )
        
        if created:
            print(f"✅ Created WhoLikedYou entry: {who_liked}")
        else:
            print(f"ℹ️  WhoLikedYou entry already exists: {who_liked}")
        
        # Send notification
        send_notification(user2, "💝 Someone just liked you!")
        print("✅ Notification sent")
        
    except Exception as e:
        print(f"❌ Error creating like: {e}")
        return
    
    # Test 2: Check counts
    print("\n📊 Test 2: Checking counts...")
    try:
        total_likes = WhoLikedYou.objects.filter(liked_user=user2).count()
        revealed_count = WhoLikedYou.objects.filter(liked_user=user2, is_revealed=True).count()
        hidden_count = WhoLikedYou.objects.filter(liked_user=user2, is_revealed=False).count()
        
        print(f"📈 Total likes for {user2.username}: {total_likes}")
        print(f"👁️  Revealed: {revealed_count}")
        print(f"🙈 Hidden: {hidden_count}")
        
    except Exception as e:
        print(f"❌ Error checking counts: {e}")
    
    # Test 3: Reveal with XP
    print("\n🔓 Test 3: Revealing with XP...")
    try:
        if REVEAL_IN_TEST:
            # Give user2 some XP
            user2.xp = 0
            user2.save()
            print(f"💰 Gave {user2.username} 100 XP")

            # Reveal the like
            who_liked.is_revealed = True
            who_liked.revealed_at = django.utils.timezone.now()
            who_liked.unlock_method = 'xp'
            who_liked.save()

            # Deduct XP
            xp_cost = 0
            user2.xp -= xp_cost
            user2.save()

            print(f"✅ Revealed like! {xp_cost} XP deducted")
            print(f"💰 {user2.username} now has {user2.xp} XP")

            # Send notification to liker
            send_notification(user1, f"👀 {user2.username} just revealed your like!")
            print("✅ Notification sent to liker")
        else:
            print("🙈 Skipping reveal to test hidden state.")
    except Exception as e:
        print(f"❌ Error revealing: {e}")
    
    # Test 4: Check final state
    print("\n📊 Test 4: Final state...")
    try:
        total_likes = WhoLikedYou.objects.filter(liked_user=user2).count()
        revealed_count = WhoLikedYou.objects.filter(liked_user=user2, is_revealed=True).count()
        hidden_count = WhoLikedYou.objects.filter(liked_user=user2, is_revealed=False).count()
        
        print(f"📈 Total likes for {user2.username}: {total_likes}")
        print(f"👁️  Revealed: {revealed_count}")
        print(f"🙈 Hidden: {hidden_count}")
        
        if revealed_count == 1 and hidden_count == 0:
            print("✅ Test PASSED: Like successfully revealed!")
        else:
            print("❌ Test FAILED: Unexpected counts")
            
    except Exception as e:
        print(f"❌ Error in final check: {e}")
    
    print("\n🎉 WhoLikedYou feature test completed!")

if __name__ == "__main__":
    test_who_liked_you_feature() 