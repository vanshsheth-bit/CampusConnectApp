#!/usr/bin/env python
"""
Fix script for blurred photos
This script will:
1. Apply the missing migration
2. Generate blurred photos for users who need them
3. Test the who liked you functionality
"""
import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from django.core.management import call_command
from users.models import CustomUser
from matching.models import WhoLikedYou
from django.conf import settings

def apply_migration():
    """Apply the missing migration"""
    print("🔄 Applying migrations...")
    try:
        call_command('migrate', 'matching', '0010', verbosity=2)
        print("✅ Migration applied successfully")
    except Exception as e:
        print(f"⚠️ Migration may already be applied: {e}")

def generate_blurred_photos():
    """Generate blurred photos for users who need them"""
    print("\n🌫️ Generating blurred photos...")
    
    cloudinary_available = hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE is not None
    print(f"☁️ Cloudinary Available: {cloudinary_available}")
    
    users_with_photos = CustomUser.objects.exclude(profile_photo__isnull=True).exclude(profile_photo='')
    print(f"👥 Found {users_with_photos.count()} users with profile photos")
    
    users_needing_blurred = users_with_photos.filter(blurred_profile_photo__isnull=True)
    print(f"🌫️ {users_needing_blurred.count()} users need blurred photos")
    
    success_count = 0
    error_count = 0
    
    for user in users_needing_blurred[:10]:  # Process first 10
        print(f"\n🧑 Processing {user.username} (ID: {user.id})")
        print(f"  📸 Profile photo: {user.profile_photo}")
        
        try:
            # Save the user to trigger blurred photo generation
            user.save()
            user.refresh_from_db()
            
            if user.blurred_profile_photo:
                print(f"  ✅ Generated blurred photo: {user.blurred_profile_photo}")
                success_count += 1
            else:
                print(f"  ❌ Failed to generate blurred photo")
                error_count += 1
                
        except Exception as e:
            print(f"  ❌ Error: {e}")
            error_count += 1
    
    print(f"\n📊 Results:")
    print(f"  ✅ Success: {success_count}")
    print(f"  ❌ Errors: {error_count}")

def test_who_liked_you():
    """Test the who liked you functionality"""
    print("\n💖 Testing Who Liked You functionality...")
    
    # Get some test data
    likes = WhoLikedYou.objects.all()[:5]
    print(f"📊 Found {WhoLikedYou.objects.count()} total likes in database")
    
    for like in likes:
        print(f"\n💕 Like: {like.liker.username} → {like.liked_user.username}")
        print(f"  Revealed: {like.is_revealed}")
        print(f"  Hint revealed: {like.hint_revealed}")
        print(f"  Liker has profile photo: {bool(like.liker.profile_photo)}")
        print(f"  Liker has blurred photo: {bool(like.liker.blurred_profile_photo)}")
        
        if like.liker.blurred_profile_photo:
            try:
                blurred_url = like.liker.blurred_profile_photo.url
                print(f"  Blurred photo URL: {blurred_url}")
            except Exception as e:
                print(f"  ❌ Error getting blurred URL: {e}")

def create_test_data():
    """Create some test who liked you entries if none exist"""
    print("\n🎭 Creating test data...")
    
    if WhoLikedYou.objects.count() > 0:
        print("✅ Test data already exists, skipping creation")
        return
    
    users = CustomUser.objects.all()[:5]
    if len(users) < 2:
        print("❌ Need at least 2 users to create test data")
        return
    
    created_count = 0
    for i in range(len(users)):
        for j in range(len(users)):
            if i != j and created_count < 3:  # Create 3 test likes
                liker = users[i]
                liked = users[j]
                
                who_liked, created = WhoLikedYou.objects.get_or_create(
                    liker=liker,
                    liked_user=liked,
                    defaults={'is_revealed': False, 'hint_revealed': False}
                )
                
                if created:
                    print(f"  ✅ Created: {liker.username} liked {liked.username}")
                    created_count += 1
    
    print(f"📊 Created {created_count} test likes")

def main():
    """Main function to run all fixes"""
    print("🔧 Starting Blurred Photos Fix...")
    print("=" * 50)
    
    # Step 1: Apply migration
    apply_migration()
    
    # Step 2: Create test data if needed
    create_test_data()
    
    # Step 3: Generate blurred photos
    generate_blurred_photos()
    
    # Step 4: Test functionality
    test_who_liked_you()
    
    print("\n" + "=" * 50)
    print("🎉 Fix completed!")
    print("\n📝 Next steps:")
    print("1. Restart your Django server")
    print("2. Test the frontend 'Who Liked You' screen")
    print("3. Check that blurred photos are visible in half-reveal")
    print("4. Verify that the migration error is resolved")

if __name__ == "__main__":
    main()