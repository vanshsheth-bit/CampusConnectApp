from channels.generic.websocket import AsyncWebsocketConsumer
import json
from matching.models import Match
from users.models import CustomUser
from channels.db import database_sync_to_async
import asyncio
import logging
import time
from chat.cache import push_message_to_cache, increment_unread, clear_unread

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
        logger.info(f"[NotificationConsumer][connect] User authenticated: {user.is_authenticated}, user_id={getattr(user, 'id', None)}")

        if user.is_authenticated:
            self.group_name = f"user_{user.id}"
            logger.info(f"[NotificationConsumer][connect] Adding channel to group: {self.group_name}, channel_name={self.channel_name}")
            await self.channel_layer.group_add(
                self.group_name,
                self.channel_name
            )
            logger.info(f"[NotificationConsumer][connect] Successfully connected user {user.id} to group {self.group_name}")
            await self.accept()
            logger.info(f"NotificationConsumer: User {user.id} connected")
        else:
            logger.warning("[NotificationConsumer][connect] User not authenticated, closing connection")
            await self.close()

    async def disconnect(self, close_code):
        user = self.scope["user"]
        logger.info(f"[NotificationConsumer][disconnect] Disconnecting user_id={getattr(user, 'id', None)}, close_code={close_code}")
        if user.is_authenticated and hasattr(self, 'group_name'):
            logger.info(f"[NotificationConsumer][disconnect] Removing channel from group: {self.group_name}, channel_name={self.channel_name}")
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name
            )
            logger.info(f"NotificationConsumer: User {user.id} disconnected")

    async def notification_message(self, event):
        message = event["message"]
        logger.info(f"[NotificationConsumer][notification_message] WebSocket received message: {message}")
        await self.send(text_data=json.dumps({
            "type": "notification",
            "message": message
        }))

    async def chat_message(self, event):
        """Forward chat_message events to notifications WS clients so the app can update badges/list instantly."""
        try:
            payload = event.get("message")
            logger.info(f"[NotificationConsumer][chat_message] Forwarding chat message: {payload}")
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

        logger.info(f"WS connect: user={user} (id={getattr(user, 'id', None)}) match_id={self.match_id}")

        if not user.is_authenticated:
            logger.warning("WS connect: user not authenticated, closing")
            await self.close(code=4001)
            return

        try:
            match = await database_sync_to_async(Match.objects.get)(id=self.match_id, is_unlocked=True)
            logger.info(f"WS connect: match found: id={match.id}, user1_id={match.user1_id}, user2_id={match.user2_id}, is_unlocked={match.is_unlocked}")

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
            logger.info(f"[WS][Diagnostics] Channel layer backend: {type(_layer).__module__}.{type(_layer).__name__}")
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
        logger.info(f"[TIMING][T+0.000] receive() started, data: {text_data[:100]}")
        try:
            user = self.scope["user"]
            data = json.loads(text_data)
            t_parse = time.time()
            logger.info(f"[TIMING][T+{(t_parse-t_start):.3f}] JSON parsed")
            logger.info(f"[Channels] receive: user={user} id={getattr(user, 'id', None)} data={data}")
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
                logger.info(f"[TIMING][T+{(t_before_ratelimit-t_start):.3f}] About to check rate limit")
                if not self.rate_limiter.check(f"{user.id}_messages", 30):
                    logger.warning(f"[TIMING][T+{(time.time()-t_start):.3f}] RATE LIMITED user {user.id}")
                    await self.send(text_data=json.dumps({
                        'type': 'error',
                        'message': 'Rate limit exceeded. Please wait before sending more messages.'
                    }))
                    return
                t_after_ratelimit = time.time()
                logger.info(f"[TIMING][T+{(t_after_ratelimit-t_start):.3f}] Rate limit passed")
                await self.handle_chat_message(data['message'], temp_id)
                t_end = time.time()
                logger.info(f"[TIMING][T+{(t_end-t_start):.3f}] receive() completed")
        except json.JSONDecodeError:
            await self.send(text_data=json.dumps({'type': 'error', 'message': 'Invalid message format'}))
        except Exception as e:
            logger.error(f"[WebSocket] Error in receive: {e}")
            await self.send(text_data=json.dumps({'type': 'error', 'message': 'Internal error processing message'}))

    async def handle_chat_message(self, message_text, temp_id=None):
        """Handle incoming chat message"""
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
            logger.info(f"[WebSocket] Handling chat message from {user.username} to {self.chat_partner_id}")
            logger.info(f"[WebSocket] Match ID: {self.match_id}, Message: {message_text}")
            
            # Verify match exists and is unlocked
            from matching.models import ChatMessage, Match
            from users.models import CustomUser
            
            # Wrap all ORM operations with database_sync_to_async
            @database_sync_to_async
            def get_match():
                return Match.objects.get(id=self.match_id)
            
            @database_sync_to_async
            def get_receiver():
                return CustomUser.objects.get(id=self.chat_partner_id)
            
            @database_sync_to_async
            def create_message():
                # Get fresh user objects in sync context
                sender = CustomUser.objects.get(id=self.user_id)
                receiver = CustomUser.objects.get(id=self.chat_partner_id)
                
                return ChatMessage.objects.create(
                    sender=sender,
                    receiver=receiver,
                    message=message_text,
                    match_id=self.match_id,
                    status='sent'
                )
            
            @database_sync_to_async
            def get_saved_message(message_id):
                return ChatMessage.objects.get(id=message_id)
            
            @database_sync_to_async
            def serialize_message(message_obj):
                """Serialize message for WebSocket broadcast"""
                return {
                    'id': message_obj.id,
                    'sender': message_obj.sender.id,
                    'receiver': message_obj.receiver.id,
                    'message': message_obj.message,
                    'timestamp': message_obj.timestamp.isoformat(),
                    'status': message_obj.status,
                    'match_id': message_obj.match_id
                }
            
            # Get match
            t3 = time.time(); logger.info(f"[MSG_TIMING][T+{(t3-t0):.3f}] About to get_match()")
            match = await get_match()
            t4 = time.time(); logger.info(f"[MSG_TIMING][T+{(t4-t0):.3f}] get_match() completed (took {(t4-t3):.3f}s)")
            logger.info(f"[WebSocket] Match found: ID {match.id}, Unlocked: {match.is_unlocked}")
            
            if not match.is_unlocked:
                logger.warning(f"[WebSocket] Match {match.id} is not unlocked")
                await self.send(text_data=json.dumps({
                    'type': 'error',
                    'message': 'Match is not unlocked. Please unlock the match first.'
                }))
                return
            
            # Get receiver
            t5 = time.time(); logger.info(f"[MSG_TIMING][T+{(t5-t0):.3f}] About to get_receiver()")
            receiver = await get_receiver()
            t6 = time.time(); logger.info(f"[MSG_TIMING][T+{(t6-t0):.3f}] get_receiver() completed (took {(t6-t5):.3f}s)")
            logger.info(f"[WebSocket] Receiver: {receiver.username}")
            
            # Save message to database
            t7 = time.time(); logger.info(f"[MSG_TIMING][T+{(t7-t0):.3f}] About to create_message()")
            chat_message = await create_message()
            t8 = time.time(); logger.info(f"[MSG_TIMING][T+{(t8-t0):.3f}] create_message() completed (took {(t8-t7):.3f}s)")
            logger.info(f"[WebSocket] Message created successfully: ID {chat_message.id}")

            # Get the saved message with all fields
            t9 = time.time(); logger.info(f"[MSG_TIMING][T+{(t9-t0):.3f}] About to get_saved_message()")
            saved_message = await get_saved_message(chat_message.id)
            t10 = time.time(); logger.info(f"[MSG_TIMING][T+{(t10-t0):.3f}] get_saved_message() completed (took {(t10-t9):.3f}s)")

            # Serialize the message for broadcast
            t11 = time.time(); logger.info(f"[MSG_TIMING][T+{(t11-t0):.3f}] About to serialize_message()")
            message_data = await serialize_message(saved_message)
            t12 = time.time(); logger.info(f"[MSG_TIMING][T+{(t12-t0):.3f}] serialize_message() completed (took {(t12-t11):.3f}s)")

            # Attach temp_id if present
            if temp_id:
                message_data['temp_id'] = temp_id
                logger.info(f"[BACKEND] Attaching temp_id to message: {temp_id}")


            # Server-side latency check
            try:
                message_age_ms = (time.time() * 1000) - (saved_message.timestamp.timestamp() * 1000)
                if message_age_ms > 500:
                    logger.warning(f"[LATENCY] Message {saved_message.id} delayed by {int(message_age_ms)}ms")
            except Exception:
                pass
            
            # Determine if partner is online (used for push notification decision)
            try:
                partner_online = await self.is_user_online(self.chat_partner_id)
            except Exception:
                partner_online = False
            
            # Push to Redis cache FIRST (for instant history loads), then broadcast
            try:
                t13 = time.time(); logger.info(f"[MSG_TIMING][T+{(t13-t0):.3f}] About to push_message_to_cache()")
                push_message_to_cache(int(self.match_id), message_data)
                t14 = time.time(); logger.info(f"[MSG_TIMING][T+{(t14-t0):.3f}] push_message_to_cache() completed (took {(t14-t13):.3f}s)")
            except Exception as _e:
                t14 = time.time(); logger.warning(f"[MSG_TIMING][T+{(t14-t0):.3f}] push_message_to_cache() failed: {_e}")

            # Broadcast message to all users in the chat
            t15 = time.time(); logger.info(f"[MSG_TIMING][T+{(t15-t0):.3f}] ⚠️ About to call channel_layer.group_send() - THIS IS THE CRITICAL MOMENT")
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat_message',
                    'message': message_data,
                    'temp_id': temp_id,
                    'sender_id': self.user_id
                }
            )
            t16 = time.time(); logger.info(f"[MSG_TIMING][T+{(t16-t0):.3f}] ⚠️ channel_layer.group_send() RETURNED (took {(t16-t15):.3f}s)")
            logger.info(f"[MSG_TIMING][T+{(t16-t0):.3f}] NOTE: group_send() returning does NOT mean message was delivered!")

            logger.info(f"[WebSocket] Message broadcasted to group: {self.room_group_name}")

            # Also notify per-user notification groups so chat list/badges update instantly
            try:
                t17 = time.time(); logger.info(f"[MSG_TIMING][T+{(t17-t0):.3f}] About to send to user notification groups")
                # Receiver
                await self.channel_layer.group_send(
                    f'user_{self.chat_partner_id}',
                    {
                        'type': 'chat_message',
                        'message': message_data,
                    }
                )
                # Sender (so own chat list reflects latest state too)
                await self.channel_layer.group_send(
                    f'user_{self.user_id}',
                    {
                        'type': 'chat_message',
                        'message': message_data,
                    }
                )
                t18 = time.time(); logger.info(f"[MSG_TIMING][T+{(t18-t0):.3f}] User notification groups sent (took {(t18-t17):.3f}s)")
            except Exception as _e:
                t18 = time.time(); logger.warning(f"[MSG_TIMING][T+{(t18-t0):.3f}] Failed to send to user notification groups: {_e}")

            # Push to Redis chat cache for instant history loads
            try:
                push_message_to_cache(int(self.match_id), message_data)
            except Exception as _e:
                logger.warning(f"[Cache] push_message_to_cache failed for match_id={self.match_id}: {_e}")

            # Increment unread counter for receiver (chat partner)
            try:
                increment_unread(int(self.chat_partner_id), int(self.match_id), 1)
            except Exception as _e:
                logger.warning(f"[Cache] increment_unread failed: {_e}")
            
            # Send push notification to chat partner if they're offline
            if not partner_online:
                await self.send_push_notification(saved_message)
                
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

    async def mark_messages_as_read(self):
        """Mark messages as read"""
        user = self.scope["user"]
        
        try:
            from matching.models import ChatMessage
            
            # Mark all unseen messages from chat partner to user as read
            logger.info(f"[mark_messages_as_read] user={user.id}, chat_partner_id={self.chat_partner_id}, match_id={self.match_id}")
            updated = await database_sync_to_async(ChatMessage.objects.filter(
                sender_id=self.chat_partner_id,
                receiver=user,
                match_id=self.match_id,
                is_read=False
            ).update)(is_read=True, status='read')
            logger.info(f"[mark_messages_as_read] Marked {updated} messages as read for user={user.id} in match_id={self.match_id}")
            
            # Get all messages that were just marked as read
            read_messages = await database_sync_to_async(list)(ChatMessage.objects.filter(
                sender_id=self.chat_partner_id,
                receiver=user,
                match_id=self.match_id,
                status='read'
            ).order_by('-timestamp')[:10])  # Limit to recent messages
            logger.info(f"[mark_messages_as_read] Most recent read messages: {[msg.id for msg in read_messages]}")
            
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
                data = {
                    'type': 'chat_message',
                    'match_id': str(self.match_id),
                    'user_id': str(chat_partner.id),  # receiver
                    'sender_id': str(message.sender.id),
                    'sender_username': sender_name,
                    'body': notification_body,
                    'sender_photo': str(message.sender.profile_photo.url) if message.sender.profile_photo else ''
                }
                for token in tokens:
                    send_fcm_push_notification(token, notification_title, notification_body, data)
        except Exception as e:
            logger.error(f"Error sending push notification: {e}")

    async def chat_message(self, event):
        """Handle chat message broadcast and forward to all (sender included). Client dedupes via temp_id."""
        import time
        t_received = time.time()
        logger.info(f"[BROADCAST_TIMING][{t_received}] chat_message() handler called for user {getattr(self, 'user_id', None)}")
        logger.info(f"[BROADCAST_TIMING] Message ID: {event.get('message', {}).get('id')}, temp_id: {event.get('temp_id')}")
        await self.send(text_data=json.dumps({
            'type': 'chat_message',
            'message': event['message'],
            'temp_id': event.get('temp_id')
        }))
        t_sent = time.time()
        logger.info(f"[BROADCAST_TIMING][{t_sent}] chat_message() sent to websocket (took {(t_sent-t_received):.3f}s)")

    async def typing_indicator(self, event):
        """Handle typing indicator; do not echo to typer"""
        if event.get('user_id') != getattr(self, 'user_id', None):
            await self.send(text_data=json.dumps({
                'type': 'typing',
                'user_id': event['user_id'],
                'is_typing': event['is_typing']
            }))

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
                logger.info(f"[Presence] SET online key={cache_key} -> True")
            else:
                cache.delete(cache_key)
                logger.info(f"[Presence] DEL online key={cache_key}")
        except Exception as e:
            logger.warning(f"[Presence] Cache write error for key={cache_key}: {e}")

    @database_sync_to_async
    def is_user_online(self, user_id: int) -> bool:
        from django.core.cache import cache
        cache_key = f'chat_online_{self.match_id}_{user_id}'
        try:
            val = bool(cache.get(cache_key, False))
            logger.info(f"[Presence] GET online key={cache_key} -> {val}")
            return val
        except Exception as e:
            logger.warning(f"[Presence] Cache read error for key={cache_key}: {e}")
            return False

