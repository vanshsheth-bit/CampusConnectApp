from channels.generic.websocket import AsyncWebsocketConsumer
import json
from matching.models import Match
from users.models import CustomUser
from channels.db import database_sync_to_async
import requests

# Global set to track online user IDs (in-memory)
online_users = set()

def send_expo_push_notification(token, title, body, data=None):
    if not token:
        print('[Push] No Expo push token provided.')
        return
    payload = {
        'to': token,
        'sound': 'default',
        'title': title,
        'body': body,
        'data': data or {},
    }
    try:
        response = requests.post('https://exp.host/--/api/v2/push/send', json=payload)
        print('[Push] Expo push notification sent:', response.json())
    except Exception as e:
        print('[Push] Error sending push notification:', e)

class NotificationConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        user = self.scope["user"]
        print(f"User authenticated: {user.is_authenticated}")
        
        if user.is_authenticated:
            self.group_name = f"user_{user.id}"
            await self.channel_layer.group_add(
                self.group_name,
                self.channel_name
            )
            print(f"Successfully connected user {user.id} to group {self.group_name}")
            await self.accept()
        else:
            print("User not authenticated, closing connection")
            await self.close()

    async def disconnect(self, close_code):
        user = self.scope["user"]
        if user.is_authenticated and hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name
            )

    async def notification_message(self, event):
        message = event["message"]
        print(f"WebSocket received message: {message}")
        await self.send(text_data=json.dumps({
            "message": message
        }))

class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.match_id = self.scope['url_route']['kwargs']['match_id']
        self.room_group_name = f'chat_{self.match_id}'
        user = self.scope["user"]
        print(f"WS connect: user={user} (id={getattr(user, 'id', None)}) match_id={self.match_id}")
        if not user.is_authenticated:
            print("WS connect: user not authenticated, closing")
            await self.close()
            return
        try:
            match = await database_sync_to_async(Match.objects.get)(id=self.match_id, is_unlocked=True)
            print(f"WS connect: match found: id={match.id}, user1_id={match.user1_id}, user2_id={match.user2_id}, is_unlocked={match.is_unlocked}")
            # Optionally, fetch usernames if needed for deeper debugging
            # user1_username = await database_sync_to_async(lambda: match.user1.username)()
            # user2_username = await database_sync_to_async(lambda: match.user2.username)()
            # print(f"WS connect: user1={user1_username}, user2={user2_username}")
            if user.id == match.user1_id:
                chat_partner_id = match.user2_id
            elif user.id == match.user2_id:
                chat_partner_id = match.user1_id
            else:
                print("WS connect: user not in match, closing")
                await self.close()
                return
            self.chat_partner_id = chat_partner_id
        except Match.DoesNotExist:
            print(f"WS connect: match with id={self.match_id} and is_unlocked=True does not exist, closing")
            await self.close()
            return
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        # Presence: Mark user as online
        online_users.add(user.id)
        print(f"[Presence] User {user.username} (id={user.id}) is now ONLINE. Online users: {online_users}")
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'room_group_name'):
            await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
        # Presence: Mark user as offline
        user = self.scope["user"]
        if user.is_authenticated and user.id in online_users:
            online_users.discard(user.id)
            print(f"[Presence] User {user.username} (id={user.id}) is now OFFLINE. Online users: {online_users}")

    async def receive(self, text_data):
        user = self.scope["user"]
        data = json.loads(text_data)
        print(f"[Channels] receive: user={user} id={getattr(user, 'id', None)} data={data}")
        
        # Handle typing event
        if data.get('type') == 'typing':
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'typing',
                    'user': user.id
                }
            )
            return
            
        # Handle read event
        if data.get('type') == 'read':
            from matching.models import ChatMessage
            # Mark all unseen messages from chat partner to user as read
            updated = await database_sync_to_async(ChatMessage.objects.filter(
                sender_id=self.chat_partner_id,
                receiver=user,
                match_id=self.match_id,
                is_read=False
            ).update)(is_read=True, status='read')
            # Optionally broadcast read status
            # Also update all messages sent to this user as 'read'
            read_msgs = await database_sync_to_async(list)(ChatMessage.objects.filter(
                sender_id=self.chat_partner_id,
                receiver=user,
                match_id=self.match_id,
                status__in=['sent', 'delivered']
            ))
            for msg in read_msgs:
                msg.status = 'read'
                await database_sync_to_async(msg.save)()
                # Broadcast status update to sender
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        'type': 'status_update',
                        'message_id': msg.id,
                        'status': 'read'
                    }
                )
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'read',
                    'user': user.id,
                    'count': updated
                }
            )
            return
            
        # Check match and unlock again before sending
        try:
            match = await database_sync_to_async(Match.objects.get)(id=self.match_id, is_unlocked=True)
            if user.id not in [match.user1_id, match.user2_id]:
                return
        except Match.DoesNotExist:
            return
            
        # Determine receiver
        receiver_id = match.user2_id if user.id == match.user1_id else match.user1_id
        receiver = await database_sync_to_async(CustomUser.objects.get)(id=receiver_id)
        
        # Save message (status='sent')
        from matching.models import ChatMessage
        msg = await database_sync_to_async(ChatMessage.objects.create)(
            sender=user,
            receiver=receiver,
            message=data['message'],
            match_id=self.match_id,
            status='sent'
        )
        
        # Send push notification if receiver is offline
        if receiver.id not in online_users and receiver.expo_push_token:
            send_expo_push_notification(
                receiver.expo_push_token,
                title=f"New message from {user.username}",
                body=data['message'],
                data={"match_id": self.match_id, "sender_id": user.id}
            )
        
        # If receiver is online, mark as delivered and broadcast
        if receiver.id in online_users:
            msg.status = 'delivered'
            await database_sync_to_async(msg.save)()
            # Broadcast status update to sender
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'status_update',
                    'message_id': msg.id,
                    'status': 'delivered'
                }
            )
        
        # Serialize and broadcast
        from matching.serializers import ChatMessageSerializer
        serializer = ChatMessageSerializer(msg)
        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'chat_message',
                'message': serializer.data
            }
        )

    async def chat_message(self, event):
        print(f"[Channels] chat_message event: {event}")
        await self.send(text_data=json.dumps({
            'message': event['message']
        }))

    async def typing(self, event):
        await self.send(text_data=json.dumps({
            'type': 'typing',
            'user': event['user']
        }))

    async def read(self, event):
        await self.send(text_data=json.dumps({
            'type': 'read',
            'user': event['user'],
            'count': event['count']
        }))

    async def status_update(self, event):
        # Send status update to client
        await self.send(text_data=json.dumps({
            'type': 'status_update',
            'message_id': event['message_id'],
            'status': event['status']
        }))