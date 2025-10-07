from django.apps import AppConfig


class UsersConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'users'

    def ready(self):
        """Run when Django apps are ready"""
        # Import signal handlers (safe; only registers receivers)
        # Avoids DB access at import time.
        from . import signals  # noqa: F401
