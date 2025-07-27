#!/usr/bin/env python
"""
Quick fix for missing xp_boost_profile configuration
"""

import os
import django

# Set up Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import XPConfig

def fix_xp_boost_profile():
    """Add the missing xp_boost_profile configuration"""
    try:
        # Check if it already exists
        config, created = XPConfig.objects.get_or_create(
            key='xp_boost_profile',
            defaults={'value': 75}
        )
        
        if created:
            print("✅ Created xp_boost_profile configuration with value: 75")
        else:
            print(f"✅ xp_boost_profile configuration already exists with value: {config.value}")
            
        # Also ensure other configs exist
        configs_to_check = {
            'xp_hint_reveal': 50,
            'xp_half_reveal': 100,
            'xp_full_reveal': 200,
            'xp_swipe_boost': 25,
            'xp_who_liked_reveal': 50,
        }
        
        for key, value in configs_to_check.items():
            config, created = XPConfig.objects.get_or_create(
                key=key,
                defaults={'value': value}
            )
            if created:
                print(f"✅ Created {key} configuration with value: {value}")
        
        print("\n📋 All XP Configurations:")
        all_configs = XPConfig.objects.all()
        for config in all_configs:
            print(f"  • {config.key}: {config.value} XP")
            
    except Exception as e:
        print(f"❌ Error: {e}")

if __name__ == "__main__":
    fix_xp_boost_profile() 