from django.db.models.signals import post_save
from django.dispatch import receiver
from .models import WhoLikedYou, Match, UnlockHint
from users.models import CustomUser
from notifications.consumers import send_expo_push_notification
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.utils import timezone

# Helper: Send WebSocket badge update
 def send_ws_badge_update(user_id, message):
    channel_layer = get_channel_layer()
    async_to_sync(channel_layer.group_send)(
        f'user_{user_id}',
        {
            'type': 'notify',
            'message': message,
            'timestamp': timezone.now().isoformat(),
        }
    )

# Like notification
@receiver(post_save, sender=WhoLikedYou)
def send_like_notification(sender, instance, created, **kwargs):
    if created:
        liked_user = instance.liked_user
        liker = instance.liker
        # Push notification to liked_user
        if liked_user.expo_push_token:
            send_expo_push_notification(
                liked_user.expo_push_token,
                title="Someone liked you!",
                body=f"You have a new like!",
                data={"type": "like", "liker_id": liker.id}
            )
        send_ws_badge_update(liked_user.id, "You have a new like!")

# Match notification (on creation)
@receiver(post_save, sender=Match)
def send_match_notification(sender, instance, created, **kwargs):
    if created:
        # Notify both users of a new match
        for user in [instance.user1, instance.user2]:
            if user.expo_push_token:
                send_expo_push_notification(
                    user.expo_push_token,
                    title="It's a Match!",
                    body=f"You matched with {instance.user1.username if user == instance.user2 else instance.user2.username}!",
                    data={"type": "match", "match_id": instance.id}
                )
            send_ws_badge_update(user.id, "You have a new match!")

# Hint/Reveal notification
@receiver(post_save, sender=UnlockHint)
def send_hint_reveal_notification(sender, instance, created, **kwargs):
    if created:
        unlocked = instance.unlocked
        unlocker = instance.unlocker
        if unlocked.expo_push_token:
            send_expo_push_notification(
                unlocked.expo_push_token,
                title="Hint revealed!",
                body=f"Someone revealed a hint about you!",
                data={"type": "hint_reveal", "unlocker_id": unlocker.id}
            )
        send_ws_badge_update(unlocked.id, "A hint was revealed!")
