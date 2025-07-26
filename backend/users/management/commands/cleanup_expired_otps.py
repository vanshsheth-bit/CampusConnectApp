from django.core.management.base import BaseCommand
from users.models import EmailOTP
from django.utils import timezone

class Command(BaseCommand):
    help = "Clean expired OTPs"

    def handle(self, *args, **kwargs):
        EmailOTP.objects.filter(created_at__lt=timezone.now() - timezone.timedelta(minutes=10)).delete()
