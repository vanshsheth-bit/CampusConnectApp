from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.conf import settings

class Command(BaseCommand):
    help = 'Ensures a superuser exists with credentials from environment variables'

    def handle(self, *args, **options):
        User = get_user_model()
        username = settings.ADMIN_USERNAME
        email = settings.ADMIN_EMAIL
        password = settings.ADMIN_PASSWORD

        if not all([username, email, password]):
            self.stderr.write('Error: Missing required environment variables')
            return

        # Update existing admin or create new one
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                'email': email,
                'is_staff': True,
                'is_superuser': True,
                'is_active': True
            }
        )

        if created:
            user.set_password(password)
            user.save()
            self.stdout.write(f'Successfully created admin user: {username}')
        else:
            # Update existing user's password
            user.email = email
            user.set_password(password)
            user.is_staff = True
            user.is_superuser = True
            user.is_active = True
            user.save()
            self.stdout.write(f'Updated existing admin user: {username}')
