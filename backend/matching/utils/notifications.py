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
FCM_SERVICE_ACCOUNT_FILE = os.environ['GOOGLE_APPLICATION_CREDENTIALS']
FCM_PROJECT_ID = os.environ.get('FIREBASE_PROJECT_ID', 'your-firebase-project-id')
FCM_SEND_URL = f'https://fcm.googleapis.com/v1/projects/{FCM_PROJECT_ID}/messages:send'

def get_fcm_access_token():
    """
    Returns a valid access token for FCM HTTP v1 API using service account credentials.
    """
    import os
    abs_path = os.path.abspath(FCM_SERVICE_ACCOUNT_FILE)
    print(f"[DEBUG] Looking for FCM service account at: {abs_path}")
    print(f"[DEBUG] File exists: {os.path.exists(abs_path)}")
    credentials = service_account.Credentials.from_service_account_file(
        FCM_SERVICE_ACCOUNT_FILE,
        scopes=["https://www.googleapis.com/auth/firebase.messaging"]
    )
    auth_req = Request()
    credentials.refresh(auth_req)
    return credentials.token

import json

def send_fcm_push_notification(token, title, body, data=None):
    """
    Send a push notification via Firebase Cloud Messaging (FCM) HTTP v1 API.
    Args:
        token (str or list): FCM device token or list of tokens (should be string)
        title (str): Notification title
        body (str): Notification body
        data (dict, optional): Custom data payload
    Returns:
        dict: FCM response JSON
    """
    # Ensure all data values are strings for FCM compliance
    if data:
        data = {k: str(v) for k, v in data.items()}
    # --- FIX: Always use a single string token ---
    if isinstance(token, list):
        if len(token) > 0:
            token = token[0]
        else:
            raise ValueError("No FCM token provided.")
    if isinstance(token, str) and token.startswith('[') and token.endswith(']'):
        # Try to parse stringified list
        import json
        try:
            parsed = json.loads(token)
            if isinstance(parsed, list) and len(parsed) > 0:
                token = parsed[0]
        except Exception:
            pass
    logging.info(f"[FCM][send_fcm_push_notification] Called with token={token}, title={title}, body={body}, data={data}")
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
        logging.info(f"[FCM][send_fcm_push_notification] Sending request to FCM: url={FCM_SEND_URL}, headers={headers}, payload={message}")
        response = requests.post(FCM_SEND_URL, headers=headers, data=json.dumps(message), timeout=5)
        logging.info(f"[FCM][send_fcm_push_notification] FCM response status: {response.status_code}, body: {response.text}")
        response.raise_for_status()
        result = response.json()
        logging.info(f"[FCM][send_fcm_push_notification] FCM response JSON: {result}")
        return result
    except Exception as e:
        logging.error(f"[FCM][send_fcm_push_notification][Error] {str(e)} | token={token}, title={title}, body={body}, data={data}")
        return {"error": str(e)}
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
    # Ensure all data values are strings for FCM compliance
    if data:
        data = {k: str(v) for k, v in data.items()}
    logging.info(f"[FCM][send_fcm_push_notification] Called with token={token}, title={title}, body={body}, data={data}")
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
        logging.info(f"[FCM][send_fcm_push_notification] Sending request to FCM: url={FCM_SEND_URL}, headers={headers}, payload={message}")
        response = requests.post(FCM_SEND_URL, headers=headers, data=json.dumps(message), timeout=5)
        logging.info(f"[FCM][send_fcm_push_notification] FCM response status: {response.status_code}, body: {response.text}")
        response.raise_for_status()
        result = response.json()
        logging.info(f"[FCM][send_fcm_push_notification] FCM response JSON: {result}")
        return result
    except Exception as e:
        logging.error(f"[FCM][send_fcm_push_notification][Error] {str(e)} | token={token}, title={title}, body={body}, data={data}")
        return {"error": str(e)}

def send_notification(user, message):
    try:
        logging.info(f"[Notification][send_notification] Saving notification for user={user.id if user else None}, message={message}")
        # Save the notification in DB
        Notification.objects.create(user=user, message=message)

        # Send via WebSocket
        if user and user.is_authenticated:
            group_name = f"user_{user.id}"
            channel_layer = get_channel_layer()
            logging.info(f"[Notification][send_notification] Sending WebSocket notification to group={group_name}, message={message}")
            async_to_sync(channel_layer.group_send)(
                group_name,
                {
                    'type': 'notification_message',
                    'message': message
                }
            )
        else:
            logging.warning(f"[Notification][send_notification] User not authenticated or missing: user={user}")
    except Exception as e:
        logging.error(f"[Notification][send_notification][Error] {str(e)} | user={user}, message={message}")
