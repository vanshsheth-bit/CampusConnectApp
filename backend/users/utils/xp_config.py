from users.models import XPConfig

def get_xp_value(key, default=None):
    try:
        return XPConfig.objects.get(key=key).value
    except XPConfig.DoesNotExist:
        return default

def initialize_default_xp_configs():
    """
    Initialize default XP configurations if they don't exist
    """
    default_configs = {
        'xp_hint_reveal': 50,
        'xp_half_reveal': 100,
        'xp_full_reveal': 200,
        'xp_swipe_boost': 25,
        'xp_boost_profile': 75,  # Cost to boost profile for 1 hour
        'xp_who_liked_reveal': 50,  # New: Cost to reveal who liked you
        'xp_watch_ad': 1,  # XP awarded for watching a rewarded ad (admin configurable)
    }
    
    for key, value in default_configs.items():
        XPConfig.objects.get_or_create(key=key, defaults={'value': value}) 