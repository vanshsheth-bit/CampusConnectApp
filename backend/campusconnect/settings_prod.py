"""
Production settings for campusconnect project.
This file contains production-specific settings with proper security.
"""

import os
from dotenv import load_dotenv
load_dotenv()
DODO_API_KEY = os.environ.get("DODO_API_KEY")
from pathlib import Path
import logging
from django.core.exceptions import ImproperlyConfigured

logger = logging.getLogger(__name__)
from .settings import *  # Import base settings

# Explicitly set MIDDLEWARE for production to ensure RateLimitMiddleware is enabled
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'users.middleware.rate_limit_middleware.RateLimitMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',  # Add this at the top (after SecurityMiddleware)
    
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'corsheaders.middleware.CorsMiddleware',
]

import cloudinary
import cloudinary.uploader
import cloudinary.api

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# Admin configuration
ADMIN_USERNAME = os.getenv('ADMIN_USERNAME', 'admin')
ADMIN_EMAIL = os.getenv('ADMIN_EMAIL', 'admin@example.com')
ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD', '')

# Validate admin credentials at startup
if not all([ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD]):
    logger.warning("Warning: Admin credentials not fully configured in environment variables")
    if not ADMIN_PASSWORD:
        logger.error("Error: ADMIN_PASSWORD is required for production")
        # Don't exit here to allow other settings to load
else:
    logger.info(f"Admin user configured: {ADMIN_USERNAME}")
    # Mask password in logs
    logger.debug(f"Admin email: {ADMIN_EMAIL}, Password: {'*' * 8 if ADMIN_PASSWORD else 'Not set'}")

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.environ.get('SECRET_KEY')
if not SECRET_KEY:
    raise ImproperlyConfigured("SECRET_KEY is not set in environment.")

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = False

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
logger.info(f"Production Debug - ALLOWED_HOSTS: {ALLOWED_HOSTS}")
logger.info(f"Production Debug - RENDER_EXTERNAL_HOSTNAME: {os.environ.get('RENDER_EXTERNAL_HOSTNAME', 'Not set')}")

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

# When running behind a reverse proxy (e.g., Render), trust the X-Forwarded-Proto header
# so Django knows the original request scheme is HTTPS.
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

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

    # Database connection
    DATABASE_URL = os.environ.get('DATABASE_URL')

    if DATABASE_URL:
        # Use Neon PostgreSQL (FREE forever, persistent data)
        DATABASES = {
            'default': dj_database_url.config(
                default=DATABASE_URL,
                conn_max_age=600,
                conn_health_checks=True,
                ssl_require=True,
            )
        }
        logger.info("Using PostgreSQL database")
    else:
        # Fallback to SQLite (development only)
        DATABASES = {
            'default': {
                'ENGINE': 'django.db.backends.sqlite3',
                'NAME': BASE_DIR / 'db_prod.sqlite3',
            }
        }
        logger.warning("Using SQLite database (development only - data will be lost on restart)")

except ImportError:
    # Fallback to SQLite if dj_database_url is not available
    # If a DATABASE_URL is set but dj_database_url cannot be imported, fail fast
    if os.environ.get('DATABASE_URL'):
        raise ImportError(
            "dj_database_url is required to parse DATABASE_URL in production. "
            "Install dj-database-url in your production requirements."
        )
    # Otherwise, fall back to SQLite for local/dev environments
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db_prod.sqlite3',
        }
    }
    logger.warning("Using SQLite database (dj_database_url not available and no DATABASE_URL set)")


# Channel layers - Require Redis in production (no fallback)
REDIS_URL = os.environ.get('REDIS_URL')
if not REDIS_URL:
    raise ImproperlyConfigured("REDIS_URL is not set. Redis is required for Channels in production.")

try:
    import redis
    # Validate connection at startup
    r = redis.from_url(REDIS_URL, decode_responses=False)
    r.ping()
    logger.info("Redis connection successful, using Redis for channels")
except Exception as e:
    raise ImproperlyConfigured(f"Cannot connect to Redis at REDIS_URL. Error: {e}")

# Configure Channels to use Redis (supports redis:// and rediss://)
CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels_redis.core.RedisChannelLayer',
        'CONFIG': {
            'hosts': [REDIS_URL],
        },
    },
}

# Static files
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

# Media files - Use Cloudinary for production
CLOUDINARY_STORAGE = {
    'CLOUD_NAME': os.environ.get('CLOUDINARY_CLOUD_NAME'),
    'API_KEY': os.environ.get('CLOUDINARY_API_KEY'),
    'API_SECRET': os.environ.get('CLOUDINARY_API_SECRET'),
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
    logger.warning("Email not configured, using console backend")
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'

# Razorpay settings
RAZORPAY_API_KEY = os.environ.get('RAZORPAY_API_KEY', '')
RAZORPAY_API_SECRET = os.environ.get('RAZORPAY_API_SECRET', '')

# Google OAuth settings
GOOGLE_CLIENT_ID = os.environ.get('GOOGLE_CLIENT_ID', '')

# Cloudinary settings for media storage (FREE cloud storage)
CLOUDINARY_CLOUD_NAME = os.environ.get('CLOUDINARY_CLOUD_NAME', '')
CLOUDINARY_API_KEY = os.environ.get('CLOUDINARY_API_KEY', '')
CLOUDINARY_API_SECRET = os.environ.get('CLOUDINARY_API_SECRET', '')

logger.info("Cloudinary Debug:")
logger.info(f"  CLOUDINARY_CLOUD_NAME: {'Set' if CLOUDINARY_CLOUD_NAME else 'None'}")
logger.info(f"  CLOUDINARY_API_KEY: {'Set' if CLOUDINARY_API_KEY else 'None'}")
logger.info(f"  CLOUDINARY_API_SECRET: {'Set' if CLOUDINARY_API_SECRET else 'None'}")

# Use Cloudinary for media storage if configured, otherwise use local storage
if CLOUDINARY_CLOUD_NAME and CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET:
    logger.info("Using Cloudinary for media storage")
    
    # Configure Cloudinary
    try:
        cloudinary.config(
            cloud_name=CLOUDINARY_CLOUD_NAME,
            api_key=CLOUDINARY_API_KEY,
            api_secret=CLOUDINARY_API_SECRET,
            secure=True  # Use HTTPS URLs
        )
        
        # Test the connection by calling the API
        cloudinary.api.ping()
        logger.info("Cloudinary connection test successful")
        
        # Cloudinary storage settings
        CLOUDINARY_STORAGE = {
            'CLOUD_NAME': CLOUDINARY_CLOUD_NAME,
            'API_KEY': CLOUDINARY_API_KEY,
            'API_SECRET': CLOUDINARY_API_SECRET,
            'STATIC_TAG': 'static',
            'MEDIA_TAG': 'media',
            'INVALID_VIDEO_ERROR_MESSAGE': 'Please upload a valid video file.',
            'SECURE': True,  # Use HTTPS URLs
        }
        
        # Set Cloudinary as the default file storage
        DEFAULT_FILE_STORAGE = 'cloudinary_storage.storage.MediaCloudinaryStorage'
        
        # Media URL will be handled by Cloudinary
        MEDIA_URL = '/media/'  # This won't be used for Cloudinary files, but kept for compatibility
        
        logger.info(f"Cloudinary storage configured with cloud name: {CLOUDINARY_CLOUD_NAME}")
        logger.info(f"DEFAULT_FILE_STORAGE set to: {DEFAULT_FILE_STORAGE}")
        
    except Exception as e:
        logger.warning(f"Cloudinary connection test failed: {e}")
        logger.warning("Falling back to local storage due to Cloudinary authentication error")
        
        # Fall back to local storage
        MEDIA_URL = '/media/'
        MEDIA_ROOT = os.path.join(BASE_DIR, 'media')
        DEFAULT_FILE_STORAGE = 'django.core.files.storage.FileSystemStorage'
        
        # Don't add Cloudinary to INSTALLED_APPS if it's not working
        CLOUDINARY_STORAGE = None
        
else:
    logger.warning("Cloudinary not configured, using local storage (files will be lost on restart)")
    logger.info(f"  Missing: CLOUDINARY_CLOUD_NAME={bool(CLOUDINARY_CLOUD_NAME)}, CLOUDINARY_API_KEY={bool(CLOUDINARY_API_KEY)}, CLOUDINARY_API_SECRET={bool(CLOUDINARY_API_SECRET)}")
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