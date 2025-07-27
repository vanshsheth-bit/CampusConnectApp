from django.apps import AppConfig


class UsersConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'users'

    def ready(self):
        """Run when Django apps are ready"""
        # Removed database access during app initialization
        # College population is now handled by safe_migrate.py
        pass
