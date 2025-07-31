from django.core.management.base import BaseCommand
from users.models import CustomUser

class Command(BaseCommand):
    help = 'Re-generate and upload blurred profile photos for all users with a profile photo.'

    def handle(self, *args, **options):
        users = CustomUser.objects.filter(profile_photo__isnull=False)
        updated = 0
        for user in users:
            # Clear old blurred photo so save() will regenerate
            user.blurred_profile_photo = None
            user.save()
            self.stdout.write(self.style.SUCCESS(f'Regenerated blurred photo for user {user.username} (ID {user.id})'))
            updated += 1
        self.stdout.write(self.style.SUCCESS(f'---\nRegenerated blurred photos for {updated} users.'))
