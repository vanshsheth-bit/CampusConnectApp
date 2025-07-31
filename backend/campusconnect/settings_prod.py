"""
Production settings for campusconnect project.
This file contains production-specific settings with proper security.
"""

import os
from pathlib import Path
from .settings import *  # Import base settings
import cloudinary
import cloudinary.uploader
import cloudinary.api
from dotenv import load_dotenv
load_dotenv()

CLOUDINARY_STORAGE = {
    'CLOUD_NAME': os.getenv('CLOUDINARY_CLOUD_NAME', ''),
    'API_KEY': os.getenv('CLOUDINARY_API_KEY', ''),
    'API_SECRET': os.getenv('CLOUDINARY_API_SECRET', ''),
    'SECURE': True,
}
DEFAULT_FILE_STORAGE = 'cloudinary_storage.storage.MediaCloudinaryStorage'

print("🔍 Cloudinary Debug:")
print(f"  CLOUDINARY_CLOUD_NAME: {CLOUDINARY_STORAGE.get('CLOUD_NAME')}")
print(f"  CLOUDINARY_API_KEY: {CLOUDINARY_STORAGE.get('API_KEY')[:10] if CLOUDINARY_STORAGE.get('API_KEY') else 'None'}...")
print(f"  CLOUDINARY_API_SECRET: {CLOUDINARY_STORAGE.get('API_SECRET')[:3] if CLOUDINARY_STORAGE.get('API_SECRET') else 'None'}...")

try:
    cloudinary.config(
        cloud_name=CLOUDINARY_STORAGE.get('CLOUD_NAME'),
        api_key=CLOUDINARY_STORAGE.get('API_KEY'),
        api_secret=CLOUDINARY_STORAGE.get('API_SECRET'),
        secure=True
    )
    if CLOUDINARY_STORAGE.get('CLOUD_NAME') and CLOUDINARY_STORAGE.get('API_KEY') and CLOUDINARY_STORAGE.get('API_SECRET'):
        print("✅ Using Cloudinary for media storage")
    else:
        raise ValueError("Cloudinary credentials missing")
except Exception as e:
    print(f"❌ Cloudinary connection test failed: {e}")
    print("⚠️ Falling back to local storage due to Cloudinary authentication error")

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
    'campusconnect-backend-366k.onrender.com',  # Add the current Render URL
]

# Add the Render hostname if available
if 'RENDER_EXTERNAL_HOSTNAME' in os.environ:
    ALLOWED_HOSTS.append(os.environ['RENDER_EXTERNAL_HOSTNAME'])

# Debug: Print current hostname for troubleshooting
print(f"🔍 Production Debug - ALLOWED_HOSTS: {ALLOWED_HOSTS}")
print(f"🔍 Production Debug - RENDER_EXTERNAL_HOSTNAME: {os.environ.get('RENDER_EXTERNAL_HOSTNAME', 'Not set')}")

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
    "https://campusconnect-backend-366k.onrender.com",
]

# CSRF settings for production
CSRF_TRUSTED_ORIGINS = [
    "https://campusconnect-hp1w.onrender.com",
    "https://campusconnect-backend-366k.onrender.com",
    "https://campusconnect.com",
    "https://www.campusconnect.com",
]

CORS_ALLOW_CREDENTIALS = True

# Database - Use Neon PostgreSQL (FREE forever) or fallback to SQLite
try:
    import dj_database_url
    DATABASE_URL = os.environ.get('DATABASE_URL')

    if DATABASE_URL:
        # Use Neon PostgreSQL (FREE forever, persistent data)
        DATABASES = {
            'default': dj_database_url.parse(DATABASE_URL)
        }
        print("✅ Using Neon PostgreSQL database (FREE forever, persistent)")
    else:
        # Fallback to SQLite (development only)
        DATABASES = {
            'default': {
                'ENGINE': 'django.db.backends.sqlite3',
                'NAME': BASE_DIR / 'db_prod.sqlite3',
            }
        }
        print("⚠️ Using SQLite database (development only - data will be lost on restart)")
except ImportError:
    # Fallback to SQLite if dj_database_url is not available
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db_prod.sqlite3',
        }
    }
    print("⚠️ Using SQLite database (dj_database_url not available)")


# Channel layers - Use Redis for production or fallback to InMemory
REDIS_URL = os.environ.get('REDIS_URL', 'redis://localhost:6379')

# Check if Redis is available, otherwise use InMemory
try:
    import redis
    # Test Redis connection
    r = redis.from_url(REDIS_URL)
    r.ping()
    print("✅ Redis connection successful, using Redis for channels")
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels_redis.core.RedisChannelLayer',
            'CONFIG': {
                "hosts": [REDIS_URL],
            },
        },
    }
except Exception as e:
    print(f"⚠️ Redis not available ({e}), using InMemory channel layer")
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels.layers.InMemoryChannelLayer'
        }
    }

# Static files
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

# Media files - Use Cloudinary for production
CLOUDINARY_STORAGE = {
    'CLOUD_NAME': os.getenv('CLOUDINARY_CLOUD_NAME', ''),
    'API_KEY': os.getenv('CLOUDINARY_API_KEY', ''),
    'API_SECRET': os.getenv('CLOUDINARY_API_SECRET', ''),
    'SECURE': True,
}
DEFAULT_FILE_STORAGE = 'cloudinary_storage.storage.MediaCloudinaryStorage'
MEDIA_URL = '/media/'  # This will be ignored by Cloudinary, but kept for compatibility
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')  # Not used with Cloudinary, but kept for compatibility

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

# Email settings for production
EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = 'smtp.gmail.com'
EMAIL_PORT = 587
EMAIL_USE_TLS = True
EMAIL_HOST_USER = os.environ.get('EMAIL_HOST_USER', 'your-email@gmail.com')
EMAIL_HOST_PASSWORD = os.environ.get('EMAIL_HOST_PASSWORD', 'your-app-password')
DEFAULT_FROM_EMAIL = 'noreply@campusconnect.com'

# Fallback to console if email not configured
if not EMAIL_HOST_USER or EMAIL_HOST_USER == 'your-email@gmail.com':
    print("⚠️ Email not configured, using console backend")
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'

# Razorpay settings
RAZORPAY_API_KEY = os.environ.get('RAZORPAY_API_KEY', '')
RAZORPAY_API_SECRET = os.environ.get('RAZORPAY_API_SECRET', '')

# Google OAuth settings
GOOGLE_CLIENT_ID = os.environ.get('GOOGLE_CLIENT_ID', '')

print(f"🔍 Cloudinary Debug:")
print(f"  CLOUDINARY_CLOUD_NAME: {CLOUDINARY_STORAGE.get('CLOUD_NAME')}")
print(f"  CLOUDINARY_API_KEY: {CLOUDINARY_STORAGE.get('API_KEY')[:10] if CLOUDINARY_STORAGE.get('API_KEY') else 'None'}...")
print(f"  CLOUDINARY_API_SECRET: {CLOUDINARY_STORAGE.get('API_SECRET')[:3] if CLOUDINARY_STORAGE.get('API_SECRET') else 'None'}...")

# Robust Cloudinary connection test
try:
    import cloudinary
    cloudinary.config(
        cloud_name=CLOUDINARY_STORAGE.get('CLOUD_NAME'),
        api_key=CLOUDINARY_STORAGE.get('API_KEY'),
        api_secret=CLOUDINARY_STORAGE.get('API_SECRET'),
        secure=True
    )
    # Optionally, test with a simple API call
    # cloudinary.api.ping()
    if CLOUDINARY_STORAGE.get('CLOUD_NAME') and CLOUDINARY_STORAGE.get('API_KEY') and CLOUDINARY_STORAGE.get('API_SECRET'):
        print("✅ Using Cloudinary for media storage")
    else:
        cloudinary.config(
            cloud_name=CLOUDINARY_STORAGE.get('CLOUD_NAME'),
            api_key=CLOUDINARY_STORAGE.get('API_KEY'),
            api_secret=CLOUDINARY_STORAGE.get('API_SECRET'),
            secure=True  # Use HTTPS URLs
        )
        
        # Test the connection by calling the API
        cloudinary.api.ping()
        print("✅ Cloudinary connection test successful")
        
        # Cloudinary storage settings
        CLOUDINARY_STORAGE = {
            'CLOUD_NAME': CLOUDINARY_STORAGE.get('CLOUD_NAME'),
            'API_KEY': CLOUDINARY_STORAGE.get('API_KEY'),
            'API_SECRET': CLOUDINARY_STORAGE.get('API_SECRET'),
            'STATIC_TAG': 'static',
            'MEDIA_TAG': 'media',
            'INVALID_VIDEO_ERROR_MESSAGE': 'Please upload a valid video file.',
            'SECURE': True,  # Use HTTPS URLs
        }
        
        # Set Cloudinary as the default file storage
        DEFAULT_FILE_STORAGE = 'cloudinary_storage.storage.MediaCloudinaryStorage'
        
        # Media URL will be handled by Cloudinary
        MEDIA_URL = '/media/'  # This won't be used for Cloudinary files, but kept for compatibility
        
        print(f"✅ Cloudinary storage configured with cloud name: {CLOUDINARY_STORAGE.get('CLOUD_NAME')}")
        print(f"✅ DEFAULT_FILE_STORAGE set to: {DEFAULT_FILE_STORAGE}")
        
except Exception as e:
        print(f"❌ Cloudinary connection test failed: {e}")
        print("⚠️ Falling back to local storage due to Cloudinary authentication error")
        
        # Fall back to local storage
        MEDIA_URL = '/media/'
        MEDIA_ROOT = os.path.join(BASE_DIR, 'media')
        DEFAULT_FILE_STORAGE = 'django.core.files.storage.FileSystemStorage'
        
        # Don't add Cloudinary to INSTALLED_APPS if it's not working
        CLOUDINARY_STORAGE = None
        
else:
    print("⚠️ Cloudinary not configured, using local storage (files will be lost on restart)")
    print(f"  Missing: CLOUDINARY_CLOUD_NAME={bool(CLOUDINARY_STORAGE.get('CLOUD_NAME'))}, CLOUDINARY_API_KEY={bool(CLOUDINARY_STORAGE.get('API_KEY'))}, CLOUDINARY_API_SECRET={bool(CLOUDINARY_STORAGE.get('API_SECRET'))}")
    MEDIA_URL = '/media/'
    MEDIA_ROOT = os.path.join(BASE_DIR, 'media')
    DEFAULT_FILE_STORAGE = 'django.core.files.storage.FileSystemStorage'
    CLOUDINARY_STORAGE = None

# Add Cloudinary to installed apps only if it's working
if CLOUDINARY_STORAGE and 'cloudinary_storage' not in INSTALLED_APPS:
    INSTALLED_APPS.insert(0, 'cloudinary_storage')
if CLOUDINARY_STORAGE and 'cloudinary' not in INSTALLED_APPS:
    INSTALLED_APPS.insert(1, 'cloudinary')

# Auto-populate colleges on startup - moved to apps.py