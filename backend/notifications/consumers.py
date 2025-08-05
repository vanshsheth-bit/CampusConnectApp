from channels.generic.websocket import AsyncWebsocketConsumer
import json
from matching.models import Match
from users.models import CustomUser
from channels.db import database_sync_to_async
import requests
import asyncio
import logging

# Set up logging
logger = logging.getLogger(__name__)

# Global set to track online user IDs (in-memory)
online_users = set()

# Rate limiting storage
message_rate_limits = {}
typing_rate_limits = {}

# Expo push notification logic removed. Use FCM logic in matching.utils.notifications.send_fcm_push_notification instead.

def check_rate_limit(user_id, rate_type, limit):
    """Check if user has exceeded rate limit"""
    # Use a simple time-based approach that doesn't require Django ORM
    import time
    now = time.time()
    key = f"{user_id}_{rate_type}"
    
    if key not in message_rate_limits:
        message_rate_limits[key] = []
    
    # Remove old entries (older than 1 minute)
    message_rate_limits[key] = [t for t in message_rate_limits[key] if now - t < 60]
    
    # Check if limit exceeded
    if len(message_rate_limits[key]) >= limit:
        return False
    
    # Add current timestamp
    message_rate_limits[key].append(now)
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

    async def notification_message(self, event):
        message = event["message"]
        logger.info(f"[NotificationConsumer][notification_message] WebSocket received message: {message}")
        try:
            await self.send(text_data=json.dumps({
                "type": "notification",
                "message": message
            }))
        except Exception as e:
            import logging
            from autobahn.exception import Disconnected
            if isinstance(e, Disconnected):
                logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
            else:
                logging.error(f"[WebSocket] Unexpected send error: {e}")

class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.match_id = self.scope['url_route']['kwargs']['match_id']
        self.room_group_name = f'chat_{self.match_id}'
        user = self.scope["user"]
        
        logger.info(f"WS connect: user={user} (id={getattr(user, 'id', None)}) match_id={self.match_id}")
        
        if not user.is_authenticated:
            logger.warning("WS connect: user not authenticated, closing")
            await self.close()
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
                await self.close()
                return
                
            self.chat_partner_id = chat_partner_id
            self.user_id = user.id
            
        except Match.DoesNotExist:
            logger.warning(f"WS connect: match with id={self.match_id} and is_unlocked=True does not exist, closing")
            await self.close()
            return
            
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        
        # Presence: Mark user as online
        online_users.add(user.id)
        logger.info(f"[Presence] User {user.username} (id={user.id}) is now ONLINE. Online users: {online_users}")
        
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

    async def disconnect(self, close_code):
        if hasattr(self, 'room_group_name'):
            await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
            
        # Presence: Mark user as offline
        user = self.scope["user"]
        if user.is_authenticated and user.id in online_users:
            online_users.discard(user.id)
            logger.info(f"[Presence] User {user.username} (id={user.id}) is now OFFLINE. Online users: {online_users}")
            
            # Notify other users in the chat that this user is offline
            if hasattr(self, 'room_group_name'):
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        'type': 'user_status',
                        'user_id': user.id,
                        'status': 'offline'
                    }
                )

    async def receive(self, text_data):
        user = self.scope["user"]
        data = json.loads(text_data)
        logger.info(f"[Channels] receive: user={user} id={getattr(user, 'id', None)} data={data}")
        temp_id = data.get('temp_id') if isinstance(data, dict) else None
        self._last_temp_id = temp_id
        
        # Handle typing event
        if data.get('type') == 'typing':
            if not check_rate_limit(user.id, 'typing', 60):
                logger.warning(f"Rate limit exceeded for typing events: user {user.id}")
                return
                
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'typing',
                    'user_id': user.id,
                    'is_typing': data.get('is_typing', True)
                }
            )
            return
            
        # Handle read event
        if data.get('type') == 'read':
            await self.mark_messages_as_read()
            return
            
        # Handle chat message
        if data.get('message'):
            if not check_rate_limit(user.id, 'messages', 30):
                logger.warning(f"Rate limit exceeded for messages: user {user.id}")
                try:
                    await self.send(text_data=json.dumps({
                        'type': 'error',
                        'message': 'Rate limit exceeded. Please wait before sending more messages.'
                    }))
                except Exception as e:
                    import logging
                    from autobahn.exception import Disconnected
                    if isinstance(e, Disconnected):
                        logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
                    else:
                        logging.error(f"[WebSocket] Unexpected send error: {e}")
                return
                
            await self.handle_chat_message(data['message'])

    async def handle_chat_message(self, message_text):
        """Handle incoming chat message"""
        user = self.scope["user"]
        temp_id = getattr(self, '_last_temp_id', None)
        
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
                return ChatMessage.objects.create(
                    sender=user,
                    receiver_id=self.chat_partner_id,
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
            match = await get_match()
            logger.info(f"[WebSocket] Match found: ID {match.id}, Unlocked: {match.is_unlocked}")
            
            if not match.is_unlocked:
                logger.warning(f"[WebSocket] Match {match.id} is not unlocked")
                try:
                    await self.send(text_data=json.dumps({
                        'type': 'error',
                        'message': 'Match is not unlocked. Please unlock the match first.'
                    }))
                except Exception as e:
                    import logging
                    from autobahn.exception import Disconnected
                    if isinstance(e, Disconnected):
                        logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
                    else:
                        logging.error(f"[WebSocket] Unexpected send error: {e}")
                return
            
            # Get receiver
            receiver = await get_receiver()
            logger.info(f"[WebSocket] Receiver: {receiver.username}")
            
            # Save message to database
            chat_message = await create_message()
            logger.info(f"[WebSocket] Message created successfully: ID {chat_message.id}")
            
            # Get the saved message with all fields
            saved_message = await get_saved_message(chat_message.id)
            
            # Serialize the message for broadcast
            message_data = await serialize_message(saved_message)
            
            # Attach temp_id if present
            if temp_id:
                message_data['temp_id'] = temp_id
            
            # Broadcast message to all users in the chat
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat_message',
                    'message': message_data,
                    'temp_id': temp_id
                }
            )
            
            logger.info(f"[WebSocket] Message broadcasted to group: {self.room_group_name}")
            
            # Send push notification to chat partner if they're offline
            if self.chat_partner_id not in online_users:
                await self.send_push_notification(saved_message)
                
        except Match.DoesNotExist:
            logger.error(f"[WebSocket] Match {self.match_id} not found")
            try:
                await self.send(text_data=json.dumps({
                    'type': 'error',
                    'message': 'Match not found.'
                }))
            except Exception as e:
                import logging
                from autobahn.exception import Disconnected
                if isinstance(e, Disconnected):
                    logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
                else:
                    logging.error(f"[WebSocket] Unexpected send error: {e}")
        except CustomUser.DoesNotExist:
            logger.error(f"[WebSocket] Receiver {self.chat_partner_id} not found")
            try:
                await self.send(text_data=json.dumps({
                    'type': 'error',
                    'message': 'Receiver not found.'
                }))
            except Exception as e:
                import logging
                from autobahn.exception import Disconnected
                if isinstance(e, Disconnected):
                    logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
                else:
                    logging.error(f"[WebSocket] Unexpected send error: {e}")
        except Exception as e:
            logger.error(f"[WebSocket] Error handling chat message: {e}")
            logger.error(f"[WebSocket] Error type: {type(e)}")
            import traceback
            logger.error(f"[WebSocket] Traceback: {traceback.format_exc()}")
            try:
                await self.send(text_data=json.dumps({
                    'type': 'error',
                    'message': f'Failed to send message: {str(e)}'
                }))
            except Exception as e:
                import logging
                from autobahn.exception import Disconnected
                if isinstance(e, Disconnected):
                    logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
                else:
                    logging.error(f"[WebSocket] Unexpected send error: {e}")
                import traceback
                logger.error(f"[WebSocket] Traceback: {traceback.format_exc()}")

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
                        'status': 'read'
                    }
                )
        except Exception as e:
            logger.error(f"[mark_messages_as_read] Error: {e}")
            import traceback
            logger.error(f"[mark_messages_as_read] Traceback: {traceback.format_exc()}")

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
                    'match_id': self.match_id,
                    'sender_id': message.sender.id
                }
                for token in tokens:
                    send_fcm_push_notification(token, notification_title, notification_body, data, user=chat_partner)
        except Exception as e:
            logger.error(f"Error sending push notification: {e}")

    async def chat_message(self, event):
        """Handle chat message broadcast"""
        try:
            await self.send(text_data=json.dumps({
                'type': 'chat_message',
                'message': event['message']
            }))
        except Exception as e:
            import logging
            from autobahn.exception import Disconnected
            if isinstance(e, Disconnected):
                logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
            else:
                logging.error(f"[WebSocket] Unexpected send error: {e}")

    async def typing(self, event):
        """Handle typing indicator"""
        try:
            await self.send(text_data=json.dumps({
                'type': 'typing',
                'user_id': event['user_id'],
                'is_typing': event['is_typing']
            }))
        except Exception as e:
            import logging
            from autobahn.exception import Disconnected
            if isinstance(e, Disconnected):
                logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
            else:
                logging.error(f"[WebSocket] Unexpected send error: {e}")

    async def status_update(self, event):
        """Handle message status update"""
        try:
            await self.send(text_data=json.dumps({
                'type': 'status_update',
                'message_id': event['message_id'],
                'status': event['status']
            }))
        except Exception as e:
            import logging
            from autobahn.exception import Disconnected
            if isinstance(e, Disconnected):
                logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
            else:
                logging.error(f"[WebSocket] Unexpected send error: {e}")

    async def user_status(self, event):
        """Handle user online/offline status"""
        try:
            await self.send(text_data=json.dumps({
                'type': 'user_status',
                'user_id': event['user_id'],
                'status': event['status']
            }))
        except Exception as e:
            import logging
            from autobahn.exception import Disconnected
            if isinstance(e, Disconnected):
                logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
            else:
                logging.error(f"[WebSocket] Unexpected send error: {e}")
                
    async def message_deleted(self, event):
        """Handle message deletion event"""
        logger.info(f"[WebSocket] Message deleted: {event['message_id']} by user {event['sender_id']}")
        try:
            await self.send(text_data=json.dumps({
                'type': 'message_deleted',
                'message_id': event['message_id'],
                'sender_id': event['sender_id']
            }))
        except Exception as e:
            import logging
            from autobahn.exception import Disconnected
            if isinstance(e, Disconnected):
                logging.warning("[WebSocket] Tried to send on closed socket. Ignoring.")
            else:
                logging.error(f"[WebSocket] Unexpected send error: {e}")

