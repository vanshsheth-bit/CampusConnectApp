"""
ASGI config for campusconnect project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.2/howto/deployment/asgi/
"""

import os
import django
from channels.routing import ProtocolTypeRouter, URLRouter
#from channels.auth import AuthMiddlewareStack
from django.core.asgi import get_asgi_application


# Set the Django settings module
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')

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