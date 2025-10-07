from channels.generic.websocket import AsyncWebsocketConsumer
import json
from matching.models import Match
from users.models import CustomUser
from channels.db import database_sync_to_async
import asyncio
import logging
import time
from datetime import datetime, timezone
from chat.cache import push_message_to_cache, push_message_to_cache_async, increment_unread, clear_unread

# Set up logging
logger = logging.getLogger(__name__)

# Expo push notification logic removed. Use FCM logic in matching.utils.notifications.send_fcm_push_notification instead.

# Per-connection rate limiter
class RateLimiter:
    def __init__(self):
        self.timestamps = {}

    def check(self, key: str, limit: int, window: int = 60) -> bool:
        now = time.time()
        if key not in self.timestamps:
            self.timestamps[key] = []
        # prune
        self.timestamps[key] = [t for t in self.timestamps[key] if now - t < window]
        if len(self.timestamps[key]) >= limit:
            return False
        self.timestamps[key].append(now)
        return True

class NotificationConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        user = self.scope["user"]
        logger.debug(f"[NotificationConsumer][connect] User authenticated: {user.is_authenticated}, user_id={getattr(user, 'id', None)}")

        if user.is_authenticated:
            self.group_name = f"user_{user.id}"
            logger.debug(f"[NotificationConsumer][connect] Adding channel to group: {self.group_name}, channel_name={self.channel_name}")
            await self.channel_layer.group_add(
                self.group_name,
                self.channel_name
            )
            logger.debug(f"[NotificationConsumer][connect] Successfully connected user {user.id} to group {self.group_name}")
            await self.accept()
            logger.debug(f"NotificationConsumer: User {user.id} connected")
        else:
            logger.warning("[NotificationConsumer][connect] User not authenticated, closing connection")
            await self.close()

    async def disconnect(self, close_code):
        user = self.scope["user"]
        logger.debug(f"[NotificationConsumer][disconnect] Disconnecting user_id={getattr(user, 'id', None)}, close_code={close_code}")
        if user.is_authenticated and hasattr(self, 'group_name'):
            logger.debug(f"[NotificationConsumer][disconnect] Removing channel from group: {self.group_name}, channel_name={self.channel_name}")
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name
            )
            logger.debug(f"NotificationConsumer: User {user.id} disconnected")

    async def notification_message(self, event):
        message = event["message"]
        logger.debug(f"[NotificationConsumer][notification_message] WebSocket received message: {message}")
        await self.send(text_data=json.dumps({
            "type": "notification",
            "message": message
        }))

    async def chat_message(self, event):
        """Forward chat_message events to notifications WS clients so the app can update badges/list instantly."""
        try:
            payload = event.get("message")
            logger.debug(f"[NotificationConsumer][chat_message] Forwarding chat message: {payload}")
            await self.send(text_data=json.dumps({
                "type": "chat_message",
                **({"match_id": payload.get("match_id")} if isinstance(payload, dict) else {}),
                "message": payload,
            }))
        except Exception as _e:
            logger.warning(f"[NotificationConsumer][chat_message] Failed to forward: {_e}")

class ChatConsumer(AsyncWebsocketConsumer):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.rate_limiter = RateLimiter()
        self.typing_task = None
        self.last_typing_time = 0

    async def connect(self):
        self.match_id = self.scope['url_route']['kwargs']['match_id']
        self.room_group_name = f'chat_{self.match_id}'
        self.presence_group = f'presence_{self.match_id}'
        user = self.scope["user"]

        logger.debug(f"WS connect: user={user} (id={getattr(user, 'id', None)}) match_id={self.match_id}")

        if not user.is_authenticated:
            logger.warning("WS connect: user not authenticated, closing")
            await self.close(code=4001)
            return

        try:
            match = await database_sync_to_async(Match.objects.get)(id=self.match_id, is_unlocked=True)
            logger.debug(f"WS connect: match found: id={match.id}, user1_id={match.user1_id}, user2_id={match.user2_id}, is_unlocked={match.is_unlocked}")

            if user.id == match.user1_id:
                chat_partner_id = match.user2_id
            elif user.id == match.user2_id:
                chat_partner_id = match.user1_id
            else:
                logger.warning("WS connect: user not in match, closing")
                await self.close(code=4003)
                return

            self.chat_partner_id = chat_partner_id
            self.user_id = user.id

        except Match.DoesNotExist:
            logger.warning(f"WS connect: match with id={self.match_id} and is_unlocked=True does not exist, closing")
            await self.close(code=4004)
            return

        # Log channel layer backend for diagnostics
        try:
            from channels.layers import get_channel_layer
            _layer = get_channel_layer()
            logger.debug(f"[WS][Diagnostics] Channel layer backend: {type(_layer).__module__}.{type(_layer).__name__}")
        except Exception as _e:
            logger.warning(f"[WS][Diagnostics] Could not inspect channel layer: {_e}")

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)

        # Presence: Mark user as online in cache for this chat
        await self.set_user_online(True)

        # Notify other users in the chat that this user is online
        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'user_status',
                'user_id': user.id,
                'status': 'online'
            }
        )

        await self.accept()

        # Send connection confirmation
        await self.send(text_data=json.dumps({
            'type': 'connected',
            'user_id': self.user_id,
            'match_id': self.match_id
        }))

        # Immediately mark incoming messages as read upon opening the chat
        try:
            await self.mark_messages_as_read()
        except Exception as _e:
            logger.warning(f"[WS][connect] mark_messages_as_read on connect failed: {_e}")

    async def disconnect(self, close_code):
        logger.info(f"Disconnect: user_id={getattr(self, 'user_id', None)} match_id={getattr(self, 'match_id', None)} code={close_code}")

        # Cancel typing clear task
        if self.typing_task:
            try:
                self.typing_task.cancel()
            except Exception:
                pass

        # Presence: Mark user as offline and notify
        if hasattr(self, 'user_id'):
            try:
                await self.set_user_online(False)
                if hasattr(self, 'room_group_name'):
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            'type': 'user_status',
                            'user_id': self.user_id,
                            'status': 'offline'
                        }
                    )
            except Exception as e:
                logger.warning(f"Error updating presence on disconnect: {e}")

        if hasattr(self, 'room_group_name'):
            await self.channel_layer.group_discard(self.room_group_name, self.channel_name)

    async def receive(self, text_data):
        import time
        t_start = time.time()
        logger.debug(f"[TIMING][T+0.000] receive() started, data: {text_data[:100]}")
        try:
            user = self.scope["user"]
            data = json.loads(text_data)
            t_parse = time.time()
            logger.debug(f"[TIMING][T+{(t_parse-t_start):.3f}] JSON parsed")
            logger.debug(f"[Channels] receive: user={user} id={getattr(user, 'id', None)} data={data}")
            message_type = data.get('type', 'message')
            temp_id = data.get('temp_id') if isinstance(data, dict) else None
            self._last_temp_id = temp_id

            if message_type == 'typing':
                # more lenient typing limit
                if not self.rate_limiter.check(f"{user.id}_typing", 120):
                    return
                await self.handle_typing(data.get('is_typing', True))
                return

            if message_type == 'read':
                await self.mark_messages_as_read()
                return

            if message_type == 'ping':
                # Debounced presence TTL refresh
                now = time.time()
                if not hasattr(self, '_last_presence_refresh'):
                    self._last_presence_refresh = 0
                if now - self._last_presence_refresh > 25:
                    try:
                        await self.set_user_online(True)
                        self._last_presence_refresh = now
                    except Exception as _e:
                        logger.warning(f"[Presence] Failed to refresh TTL: {_e}")
                await self.send(text_data=json.dumps({'type': 'pong'}))
                return

            if message_type == 'check_presence':
                try:
                    partner_online = await self.is_user_online(self.chat_partner_id)
                    await self.send(text_data=json.dumps({
                        'type': 'user_status',
                        'user_id': self.chat_partner_id,
                        'status': 'online' if partner_online else 'offline'
                    }))
                except Exception as _e:
                    logger.warning(f"[Presence] check_presence failed: {_e}")
                return

            # Handle chat message
            if data.get('message'):
                t_before_ratelimit = time.time()
                logger.debug(f"[TIMING][T+{(t_before_ratelimit-t_start):.3f}] About to check rate limit")
                if not self.rate_limiter.check(f"{user.id}_messages", 30):
                    logger.warning(f"[TIMING][T+{(time.time()-t_start):.3f}] RATE LIMITED user {user.id}")
                    await self.send(text_data=json.dumps({
                        'type': 'error',
                        'message': 'Rate limit exceeded. Please wait before sending more messages.'
                    }))
                    return
                t_after_ratelimit = time.time()
                logger.debug(f"[TIMING][T+{(t_after_ratelimit-t_start):.3f}] Rate limit passed")
                await self.handle_chat_message(data['message'], temp_id)
                t_end = time.time()
                logger.debug(f"[TIMING][T+{(t_end-t_start):.3f}] receive() completed")
        except json.JSONDecodeError:
            await self.send(text_data=json.dumps({'type': 'error', 'message': 'Invalid message format'}))
        except Exception as e:
            logger.error(f"[WebSocket] Error in receive: {e}")
            await self.send(text_data=json.dumps({'type': 'error', 'message': 'Internal error processing message'}))

    async def handle_chat_message(self, message_text, temp_id=None):
        """Handle incoming chat message with optimistic broadcast and async DB write"""
        import time
        t0 = time.time()
        logger.info(f"[MSG_TIMING][T+0.000] handle_chat_message started, temp_id={temp_id}")
        user = self.scope["user"]
        # Cancel any pending typing clear task immediately and broadcast typing=false
        if self.typing_task:
            try:
                self.typing_task.cancel()
            except Exception:
                pass
            self.typing_task = None
        t1 = time.time()
        logger.info(f"[MSG_TIMING][T+{(t1-t0):.3f}] Typing task cancelled")
        try:
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'typing_indicator',
                    'user_id': self.user_id,
                    'is_typing': False
                }
            )
            t2 = time.time()
            logger.info(f"[MSG_TIMING][T+{(t2-t0):.3f}] Typing=false broadcasted")
        except Exception:
            pass

        try:
            # Ensure match exists and unlocked (lightweight guard)
            @database_sync_to_async
            def fetch_match():
                return Match.objects.get(id=self.match_id)

            match = await fetch_match()
            if not match.is_unlocked:
                logger.warning(f"[WebSocket] Match {match.id} is not unlocked")
                await self.send(text_data=json.dumps({
                    'type': 'error',
                    'message': 'Match is not unlocked. Please unlock the match first.'
                }))
                return

            # Build optimistic message
            optimistic_msg = {
                'id': temp_id or f'opt-{int(time.time()*1000)}',
                'sender': self.user_id,
                'receiver': self.chat_partner_id,
                'message': message_text,
                # Standardize to UTC with 'Z'
                'timestamp': datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z'),
                'status': 'sending',
                'match_id': self.match_id,
                '_isOptimistic': True
            }

            t_b0 = time.time()
            logger.info(f"[MSG_TIMING][T+{(t_b0-t0):.3f}] Broadcasting optimistic message")
            # Broadcast optimistic to chat group
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat_message',
                    'message': optimistic_msg,
                    'temp_id': temp_id,
                    'sender_id': self.user_id
                }
            )
            t_b1 = time.time()
            logger.info(f"[MSG_TIMING][T+{(t_b1-t0):.3f}] Broadcast completed (took {(t_b1-t_b0):.3f}s)")

            # Also notify per-user notification groups for instant chat list updates
            try:
                await self.channel_layer.group_send(
                    f'user_{self.chat_partner_id}',
                    {'type': 'chat_message', 'message': optimistic_msg}
                )
                await self.channel_layer.group_send(
                    f'user_{self.user_id}',
                    {'type': 'chat_message', 'message': optimistic_msg}
                )
            except Exception as _e:
                logger.warning(f"[MSG_TIMING] Failed to send optimistic to user groups: {_e}")

            # Do NOT cache optimistic messages. They are transient and will be
            # replaced by the real saved message shortly. Caching them caused
            # duplicates in history (optimistic + real) when the chat screen
            # is reopened and history is served from Redis.
            # Keeping this intentionally disabled to avoid duplicate entries.
            # try:
            #     await push_message_to_cache_async(int(self.match_id), optimistic_msg)
            # except Exception as _e:
            #     logger.warning(f"[Cache] push failed: {_e}")

            # Fire-and-forget DB save and real broadcast
            asyncio.create_task(self._save_message_async(message_text, temp_id, optimistic_msg))

        except Match.DoesNotExist:
            logger.error(f"[WebSocket] Match {self.match_id} not found")
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': 'Match not found.'
            }))
        except CustomUser.DoesNotExist:
            logger.error(f"[WebSocket] Receiver {self.chat_partner_id} not found")
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': 'Receiver not found.'
            }))
        except Exception as e:
            logger.error(f"[WebSocket] Error handling chat message: {e}")
            logger.error(f"[WebSocket] Error type: {type(e)}")
            import traceback
            logger.error(f"[WebSocket] Traceback: {traceback.format_exc()}")
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': f'Failed to send message: {str(e)}'
            }))

    async def _save_message_async(self, message_text, temp_id, optimistic_msg):
        """Background task to save message, then broadcast real message update"""
        try:
            @database_sync_to_async
            def save_to_db(user_id, partner_id, match_id, msg_text):
                from matching.models import ChatMessage
                from users.models import CustomUser
                sender = CustomUser.objects.get(id=user_id)
                receiver = CustomUser.objects.get(id=partner_id)
                return ChatMessage.objects.create(
                    sender=sender,
                    receiver=receiver,
                    message=msg_text,
                    match_id=match_id,
                    status='sent'
                )

            saved_msg = await save_to_db(self.user_id, self.chat_partner_id, self.match_id, message_text)

            real_msg = {
                **optimistic_msg,
                'id': saved_msg.id,
                'status': 'sent',
                '_isOptimistic': False,
                # Force UTC with 'Z' for consistency with optimistic
                'timestamp': saved_msg.timestamp.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z'),
            }

            # Update cache with real message (non-blocking)
            try:
                await push_message_to_cache_async(int(self.match_id), real_msg)
            except Exception as _e:
                logger.warning(f"[Cache] push_message_to_cache failed for real msg: {_e}")

            # Increment unread for receiver
            try:
                increment_unread(int(self.chat_partner_id), int(self.match_id), 1)
            except Exception as _e:
                logger.warning(f"[Cache] increment_unread failed: {_e}")

            # Broadcast update to chat group so clients can replace optimistic with real
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'message_update',
                    'message': real_msg,
                    'temp_id': temp_id,
                }
            )

            # Notify per-user groups with real message (keeps lists in sync)
            try:
                await self.channel_layer.group_send(
                    f'user_{self.chat_partner_id}',
                    {'type': 'chat_message', 'message': real_msg}
                )
                await self.channel_layer.group_send(
                    f'user_{self.user_id}',
                    {'type': 'chat_message', 'message': real_msg}
                )
            except Exception as _e:
                logger.warning(f"[UserGroup] Failed to send real message to user groups: {_e}")

            # Push notification if receiver offline
            try:
                partner_online = await self.is_user_online(self.chat_partner_id)
            except Exception:
                partner_online = False
            if not partner_online:
                try:
                    await self.send_push_notification(saved_msg)
                except Exception as _e:
                    logger.warning(f"[Push] Failed to send push: {_e}")
            else:
                # Receiver is online: emit delivered status immediately
                try:
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            'type': 'status_update',
                            'message_id': saved_msg.id,
                            'status': 'delivered'
                        }
                    )
                except Exception as _e:
                    logger.warning(f"[Status] Failed to broadcast delivered: {_e}")

        except Exception as e:
            logger.error(f"[DB] Async save failed: {e}")

    async def mark_messages_as_read(self):
        """Mark messages as read"""
        user = self.scope["user"]
        
        try:
            from matching.models import ChatMessage
            
            # Mark all unseen messages from chat partner to user as read
            logger.debug(f"[mark_messages_as_read] user={user.id}, chat_partner_id={self.chat_partner_id}, match_id={self.match_id}")
            updated = await database_sync_to_async(ChatMessage.objects.filter(
                sender_id=self.chat_partner_id,
                receiver=user,
                match_id=self.match_id,
                is_read=False
            ).update)(is_read=True, status='read')
            if updated > 0:
                logger.info(f"[mark_messages_as_read] Marked {updated} messages as read for user={user.id} in match_id={self.match_id}")
            else:
                logger.debug(f"[mark_messages_as_read] Marked {updated} messages as read for user={user.id} in match_id={self.match_id}")
            
            # Get all messages that were just marked as read
            read_messages = await database_sync_to_async(list)(ChatMessage.objects.filter(
                sender_id=self.chat_partner_id,
                receiver=user,
                match_id=self.match_id,
                status='read'
            ).order_by('-timestamp')[:10])  # Limit to recent messages
            logger.debug(f"[mark_messages_as_read] Most recent read messages: {[msg.id for msg in read_messages]}")
            
            # Broadcast read status updates
            for msg in read_messages:
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        'type': 'status_update',
                        'message_id': msg.id,
                        'status': 'read',
                        'read_by': self.user_id
                    }
                )
            # Clear unread counter for this user and match in Redis
            try:
                clear_unread(int(self.user_id), int(self.match_id))
            except Exception as _e:
                logger.warning(f"[Cache] clear_unread failed: {_e}")
                
        except Exception as e:
            logger.error(f"Error marking messages as read: {e}")

    async def send_push_notification(self, message):
        """Send push notification to offline user (FCM only)"""
        try:
            from matching.utils.notifications import send_fcm_push_notification
            chat_partner = await database_sync_to_async(CustomUser.objects.get)(id=self.chat_partner_id)
            tokens = []
            if chat_partner.fcm_token:
                import json
                try:
                    tokens = json.loads(chat_partner.fcm_token)
                    if isinstance(tokens, str):
                        tokens = [tokens]
                except Exception:
                    tokens = [chat_partner.fcm_token]
            if tokens:
                sender_name = message.sender.username
                notification_title = f"New message from {sender_name}"
                notification_body = message.message[:100] + "..." if len(message.message) > 100 else message.message
                # Build absolute photo URL for rich notifications
                try:
                    from django.conf import settings
                    base = getattr(settings, 'SITE_URL', 'https://campusconnect-backend-366k.onrender.com')
                    raw_photo = str(message.sender.profile_photo.url) if message.sender.profile_photo else ''
                    sender_photo_abs = raw_photo if (raw_photo.startswith('http://') or raw_photo.startswith('https://')) else (f"{base}{raw_photo}" if raw_photo else '')
                except Exception:
                    sender_photo_abs = str(message.sender.profile_photo.url) if message.sender.profile_photo else ''
                # IMPORTANT: Always identify the chat partner for the receiver's device as the sender
                # Align with REST SendMessageView payload which uses camelCase keys
                data = {
                    'type': 'chat_message',
                    # Provide both casings for compatibility with various clients
                    'matchId': str(self.match_id),
                    'match_id': str(self.match_id),
                    # Identify the OTHER user (the sender) as userId/user_id so clients never resolve self
                    'userId': str(message.sender.id),
                    'user_id': str(message.sender.id),
                    # Keep explicit sender_id for redundancy
                    'sender_id': str(message.sender.id),
                    'sender_username': sender_name,
                    'body': notification_body,
                    'sender_photo': sender_photo_abs
                }
                for token in tokens:
                    send_fcm_push_notification(token, notification_title, notification_body, data)
        except Exception as e:
            logger.error(f"Error sending push notification: {e}")

    async def chat_message(self, event):
        """Handle chat message broadcast and forward to all (sender included). Client dedupes via temp_id."""
        import time
        t_received = time.time()
        logger.debug(f"[BROADCAST_TIMING][{t_received}] chat_message() handler called for user {getattr(self, 'user_id', None)}")
        logger.debug(f"[BROADCAST_TIMING] Message ID: {event.get('message', {}).get('id')}, temp_id: {event.get('temp_id')}")
        await self.send(text_data=json.dumps({
            'type': 'chat_message',
            'message': event['message'],
            'temp_id': event.get('temp_id')
        }))
        t_sent = time.time()
        logger.debug(f"[BROADCAST_TIMING][{t_sent}] chat_message() sent to websocket (took {(t_sent-t_received):.3f}s)")

    async def typing_indicator(self, event):
        """Handle typing indicator; do not echo to typer"""
        if event.get('user_id') != getattr(self, 'user_id', None):
            await self.send(text_data=json.dumps({
                'type': 'typing',
                'user_id': event['user_id'],
                'is_typing': event['is_typing']
            }))

    async def message_update(self, event):
        """Forward real message update so client can replace optimistic message by temp_id"""
        try:
            await self.send(text_data=json.dumps({
                'type': 'message_ack',
                'temp_id': event.get('temp_id'),
                'message': event.get('message')
            }))
        except Exception as _e:
            logger.warning(f"[WebSocket] Failed to send message_update: {_e}")

    async def status_update(self, event):
        """Handle message status update"""
        await self.send(text_data=json.dumps({
            'type': 'status_update',
            'message_id': event['message_id'],
            'status': event['status']
        }))

    async def user_status(self, event):
        """Handle user online/offline status; do not echo own status"""
        if event.get('user_id') != getattr(self, 'user_id', None):
            await self.send(text_data=json.dumps({
                'type': 'user_status',
                'user_id': event['user_id'],
                'status': event['status']
            }))
        
    async def message_deleted(self, event):
        """Handle message deletion event"""
        logger.info(f"[WebSocket] Message deleted: {event['message_id']} by user {event['sender_id']}")
        await self.send(text_data=json.dumps({
            'type': 'message_deleted',
            'message_id': event['message_id'],
            'sender_id': event['sender_id']
        }))

    # Typing handling with debounce and auto-clear
    async def handle_typing(self, is_typing: bool):
        current_time = time.time()
        # Debounce: only every 1s or when stopping
        if is_typing and (current_time - self.last_typing_time < 1.0):
            return
        self.last_typing_time = current_time

        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'typing_indicator',
                'user_id': self.user_id,
                'is_typing': is_typing
            }
        )

        if is_typing:
            # schedule auto clear after 3s
            if self.typing_task:
                try:
                    self.typing_task.cancel()
                except Exception:
                    pass

            async def clear_typing():
                try:
                    await asyncio.sleep(3)
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            'type': 'typing_indicator',
                            'user_id': self.user_id,
                            'is_typing': False
                        }
                    )
                except asyncio.CancelledError:
                    pass

            self.typing_task = asyncio.create_task(clear_typing())

    # Presence helpers using cache
    @database_sync_to_async
    def set_user_online(self, is_online: bool):
        from django.core.cache import cache
        cache_key = f'chat_online_{self.match_id}_{self.user_id}'
        try:
            if is_online:
                cache.set(cache_key, True, timeout=300)
                logger.debug(f"[Presence] SET online key={cache_key} -> True")
            else:
                cache.delete(cache_key)
                logger.debug(f"[Presence] DEL online key={cache_key}")
        except Exception as e:
            logger.warning(f"[Presence] Cache write error for key={cache_key}: {e}")

    @database_sync_to_async
    def is_user_online(self, user_id: int) -> bool:
        from django.core.cache import cache
        cache_key = f'chat_online_{self.match_id}_{user_id}'
        try:
            val = bool(cache.get(cache_key, False))
            logger.debug(f"[Presence] GET online key={cache_key} -> {val}")
            return val
        except Exception as e:
            logger.warning(f"[Presence] Cache read error for key={cache_key}: {e}")
            return False

