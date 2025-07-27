"""
Production settings for campusconnect project.
This file contains production-specific settings with proper security.
"""

import os
from pathlib import Path
from .settings import *  # Import base settings

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.environ.get('SECRET_KEY', 'your-secret-key-here-change-this')

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.environ.get('DEBUG', 'False').lower() == 'true'

# Production hosts - Now using proper configuration
ALLOWED_HOSTS = [
    'localhost',
    '127.0.0.1',
    '.onrender.com',
    'campusconnect-hp1w.onrender.com',
]

# Add the Render hostname if available
if 'RENDER_EXTERNAL_HOSTNAME' in os.environ:
    ALLOWED_HOSTS.append(os.environ['RENDER_EXTERNAL_HOSTNAME'])

# Remove debugging print statements for production
# print(f"DEBUG: ALLOWED_HOSTS: {ALLOWED_HOSTS}")
# print(f"DEBUG: Environment ALLOWED_HOSTS: {os.environ.get('ALLOWED_HOSTS', 'Not set')}")
# print(f"DEBUG: RENDER_EXTERNAL_HOSTNAME: {os.environ.get('RENDER_EXTERNAL_HOSTNAME', 'Not set')}")
# print(f"DEBUG: All environment variables containing 'HOST': {[k for k in os.environ.keys() if 'HOST' in k.upper()]}")

# Security settings
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

# CORS settings for production
CORS_ALLOWED_ORIGINS = [
    "https://campusconnect.com",
    "https://www.campusconnect.com",
    "https://api.campusconnect.com",
    "https://campusconnect-hp1w.onrender.com",
]

# CSRF settings for production
CSRF_TRUSTED_ORIGINS = [
    "https://campusconnect-hp1w.onrender.com",
    "https://campusconnect.com",
    "https://www.campusconnect.com",
]

CORS_ALLOW_CREDENTIALS = True

# Database - Use SQLite for now (free), upgrade to PostgreSQL later
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db_prod.sqlite3',
    }
}

# Channel layers - Use Redis for production
REDIS_URL = os.environ.get('REDIS_URL', 'redis://localhost:6379')
CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels_redis.core.RedisChannelLayer',
        'CONFIG': {
            "hosts": [REDIS_URL],
        },
    },
}

# Static files
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

# Media files
MEDIA_URL = '/media/'
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')

# Logging - Use console logging for production (Render captures console output)
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '{levelname} {asctime} {module} {process:d} {thread:d} {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'level': 'INFO',
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
        },
    },
    'root': {
        'handlers': ['console'],
        'level': 'INFO',
    },
}

# Email settings (optional - for password reset, etc.)
EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'  # Temporary: prints to console
# EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'  # Uncomment when Gmail is set up
# EMAIL_HOST = os.environ.get('EMAIL_HOST', 'smtp.gmail.com')
# EMAIL_PORT = int(os.environ.get('EMAIL_PORT', 587))
# EMAIL_USE_TLS = True
# EMAIL_HOST_USER = os.environ.get('EMAIL_HOST_USER', '')
# EMAIL_HOST_PASSWORD = os.environ.get('EMAIL_HOST_PASSWORD', '')
DEFAULT_FROM_EMAIL = 'noreply@campusconnect.com'

# Razorpay settings
RAZORPAY_API_KEY = os.environ.get('RAZORPAY_API_KEY', '')
RAZORPAY_API_SECRET = os.environ.get('RAZORPAY_API_SECRET', '')

# Google OAuth settings
GOOGLE_CLIENT_ID = os.environ.get('GOOGLE_CLIENT_ID', '')

# Auto-populate colleges on startup
import os
import django
from django.core.management import execute_from_command_line

def populate_colleges_on_startup():
    """Auto-populate colleges when service starts"""
    try:
        from users.models import College
        if College.objects.count() == 0:
            print("🏫 No colleges found, populating database...")
            colleges = [
                "VJTI Mumbai", "Somaiya Vidyavihar", "SAKEC Mumbai", "DTU Delhi", "IIIT Delhi",
                "MIT Pune", "BITS Pilani", "IIT Bombay", "IIT Delhi", "IIT Madras",
                "NIT Trichy", "Delhi University", "Mumbai University", "Pune University",
                "Anna University", "JNU Delhi", "Jamia Millia Islamia", "Amity University",
                "Manipal University", "VIT Vellore", "SRM University", "Thapar University",
                "BITS Goa", "BITS Hyderabad", "IIT Kanpur", "IIT Kharagpur", "IIT Roorkee",
                "NIT Warangal", "NIT Surathkal", "NIT Calicut", "NIT Rourkela"
            ]
            
            created = 0
            for college_name in colleges:
                college, was_created = College.objects.get_or_create(
                    name=college_name,
                    defaults={'city': 'Mumbai'}
                )
                if was_created:
                    created += 1
            
            print(f"✅ Auto-populated {created} colleges on startup!")
        else:
            print(f"✅ Found {College.objects.count()} colleges in database")
    except Exception as e:
        print(f"❌ Error auto-populating colleges: {e}")

# Run auto-population
if os.environ.get('RUN_MAIN') != 'true':
    populate_colleges_on_startup()