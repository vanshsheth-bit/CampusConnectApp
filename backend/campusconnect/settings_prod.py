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

# Database - Require PostgreSQL via DATABASE_URL (no SQLite fallback in production)
DATABASE_URL = os.environ.get('DATABASE_URL')
if not DATABASE_URL:
    raise ImproperlyConfigured(
        "DATABASE_URL is not set. A production PostgreSQL database is required."
    )

try:
    import dj_database_url
except ImportError:
    raise ImproperlyConfigured(
        "dj-database-url must be installed in production to parse DATABASE_URL."
    )

DATABASES = {
    'default': dj_database_url.config(
        default=DATABASE_URL,
        conn_max_age=600,
        conn_health_checks=True,
        ssl_require=True,
    )
}

# Reduce Channels logging verbosity in production
logging.getLogger('channels').setLevel(logging.WARNING)
logging.getLogger('channels.layers').setLevel(logging.WARNING)
logger.info("Using PostgreSQL database")


# Channel layers - Force in-memory by default (safer single-instance), keep Redis only for Django cache
REDIS_URL = os.environ.get('REDIS_URL')
# Allow explicit opt-in to Redis channel layer by setting FORCE_INMEMORY_CHANNEL_LAYER=false
FORCE_INMEMORY_CHANNEL_LAYER = os.environ.get('FORCE_INMEMORY_CHANNEL_LAYER', 'true').lower() == 'true'
USE_REDIS_CHANNEL_LAYER = False

if FORCE_INMEMORY_CHANNEL_LAYER:
    logger.warning("FORCE_INMEMORY_CHANNEL_LAYER=true -> Using InMemoryChannelLayer for websockets. Scale-out across instances is disabled.")
else:
    if not REDIS_URL:
        logger.warning("REDIS_URL is not set. Falling back to InMemoryChannelLayer. WebSocket scale-out will be limited.")
    else:
        try:
            import redis
            # Validate connection at startup with short timeouts so boot is not blocked indefinitely
            r = redis.from_url(
                REDIS_URL,
                decode_responses=False,
                socket_connect_timeout=2,
                socket_timeout=2,
            )
            r.ping()
            USE_REDIS_CHANNEL_LAYER = True
            logger.info("Redis connection successful, using Redis for channels")
        except Exception as e:
            logger.warning(f"Redis not reachable at REDIS_URL. Falling back to InMemoryChannelLayer. Error: {e}")

# CRITICAL FIX: Optimize Redis Channel Layer
if USE_REDIS_CHANNEL_LAYER:
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels_redis.core.RedisChannelLayer',
            'CONFIG': {
                'hosts': [REDIS_URL],
                "capacity": 100,  # REDUCED from 1500 (prevent memory bloat)
                "expiry": 5,      # REDUCED from 10 (faster cleanup)
                "symmetric_encryption_keys": [SECRET_KEY],
                # CRITICAL: Add connection pooling
                "channel_capacity": {
                    "http.request": 200,
                    "http.response*": 10,
                    "websocket.send*": 20,  # Prioritize WebSocket
                },
                # Add timeout to prevent blocking
                "group_expiry": 3600,
            },
        },
    }
else:
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels.layers.InMemoryChannelLayer',
        },
    }

# Cache configuration for presence tracking (Redis with safe fallback)
if REDIS_URL:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': REDIS_URL,
        }
    }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'unique-snowflake',
        }
    }

# Static files
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

# --- Startup diagnostics: cache and channel layer ---
try:
    from django.core.cache import caches
    _default_cache = caches['default']
    _cache_backend = f"{_default_cache.__class__.__module__}.{_default_cache.__class__.__name__}"
    _channel_backend = CHANNEL_LAYERS.get('default', {}).get('BACKEND')
    _channel_hosts = CHANNEL_LAYERS.get('default', {}).get('CONFIG', {}).get('hosts')
    # probe cache
    _default_cache.set('startup_probe', 'ok', 60)
    _probe_value = _default_cache.get('startup_probe')
    logger.warning(f"[Startup] Cache backend: {_cache_backend}")
    logger.warning(f"[Startup] Channel layer: {_channel_backend} hosts={_channel_hosts}")
    logger.warning(f"[Startup] Cache probe value: {_probe_value}")
except Exception as _e:
    logger.warning(f"[Startup] Diagnostics failed: {_e}")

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
            'level': 'WARNING',
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
        },
    },
    'root': {
        'handlers': ['console'],
        'level': 'WARNING',
    },
}

# Email settings for production (Brevo/Sendinblue via Anymail)
# Ensure anymail is installed and present in INSTALLED_APPS
if 'anymail' not in INSTALLED_APPS:
    INSTALLED_APPS.insert(0, 'anymail')

EMAIL_BACKEND = 'anymail.backends.sendinblue.EmailBackend'
ANYMAIL = {
    'SENDINBLUE_API_KEY': os.environ.get('SENDINBLUE_API_KEY', ''),
}
# Update sender branding; change when you finalize domain/email
DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', 'noreply@Flingle.app')
SERVER_EMAIL = DEFAULT_FROM_EMAIL

# Keep a short timeout as a safety net (used by SMTP backends; harmless with Anymail)
EMAIL_TIMEOUT = 5

# Fallback to console if API key missing
if not ANYMAIL['SENDINBLUE_API_KEY']:
    logger.warning('SENDINBLUE_API_KEY missing; using console email backend')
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

# settings_prod.py
ALLOWED_COLLEGE_DOMAINS = [
    'du.ac.in', 'iitb.ac.in', 'vjti.ac.in', 'sakec.ac.in',
    'dtu.ac.in', 'iiitd.ac.in', 'sjec.ac.in', 'mit.edu',
    'ucla.edu','somaiya.edu',
]
TRUSTED_EMAIL_DOMAINS = ['vjti.ac.in', 'somaiya.edu', 'sakec.ac.in']
# Auto-added for dynamic domain trust threshold
DOMAIN_TRUST_THRESHOLD = 3

