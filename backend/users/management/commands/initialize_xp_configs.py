from django.core.management.base import BaseCommand
from users.utils.xp_config import initialize_default_xp_configs

class Command(BaseCommand):
    help = 'Initialize default XP configurations'

    def handle(self, *args, **options):
        self.stdout.write('🔧 Initializing XP configurations...')
        
        try:
            initialize_default_xp_configs()
            self.stdout.write(
                self.style.SUCCESS('✅ XP configurations initialized successfully!')
            )
            
            # Show what was created
            from users.models import XPConfig
            configs = XPConfig.objects.all()
            self.stdout.write('\n📋 Current XP Configurations:')
            for config in configs:
                self.stdout.write(f'  • {config.key}: {config.value} XP')
                
        except Exception as e:
            self.stdout.write(
                self.style.ERROR(f'❌ Error initializing XP configurations: {e}')
            ) 