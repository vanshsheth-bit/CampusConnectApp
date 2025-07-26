from django.core.management.base import BaseCommand
from users.models import CustomUser

class Command(BaseCommand):
    help = 'Generate blurred profile photos for all users who have a profile photo but no blurred_profile_photo.'

    def handle(self, *args, **options):
        count = 0
        for user in CustomUser.objects.all():
            if user.profile_photo and not user.blurred_profile_photo:
                self.stdout.write(f'Generating blurred photo for user: {user.username} (ID: {user.id})')
                user.save()  # Triggers blurred photo generation
                count += 1
        self.stdout.write(self.style.SUCCESS(f'Generated blurred photos for {count} users.')) 