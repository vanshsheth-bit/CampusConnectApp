# matching/utils/notifications.py

import logging
from notifications.models import Notification
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

def send_notification(user, message):
    try:
        # Save the notification in DB
        Notification.objects.create(user=user, message=message)

        # Send via WebSocket
        if user and user.is_authenticated:
            group_name = f"user_{user.id}"
            channel_layer = get_channel_layer()
            async_to_sync(channel_layer.group_send)(
                group_name,
                {
                    'type': 'notification_message',
                    'message': message
                }
            )
    except Exception as e:
        logging.error(f"[Notification Error] {str(e)}")
