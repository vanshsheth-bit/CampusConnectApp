#!/usr/bin/env python
import os
import django
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from django.core.mail import send_mail
from django.conf import settings

def test_email():
    try:
        print("Testing email configuration...")
        print(f"EMAIL_HOST: {settings.EMAIL_HOST}")
        print(f"EMAIL_PORT: {settings.EMAIL_PORT}")
        print(f"EMAIL_HOST_USER: {settings.EMAIL_HOST_USER}")
        print(f"EMAIL_USE_TLS: {settings.EMAIL_USE_TLS}")
        
        # Send test email
        send_mail(
            'Test Email from CampusConnect',
            'This is a test email to verify the email configuration is working.',
            settings.DEFAULT_FROM_EMAIL,
            ['campusconnect200528@gmail.com'],  # Send to yourself for testing
            fail_silently=False,
        )
        print("✅ Test email sent successfully!")
        
    except Exception as e:
        print(f"❌ Email test failed: {e}")
        print("Make sure you have:")
        print("1. Enabled 2-Factor Authentication on Gmail")
        print("2. Generated an App Password")
        print("3. Set DJANGO_EMAIL_PASSWORD in .env file")

if __name__ == "__main__":
    test_email() 