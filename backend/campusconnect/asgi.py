"""
ASGI config for campusconnect project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.2/howto/deployment/asgi/
"""

import os
import django
from channels.routing import ProtocolTypeRouter, URLRouter
from django.core.asgi import get_asgi_application
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Set the Django settings module - use production settings for ASGI
# Use Supabase settings if DATABASE_URL is set, otherwise use production settings
if os.environ.get('DATABASE_URL'):
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_supabase')
else:
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')

# Initialize Django BEFORE importing other modules
django.setup()

import notifications.routing
from users.middleware.token_auth_middleware import TokenAuthMiddleware

# Now import Django Channels components
application = ProtocolTypeRouter({
    "http": get_asgi_application(),
    "websocket": TokenAuthMiddleware(
        URLRouter(
            notifications.routing.websocket_urlpatterns
        )
    ),
})