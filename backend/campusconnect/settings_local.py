# Import all settings from base settings
from .settings import *

# Load environment variables from .env file
from dotenv import load_dotenv
load_dotenv()

# === PRODUCTION EMAIL CONFIGURATION ===
# Email: Production SMTP Configuration
EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = os.environ.get('DJANGO_EMAIL_HOST', 'smtp.gmail.com')
EMAIL_PORT = int(os.environ.get('DJANGO_EMAIL_PORT', 587))
EMAIL_HOST_USER = os.environ.get('DJANGO_EMAIL_USER', 'campusconnect200528@gmail.com')
EMAIL_HOST_PASSWORD = os.environ.get('DJANGO_EMAIL_PASSWORD', '')
EMAIL_USE_TLS = True
DEFAULT_FROM_EMAIL = EMAIL_HOST_USER

# === DEVELOPMENT SETTINGS (keep everything working) ===
DEBUG = True
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "192.168.1.16"]

# Keep CORS settings for development
CORS_ALLOW_ALL_ORIGINS = False

# Keep development database
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

# Keep development channel layers
CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels.layers.InMemoryChannelLayer'
    }
}

# Keep media files working
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

# Keep static files working
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles' 