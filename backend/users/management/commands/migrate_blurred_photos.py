from django.core.management.base import BaseCommand
from django.db import transaction
from users.models import CustomUser
import cloudinary.uploader
import requests
from PIL import Image, ImageFilter
from io import BytesIO
import time

class Command(BaseCommand):
    help = 'Migrate existing blurred profile photos to Cloudinary'

    def add_arguments(self, parser):
        parser.add_argument(
            '--batch-size',
            type=int,
            default=10,
            help='Number of users to process at once'
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what would be done without making changes'
        )

    def handle(self, *args, **options):
        batch_size = options['batch_size']
        dry_run = options['dry_run']
        
        users_to_migrate = CustomUser.objects.filter(
            profile_photo__isnull=False
        )
        
        total_users = users_to_migrate.count()
        self.stdout.write(f"Found {total_users} users to potentially migrate")
        
        processed = 0
        migrated = 0
        
        for user in users_to_migrate.iterator(chunk_size=batch_size):
            processed += 1
            try:
                # Check if current blurred_profile_photo is already a Cloudinary URL
                if user.blurred_profile_photo:
                    url = user.get_blurred_photo_url()
                    if url and url.startswith('http') and 'cloudinary' in url:
                        self.stdout.write(f"User {user.pk} already has Cloudinary URL, skipping")
                        continue
                self.stdout.write(f"Processing user {user.pk} ({processed}/{total_users})")
                if not dry_run:
                    user.blurred_profile_photo = None
                    user.save()  # triggers _generate_blurred_photo
                    user.refresh_from_db()
                    if user.blurred_profile_photo and user.get_blurred_photo_url():
                        migrated += 1
                        self.stdout.write(
                            self.style.SUCCESS(
                                f"✓ Migrated user {user.pk} - new URL: {user.get_blurred_photo_url()}"
                            )
                        )
                    else:
                        self.stdout.write(
                            self.style.WARNING(f"⚠ Failed to generate blurred photo for user {user.pk}")
                        )
                else:
                    self.stdout.write(f"Would migrate user {user.pk}")
                # Rate limiting to avoid overwhelming Cloudinary
                time.sleep(0.5)
            except Exception as e:
                self.stdout.write(
                    self.style.ERROR(f"✗ Error processing user {user.pk}: {e}")
                )
        if dry_run:
            self.stdout.write(f"DRY RUN: Would migrate {total_users} users")
        else:
            self.stdout.write(
                self.style.SUCCESS(f"Migration complete: {migrated}/{processed} users migrated")
            )
