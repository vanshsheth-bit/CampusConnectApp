from django.apps import AppConfig


class UsersConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'users'

    def ready(self):
        """Run when Django apps are ready"""
        # Import signal handlers (safe, no DB queries at import time)
        try:
            import users.signals  # noqa: F401
        except Exception:
            # Keep startup resilient
            pass
