from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from django.db import models
from matching.models import ChatMessage
from users.models import CustomUser  # Make sure this import is correct
from .serializers import MessageSerializer
from payments.models import PaymentUnlock  # if you're checking payment
from xp.models import XPUnlock
from matching.models import Match
from django.contrib.auth import get_user_model
from users.models import Block
from matching.serializers import ChatMessageSerializer
from rest_framework.decorators import api_view, permission_classes

User = get_user_model()


class MessageHistoryView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request, partner_id):
        user = request.user
        import logging
        logger = logging.getLogger('chat')
        logger.info("MessageHistory request - request.user_id=%s partner_id=%s", user.id if user.is_authenticated else 'ANON', partner_id)

        try:
            partner = CustomUser.objects.get(id=partner_id)
        except CustomUser.DoesNotExist:
            print(f"[DEBUG][History] Partner with id={partner_id} does not exist.")
            return Response({'error': 'Receiver not found.'}, status=404)

        is_blocked_by_me = Block.objects.filter(blocker=request.user, blocked=partner).exists()
        has_blocked_me = Block.objects.filter(blocker=partner, blocked=request.user).exists()
        print(f"[DEBUG][History] Block status: is_blocked_by_me={is_blocked_by_me}, has_blocked_me={has_blocked_me}")
        if is_blocked_by_me or has_blocked_me:
            print(f"[DEBUG][History] User is blocked. Returning 403.")
            return Response({
                'detail': 'You cannot chat with this user.',
                'is_blocked_by_me': is_blocked_by_me,
                'has_blocked_me': has_blocked_me
            }, status=403)

        messages = ChatMessage.objects.filter(
            (models.Q(sender=user, receiver_id=partner_id) |
             models.Q(sender_id=partner_id, receiver=user))
        ).order_by('timestamp')

        message_count = messages.count()
        logger.info("MessageHistory - queryset_count=%s", message_count)
        if message_count == 0:
            logger.info("MessageHistory - No messages found for this chat pair.")

        serializer = MessageSerializer(messages, many=True, context={'request': request})
        # Debug log for every message
        for msg, data in zip(messages, serializer.data):
            print(f"[DEBUG][History] Message ID: {msg.id}, Media: {data.get('media')}, Media Type: {data.get('media_type')}")
        return Response(serializer.data, status=200)


class SendMessageView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        sender = request.user
        receiver_id = request.data.get('receiver_id')
        message = request.data.get('message', '')
        media = request.FILES.get('media')
        media_type = request.data.get('media_type')

        print(f"[DEBUG] SendMessageView - Sender: {sender.username}, Receiver ID: {receiver_id}")
        print(f"[DEBUG] Message: {message}, Media: {media}")
        if media:
            print(f"[DEBUG] Media file name: {media.name}, size: {media.size}")

        if not receiver_id or (not message and not media):
            print("[DEBUG] Missing required fields")
            return Response({'error': 'receiver_id and message or media are required.'}, status=400)

        try:
            receiver = User.objects.get(id=receiver_id)
            print(f"[DEBUG] Receiver found: {receiver.username}")
        except User.DoesNotExist:
            print("[DEBUG] Receiver not found")
            return Response({'error': 'Receiver not found.'}, status=404)

        # Check if users are blocked
        is_blocked_by_me = Block.objects.filter(blocker=sender, blocked=receiver).exists()
        has_blocked_me = Block.objects.filter(blocker=receiver, blocked=sender).exists()
        print(f"[DEBUG] Block status - Blocked by me: {is_blocked_by_me}, Has blocked me: {has_blocked_me}")
        
        if is_blocked_by_me or has_blocked_me:
            print("[DEBUG] Users are blocked")
            return Response({
                'detail': 'You cannot chat with this user.',
                'is_blocked_by_me': is_blocked_by_me,
                'has_blocked_me': has_blocked_me
            }, status=403)

        # Check if there's a match between users
        try:
            user_ids = sorted([sender.id, int(receiver_id)])
            print(f"[DEBUG] Looking for match between users: {user_ids}")
            
            # First try to find any match
            match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
            print(f"[DEBUG] Match found: ID {match.id}, Unlocked: {match.is_unlocked}")
            
            # If match exists but is not unlocked, try to unlock it
            if not match.is_unlocked:
                print("[DEBUG] Match exists but is not unlocked, attempting to unlock...")
                
                # Check for payment unlock
                from payments.models import PaymentUnlock
                payment_unlock = PaymentUnlock.objects.filter(match=match).first()
                if payment_unlock:
                    print("[DEBUG] Payment unlock found, unlocking match")
                    match.is_unlocked = True
                    match.save()
                else:
                    # Check for XP unlock
                    from xp.models import XPUnlock
                    xp_unlock = XPUnlock.objects.filter(match=match).first()
                    if xp_unlock:
                        print("[DEBUG] XP unlock found, unlocking match")
                        match.is_unlocked = True
                        match.save()
                    else:
                        print("[DEBUG] No unlock found, match remains locked")
                        return Response({'error': 'Match is not unlocked. Please unlock the match first.'}, status=403)
            
        except Match.DoesNotExist:
            print("[DEBUG] No match found between users")
            return Response({'error': 'No match found between users.'}, status=403)
        except ValueError:
            print("[DEBUG] Invalid receiver_id format")
            return Response({'error': 'Invalid receiver ID format.'}, status=400)

        # Create the message
        import mimetypes
        from django.core.exceptions import ValidationError
        import traceback

        # Log file info before saving
        if media:
            guessed_type, _ = mimetypes.guess_type(media.name)
            print(f"[MEDIA DEBUG] Filename: {media.name}, Size: {getattr(media, 'size', 'N/A')}, Content-Type: {getattr(media, 'content_type', 'N/A')}, Guessed-Type: {guessed_type}")

        try:
            chat_message = ChatMessage.objects.create(
                sender=sender,
                receiver=receiver,
                message=message,
                match_id=match.id,
                media=media,
                media_type=media_type,
                status='sent'
            )
            print(f"[DEBUG] Message created successfully: ID {chat_message.id}")
            # Broadcast to WebSocket group for instant delivery
            try:
                from channels.layers import get_channel_layer
                from asgiref.sync import async_to_sync
                from matching.serializers import ChatMessageSerializer
                channel_layer = get_channel_layer()
                room_group_name = f'chat_{match.id}'
                serializer = ChatMessageSerializer(chat_message, context={'request': request})
                async_to_sync(channel_layer.group_send)(
                    room_group_name,
                    {
                        'type': 'chat_message',
                        'message': serializer.data
                    }
                )
                print(f"[DEBUG] WebSocket chat_message event sent for message ID {chat_message.id}")
            except Exception as ws_exc:
                print(f"[ERROR] Failed to broadcast WebSocket chat_message: {ws_exc}")
            if chat_message.media:
                # Robustly print media URL for both images and videos
                media_url = serializer.data.get('media')
                print(f"[DEBUG] Media URL: {media_url}")
        except ValidationError as ve:
            print(f"[ERROR] ValidationError during media save: {ve}")
            print(traceback.format_exc())
            return Response({'error': f'Invalid media file: {str(ve)}'}, status=400)
        except Exception as e:
            import cloudinary
            import cloudinary.uploader
            # Try to distinguish Cloudinary errors
            if 'cloudinary' in str(type(e)).lower() or isinstance(e, (cloudinary.exceptions.Error,)):
                print(f"[ERROR] Cloudinary error during media save: {e}")
                print(traceback.format_exc())
                return Response({'error': 'Cloud storage error: ' + str(e)}, status=500)
            elif 'cannot identify image file' in str(e).lower() or 'PIL' in str(type(e)):
                print(f"[ERROR] Pillow error during media save: {e}")
                print(traceback.format_exc())
                return Response({'error': 'Invalid image file or unsupported media type.'}, status=400)
            else:
                print(f"[DEBUG] Error creating message: {e}")
                print(traceback.format_exc())
                return Response({'error': f'Failed to create message: {str(e)}'}, status=500)

        serializer = ChatMessageSerializer(chat_message, context={'request': request})
        print(f"[DEBUG] Serializer output: {serializer.data}")
        print("[DEBUG] Message sent successfully")
        # FCM push for new message
        if getattr(receiver, 'fcm_token', None):
            from matching.utils.notifications import send_fcm_push_notification
            push_body = message if message else "You have a new message!"
            # WhatsApp-like: title = sender's name, body = message or media preview
            notification_title = sender.username
            if media_type == 'image':
                notification_body = '📷 Photo'
            elif media_type == 'video':
                notification_body = '🎥 Video'
            elif media_type == 'file':
                notification_body = '📎 File'
            else:
                notification_body = message if message else "You have a new message!"
            send_fcm_push_notification(
                receiver.fcm_token,
                notification_title,
                notification_body,
                data={
                    'type': 'chat_message',
                    'sender_username': sender.username,
                    'body': message,
                    'media_type': media_type or '',
                    'matchId': match.id,
                    'userId': sender.id if receiver == request.user else receiver.id,
                    'sender_photo': str(sender.profile_photo.url) if sender.profile_photo else ''
                }
            )
            return Response(serializer.data, status=201)


class DeleteMessageView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        message_id = request.data.get('message_id')
        if not message_id:
            return Response({'error': 'message_id is required.'}, status=400)
        try:
            message_id_int = int(message_id)
        except (TypeError, ValueError):
            return Response({'error': "Invalid message_id: must be an integer."}, status=400)
        try:
            message = ChatMessage.objects.get(id=message_id_int)
        except ChatMessage.DoesNotExist:
            return Response({'error': 'Message not found.'}, status=404)
        if message.sender != user:
            return Response({'error': 'You can only delete your own messages.'}, status=403)
        # Check if message has media
        has_media = bool(message.media)
        # Delete the message
        message.delete()
        # Notify via WebSocket if available
        try:
            from channels.layers import get_channel_layer
            from asgiref.sync import async_to_sync
            channel_layer = get_channel_layer()
            room_group_name = f'chat_{message.match_id}'
            async_to_sync(channel_layer.group_send)(
                room_group_name,
                {
                    'type': 'message_deleted',
                    'message_id': message_id,
                    'sender_id': user.id
                }
            )
        except Exception as e:
            print(f"Error sending WebSocket notification: {e}")
        return Response({'status': 'deleted', 'had_media': has_media}, status=200)


class BulkDeleteMessagesView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        message_ids = request.data.get('message_ids')
        if not message_ids or not isinstance(message_ids, list):
            return Response({'error': 'message_ids (list) is required.'}, status=400)
        deleted_ids = []
        invalid_ids = []
        for mid in message_ids:
            try:
                mid_int = int(mid)
            except (TypeError, ValueError):
                invalid_ids.append(mid)
                continue
            try:
                msg = ChatMessage.objects.get(id=mid_int)
                if msg.sender == user:
                    msg.delete()
                    deleted_ids.append(mid_int)
                else:
                    invalid_ids.append(mid)
            except ChatMessage.DoesNotExist:
                invalid_ids.append(mid)
        return Response({
            'deleted_ids': deleted_ids,
            'invalid_ids': invalid_ids,
            'deleted_count': len(deleted_ids)
        }, status=200)

        user = request.user
        message_id = request.data.get('message_id')
        if not message_id:
            return Response({'error': 'message_id is required.'}, status=400)
        try:
            message_id_int = int(message_id)
        except (TypeError, ValueError):
            return Response({'error': "Invalid message_id: must be an integer."}, status=400)
        try:
            message = ChatMessage.objects.get(id=message_id_int)
        except ChatMessage.DoesNotExist:
            return Response({'error': 'Message not found.'}, status=404)
        if message.sender != user:
            return Response({'error': 'You can only delete your own messages.'}, status=403)
            
        # Check if message has media
        has_media = bool(message.media)
        media_url = str(message.media) if has_media else None
        
        # Delete the message
        message.delete()
        
        # Notify via WebSocket if available
        try:
            from channels.layers import get_channel_layer
            from asgiref.sync import async_to_sync
            channel_layer = get_channel_layer()
            room_group_name = f'chat_{message.match_id}'
            
            # Send message deletion event to the group
            async_to_sync(channel_layer.group_send)(
                room_group_name,
                {
                    'type': 'message_deleted',
                    'message_id': message_id,
                    'sender_id': user.id
                }
            )
        except Exception as e:
            print(f"Error sending WebSocket notification: {e}")
        
        return Response({'status': 'deleted', 'had_media': has_media}, status=200)

class MarkMessageDeliveredView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        message_id = request.data.get('message_id')

        if not message_id:
            return Response({'error': 'message_id is required.'}, status=400)

        try:
            message = ChatMessage.objects.get(id=message_id, receiver=user)
            message.status = 'delivered'
            
            # Enhanced debug logging before save
            import logging
            media_str = str(message.media) if message.media else 'None'
            media_len = len(media_str) if message.media else 0
            
            logging.warning(f"[DEBUG] MarkDelivered: message_id={message.id}, status='{message.status}' (len={len(message.status)}), media_type='{message.media_type}' (len={len(str(message.media_type)) if message.media_type else 0})")
            logging.warning(f"[DEBUG] MarkDelivered: media type={type(message.media)}, media length={media_len}")
            
            # If media string is very long, log a truncated version
            if media_len > 100:
                logging.warning(f"[DEBUG] MarkDelivered: media (truncated)='{media_str[:50]}...{media_str[-50:]}'") 
            else:
                logging.warning(f"[DEBUG] MarkDelivered: media='{media_str}'")
                
            message.save()
            return Response({'status': 'delivered'}, status=200)
        except ChatMessage.DoesNotExist:
            return Response({'error': 'Message not found.'}, status=404)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def clear_chat(request):
    user = request.user
    match_id = request.data.get('match_id')

    if not match_id:
        return Response({'error': 'match_id is required.'}, status=400)

    try:
        # Verify user is part of the match
        match = Match.objects.get(id=match_id, is_unlocked=True)
        if user.id not in [match.user1_id, match.user2_id]:
            return Response({'error': 'You are not part of this match.'}, status=403)

        # Delete all messages in the match
        deleted_count = ChatMessage.objects.filter(match_id=match_id).delete()[0]
        return Response({'message': f'{deleted_count} messages deleted.'}, status=200)
    except Match.DoesNotExist:
        return Response({'error': 'Match not found.'}, status=404)
