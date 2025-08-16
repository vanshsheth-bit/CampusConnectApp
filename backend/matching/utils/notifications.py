# matching/utils/notifications.py

import logging
import json
from notifications.models import Notification
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import Request

import os

logger = logging.getLogger(__name__)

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
    logger.debug("Looking for FCM service account file")
    logger.debug(f"FCM service account file exists: {os.path.exists(abs_path)}")
    credentials = service_account.Credentials.from_service_account_file(
        FCM_SERVICE_ACCOUNT_FILE,
        scopes=["https://www.googleapis.com/auth/firebase.messaging"]
    )
    auth_req = Request()
    credentials.refresh(auth_req)
    return credentials.token


def send_fcm_push_notification(token, title, body, data=None):
    """
    Send a push notification via Firebase Cloud Messaging (FCM) HTTP v1 API.
    Multi-device safe: if multiple tokens are provided (list or stringified list),
    send to each token and prune any UNREGISTERED tokens.
    Args:
        token (str or list): FCM device token, list of tokens, or JSON-stringified list
        title (str): Notification title
        body (str): Notification body
        data (dict, optional): Custom data payload
    Returns:
        dict: Aggregated results
    """
    # Ensure all data values are strings for FCM compliance
    if data:
        data = {k: str(v) for k, v in data.items()}

    # Normalize to a list of tokens
    tokens_list = []
    try:
        if isinstance(token, list):
            tokens_list = [t.strip() for t in token if isinstance(t, str) and t.strip()]
        elif isinstance(token, str):
            s = token.strip()
            if s.startswith('[') and s.endswith(']'):
                try:
                    parsed = json.loads(s)
                    if isinstance(parsed, list):
                        tokens_list = [t.strip() for t in parsed if isinstance(t, str) and t.strip()]
                except Exception:
                    if s:
                        tokens_list = [s]
            elif s:
                tokens_list = [s]
    except Exception:
        tokens_list = []

    # Guard
    if not tokens_list:
        logging.warning(f"[FCM][send_fcm_push_notification] Skipping send: no valid FCM token (received: {token})")
        return {"error": "No valid FCM token", "results": []}

    access_token = get_fcm_access_token()
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json; UTF-8",
    }

    aggregated = {"sent": 0, "results": []}
    for tok in tokens_list:
        message = {
            "message": {
                "token": tok,
                "notification": {"title": title, "body": body},
                "data": data or {},
            }
        }
        try:
            logging.info(f"[FCM][send_fcm_push_notification] Sending to token={tok} | payload={message}")
            response = requests.post(FCM_SEND_URL, headers=headers, data=json.dumps(message), timeout=5)
            logging.info(f"[FCM][send_fcm_push_notification] Response for token={tok}: {response.status_code} {response.text}")

            # If UNREGISTERED (often 404 in HTTP v1), prune this token
            if response.status_code == 404:
                try:
                    from users.models import CustomUser
                    owners = CustomUser.objects.filter(fcm_token__isnull=False)
                    for owner in owners:
                        try:
                            raw = owner.fcm_token
                            if isinstance(raw, str):
                                try:
                                    parsed = json.loads(raw)
                                    owner_tokens = parsed if isinstance(parsed, list) else [parsed]
                                except Exception:
                                    owner_tokens = [raw]
                            else:
                                owner_tokens = []
                            if tok in owner_tokens:
                                owner_tokens = [t for t in owner_tokens if t != tok]
                                owner.fcm_token = json.dumps(owner_tokens) if owner_tokens else None
                                owner.save(update_fields=['fcm_token'])
                                logger.info(f"[FCM][prune] Removed UNREGISTERED token for user_id={owner.id}")
                        except Exception as e:
                            logger.error(f"[FCM][prune] Error pruning token for user_id={getattr(owner, 'id', None)}: {e}
")
                except Exception as e:
                    logger.error(f"[FCM][prune] Error locating token owner: {e}")

            response.raise_for_status()
            result_json = {}
            try:
                result_json = response.json()
            except Exception:
                result_json = {"raw": response.text}
            aggregated["sent"] += 1
            aggregated["results"].append({"token": tok, "status": response.status_code, "response": result_json})
        except Exception as e:
            logging.error(f"[FCM][send_fcm_push_notification][Error] {str(e)} | token={tok}, title={title}, body={body}, data={data}")
            aggregated["results"].append({"token": tok, "error": str(e)})

    # Backward-compat: if only one token, try to return the single result value when available
    if len(tokens_list) == 1 and aggregated["results"]:
        single = aggregated["results"][0]
        return single.get("response", single)

    return aggregated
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


def notify_match(user, partner, match):
    """
    Send a match notification to `user` about `partner` and match object.
    """
    import logging
    from users.models import CustomUser
    from django.conf import settings
    from matching.utils.notifications import send_notification
    logger = logging.getLogger(__name__)
    def get_photo_url(u):
        if hasattr(u, 'profile_photo') and u.profile_photo:
            try:
                return u.profile_photo.url if hasattr(u.profile_photo, 'url') else ''
            except Exception as e:
                logger.error(f"[notify_match] Error getting photo URL for user {u.id}: {e}")
                return ''
        return ''
    try:
        logger.info(f"[notify_match] Preparing to notify user={user.id} about partner={partner.id}, match={match.id}")
        message = f"You matched with {partner.username} on CampusConnect!"
        send_notification(user, message)
        if getattr(user, 'fcm_token', None):
            logger.info(f"[notify_match] Sending FCM to user={user.id} token={user.fcm_token}")
            send_fcm_push_notification(
                user.fcm_token,
                "It's a Match!",
                message,
                data={
                    "type": "match",
                    "userId": str(partner.id),
                    "matchId": str(match.id),
                    "sender_username": partner.username,
                    "sender_photo": get_photo_url(partner),
                }
            )
        else:
            logger.warning(f"[notify_match] No FCM token for user {user.id}")
    except Exception as e:
        logger.error(f"[notify_match] Error sending match notification to user={getattr(user, 'id', None)}: {e}")

def notify_unlock(liker, revealer):
    """
    Send an unlock notification to the liker when revealer reveals their like.
    """
    import logging
    from users.models import CustomUser
    from matching.utils.notifications import send_notification
    logger = logging.getLogger(__name__)
    def get_photo_url(u):
        if hasattr(u, 'profile_photo') and u.profile_photo:
            try:
                return u.profile_photo.url if hasattr(u.profile_photo, 'url') else ''
            except Exception as e:
                logger.error(f"[notify_unlock] Error getting photo URL for user {u.id}: {e}")
                return ''
        return ''
    try:
        logger.info(f"[notify_unlock] Preparing to notify liker={liker.id} about revealer={revealer.id}")
        message = f"{revealer.username} just revealed your like!"
        send_notification(liker, message)
        if getattr(liker, 'fcm_token', None):
            logger.info(f"[notify_unlock] Sending FCM to liker={liker.id} token={liker.fcm_token}")
            send_fcm_push_notification(
                liker.fcm_token,
                "Your like was revealed!",
                message,
                data={
                    "type": "unlock",
                    "userId": str(revealer.id),
                    "sender_username": revealer.username,
                    "sender_photo": get_photo_url(revealer),
                }
            )
        else:
            logger.warning(f"[notify_unlock] No FCM token for liker {liker.id}")
    except Exception as e:
        logger.error(f"[notify_unlock] Error sending unlock notification to liker={getattr(liker, 'id', None)}: {e}")

def notify_hint_reveal(liker, revealer):
    """
    Send a hint reveal notification to the liker.
    """
    import logging
    from users.models import CustomUser
    from matching.utils.notifications import send_notification
    logger = logging.getLogger(__name__)
    def get_photo_url(u):
        if hasattr(u, 'profile_photo') and u.profile_photo:
            try:
                return u.profile_photo.url if hasattr(u.profile_photo, 'url') else ''
            except Exception as e:
                logger.error(f"[notify_hint_reveal] Error getting photo URL for user {u.id}: {e}")
                return ''
        return ''
    try:
        logger.info(f"[notify_hint_reveal] Preparing to notify liker={liker.id} about revealer={revealer.id}")
        message = f"{revealer.username} just revealed a hint about your like!"
        send_notification(liker, message)
        if getattr(liker, 'fcm_token', None):
            logger.info(f"[notify_hint_reveal] Sending FCM to liker={liker.id} token={liker.fcm_token}")
            send_fcm_push_notification(
                liker.fcm_token,
                "A hint was revealed!",
                message,
                data={
                    "type": "hint_reveal",
                    "userId": str(revealer.id),
                    "sender_username": revealer.username,
                    "sender_photo": get_photo_url(revealer),
                }
            )
        else:
            logger.warning(f"[notify_hint_reveal] No FCM token for liker {liker.id}")
    except Exception as e:
        logger.error(f"[notify_hint_reveal] Error sending hint reveal notification to liker={getattr(liker, 'id', None)}: {e}")

def notify_half_reveal(liker, revealer):
    """
    Send a half reveal notification to the liker.
    """
    def get_photo_url(u):
        if hasattr(u, 'profile_photo') and u.profile_photo:
            try:
                return u.profile_photo.url if hasattr(u.profile_photo, 'url') else ''
            except Exception as e:
                logger.error(f"[notify_half_reveal] Error getting photo URL for user {u.id}: {e}")
                return ''
        return ''
    try:
        logger.info(f"[notify_half_reveal] Preparing to notify liker={liker.id} about revealer={revealer.id}")
        message = f"{revealer.username} just performed a half reveal!"
        send_notification(liker, message)
        if getattr(liker, 'fcm_token', None):
            logger.info(f"[notify_half_reveal] Sending FCM to liker={liker.id} token={liker.fcm_token}")
            send_fcm_push_notification(
                liker.fcm_token,
                "A partial reveal occurred!",
                message,
                data={
                    "type": "half_reveal",
                    "userId": str(revealer.id),
                    "sender_username": revealer.username,
                    "sender_photo": get_photo_url(revealer),
                }
            )
        else:
            logger.warning(f"[notify_half_reveal] No FCM token for liker {liker.id}")
    except Exception as e:
        logger.error(f"[notify_half_reveal] Error sending half reveal notification to liker={getattr(liker, 'id', None)}: {e}")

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
