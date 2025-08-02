# matching/utils/notifications.py

import logging
from notifications.models import Notification
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
import requests
import json
from google.oauth2 import service_account
from google.auth.transport.requests import Request

import os

# Load from environment variables for security
FCM_SERVICE_ACCOUNT_FILE = os.environ.get('GOOGLE_APPLICATION_CREDENTIALS', 'firebase/your-service-account.json')
FCM_PROJECT_ID = os.environ.get('FIREBASE_PROJECT_ID', 'your-firebase-project-id')
FCM_SEND_URL = f'https://fcm.googleapis.com/v1/projects/{FCM_PROJECT_ID}/messages:send'

def get_fcm_access_token():
    credentials = service_account.Credentials.from_service_account_file(
        FCM_SERVICE_ACCOUNT_FILE,
        scopes=['https://www.googleapis.com/auth/firebase.messaging'],
    )
    auth_req = Request()
    credentials.refresh(auth_req)
    return credentials.token
def send_fcm_push_notification(token, title, body, data=None):
    """
    Send a push notification via Firebase Cloud Messaging (FCM) HTTP v1 API.
    Args:
        token (str): FCM device token
        title (str): Notification title
        body (str): Notification body
        data (dict, optional): Custom data payload
    Returns:
        dict: FCM response JSON
    """
    access_token = get_fcm_access_token()
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json; UTF-8",
    }
    message = {
        "message": {
            "token": token,
            "notification": {
                "title": title,
                "body": body,
            },
            "data": data or {},
        }
    }
    try:
        response = requests.post(FCM_SEND_URL, headers=headers, data=json.dumps(message), timeout=5)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        logging.error(f"[FCM Push Error] {str(e)}")
        return {"error": str(e)}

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
