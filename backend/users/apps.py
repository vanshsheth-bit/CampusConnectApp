from django.apps import AppConfig


class UsersConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'users'

    def ready(self):
        """Run when Django apps are ready"""
        import os
        if os.environ.get('RUN_MAIN') != 'true':
            self.populate_colleges_on_startup()
    
    def populate_colleges_on_startup(self):
        """Auto-populate colleges when service starts"""
        try:
            from .models import College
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
