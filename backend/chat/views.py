from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from users.auth import DualAuthentication
from django.db import models
import logging

logger = logging.getLogger(__name__)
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
from chat.cache import get_last_messages, prime_cache, push_message_to_cache, invalidate_cache, get_all_unread

User = get_user_model()


class MessageHistoryView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request, partner_id):
        user = request.user
        logger.info("MessageHistory request - request.user_id=%s partner_id=%s", user.id if user.is_authenticated else 'ANON', partner_id)

        try:
            partner = CustomUser.objects.get(id=partner_id)
        except CustomUser.DoesNotExist:
            logger.debug(f"Partner with id={partner_id} does not exist.")
            return Response({'error': 'Receiver not found.'}, status=404)

        is_blocked_by_me = Block.objects.filter(blocker=request.user, blocked=partner).exists()
        has_blocked_me = Block.objects.filter(blocker=partner, blocked=request.user).exists()
        logger.debug(f"Block status check completed for user")
        if is_blocked_by_me or has_blocked_me:
            logger.info("User is blocked. Returning 403.")
            return Response({
                'detail': 'You cannot chat with this user.',
                'is_blocked_by_me': is_blocked_by_me,
                'has_blocked_me': has_blocked_me
            }, status=403)

        # Try Redis last-N cache if match exists
        try:
            uid1, uid2 = sorted([user.id, int(partner_id)])
            match = Match.objects.filter(user1_id=uid1, user2_id=uid2).first()
        except Exception:
            match = None

        if match is not None:
            try:
                cached = get_last_messages(match.id, limit=100)
            except Exception as _e:
                logger.warning(f"[Cache] get_last_messages failed: {_e}")
                cached = None
            if isinstance(cached, list) and len(cached) > 0:
                # Defensive filter: drop any optimistic/transient entries accidentally cached
                # Indicators: _isOptimistic flag or temp/opt id strings
                filtered = []
                for m in cached:
                    try:
                        mid = str(m.get('id'))
                        if m.get('_isOptimistic') is True:
                            continue
                        if mid.startswith('temp-') or mid.startswith('opt-'):
                            continue
                        filtered.append(m)
                    except Exception:
                        filtered.append(m)
                logger.info("MessageHistory - served from Redis cache, raw=%s filtered=%s", len(cached), len(filtered))
                return Response(filtered, status=200)

        messages = ChatMessage.objects.filter(
            (models.Q(sender=user, receiver_id=partner_id) |
             models.Q(sender_id=partner_id, receiver=user))
        ).order_by('timestamp')

        message_count = messages.count()
        logger.info("MessageHistory - queryset_count=%s", message_count)
        if message_count == 0:
            logger.info("MessageHistory - No messages found for this chat pair.")

        # Use the same serializer as send/WS to keep payloads consistent
        serializer = ChatMessageSerializer(messages, many=True, context={'request': request})
        # Debug log for every message
        for msg, data in zip(messages, serializer.data):
            logger.debug(f"Message ID: {msg.id}, Media Type: {data.get('media_type')}")
        # Prime Redis cache for fast subsequent opens
        try:
            if match is not None:
                prime_cache(match.id, serializer.data)
        except Exception as _e:
            logger.warning(f"[Cache] prime_cache failed: {_e}")
        return Response(serializer.data, status=200)


class SendMessageView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        sender = request.user
        receiver_id = request.data.get('receiver_id')
        message = request.data.get('message', '')
        media = request.FILES.get('media')
        media_type = request.data.get('media_type')
        temp_id = request.data.get('temp_id')  # ← ADD THIS LINE


        logger.debug(f"SendMessageView - Sender ID: {sender.id}, Receiver ID: {receiver_id}")
        logger.debug(f"Message content provided: {bool(message)}, Media provided: {bool(media)}")
        if media:
            logger.debug(f"Media file size: {media.size}")
        import mimetypes
        allowed_image_types = ['image/jpeg', 'image/png', 'image/gif']  # .jpg, .jpeg, .png, .gif
        allowed_video_types = ['video/mp4', 'video/quicktime', 'video/webm']  # .mp4, .mov, .webm
        max_image_size = 5 * 1024 * 1024  # 5MB
        max_video_size = 20 * 1024 * 1024  # 20MB
        content_type = getattr(media, 'content_type', None)
        file_size = getattr(media, 'size', 0)
        # Validate media type ONLY when a file is present; allow pure text messages
        if media:
            if media_type == 'image':
                if content_type not in allowed_image_types:
                    return Response({'error': 'Only JPG, JPEG, PNG, and GIF images are allowed.'}, status=400)
                if file_size > max_image_size:
                    return Response({'error': 'Image must be 5MB or less.'}, status=400)
            elif media_type == 'video':
                if content_type not in allowed_video_types:
                    return Response({'error': 'Only MP4, MOV, and WEBM videos are allowed.'}, status=400)
                if file_size > max_video_size:
                    return Response({'error': 'Video must be 20MB or less.'}, status=400)
            else:
                return Response({'error': 'media_type is required and must be "image" or "video" when uploading media.'}, status=400)
        # If no media provided, we accept text-only messages; further checks happen below

        if not receiver_id or (not message and not media):
            logger.warning("Missing required fields")
            return Response({'error': 'receiver_id and message or media are required.'}, status=400)

        try:
            receiver = User.objects.get(id=receiver_id)
            logger.debug(f"Receiver found: ID={receiver.id}")
        except User.DoesNotExist:
            logger.warning("Receiver not found")
            return Response({'error': 'Receiver not found.'}, status=404)

        # Check if users are blocked
        is_blocked_by_me = Block.objects.filter(blocker=sender, blocked=receiver).exists()
        has_blocked_me = Block.objects.filter(blocker=receiver, blocked=sender).exists()
        logger.debug("Block status checked for users")
        
        if is_blocked_by_me or has_blocked_me:
            logger.info("Users are blocked")
            return Response({
                'detail': 'You cannot chat with this user.',
                'is_blocked_by_me': is_blocked_by_me,
                'has_blocked_me': has_blocked_me
            }, status=403)

        # Check if there's a match between users
        try:
            user_ids = sorted([sender.id, int(receiver_id)])
            logger.debug("Looking for match between users")
            
            # First try to find any match
            match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
            logger.debug(f"Match found: ID {match.id}, Unlocked: {match.is_unlocked}")
            
            # If match exists but is not unlocked, try to unlock it
            if not match.is_unlocked:
                logger.debug("Match exists but is not unlocked, attempting to unlock...")
                
                # Check for payment unlock
                from payments.models import PaymentUnlock
                payment_unlock = PaymentUnlock.objects.filter(match=match).first()
                if payment_unlock:
                    logger.debug("Payment unlock found, unlocking match")
                    match.is_unlocked = True
                    match.save()
                else:
                    # Check for XP unlock
                    from xp.models import XPUnlock
                    xp_unlock = XPUnlock.objects.filter(match=match).first()
                    if xp_unlock:
                        logger.debug("XP unlock found, unlocking match")
                        match.is_unlocked = True
                        match.save()
                    else:
                        logger.debug("No unlock found, match remains locked")
                        return Response({'error': 'Match is not unlocked. Please unlock the match first.'}, status=403)
            
        except Match.DoesNotExist:
            logger.debug("No match found between users")
            return Response({'error': 'No match found between users.'}, status=403)
        except ValueError:
            logger.warning("Invalid receiver_id format")
            return Response({'error': 'Invalid receiver ID format.'}, status=400)

        # Create the message
        import mimetypes
        from django.core.exceptions import ValidationError
        import traceback

        # Log file info before saving
        if media:
            guessed_type, _ = mimetypes.guess_type(media.name)
            logger.debug(f"Media debug - Size: {getattr(media, 'size', 'N/A')}, Content-Type: {getattr(media, 'content_type', 'N/A')}, Guessed-Type: {guessed_type}")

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
            logger.debug(f"Message created successfully: ID {chat_message.id}")
            # Broadcast to WebSocket group for instant delivery
            try:
                from channels.layers import get_channel_layer
                from asgiref.sync import async_to_sync
                from matching.serializers import ChatMessageSerializer
                channel_layer = get_channel_layer()
                room_group_name = f'chat_{match.id}'
                serializer = ChatMessageSerializer(chat_message, context={'request': request})
                message_data = serializer.data
                if message_data.get('media'):
                    logger.info(f"Broadcasting message with media URL: {message_data.get('media')}")
                # Include temp_id in broadcast if provided by client (for optimistic replacement)
                broadcast_data = {
                    'type': 'chat_message',
                    'message': message_data,
                }
                if temp_id:
                    broadcast_data['temp_id'] = temp_id
                    logger.debug(f"Broadcasting with temp_id: {temp_id}")
                async_to_sync(channel_layer.group_send)(
                    room_group_name,
                    broadcast_data
                )
                logger.debug(f"WebSocket chat_message event sent for message ID {chat_message.id}")

                # Also notify per-user notification groups so chat list/badges update instantly
                try:
                    user_broadcast_data = {
                        'type': 'chat_message',
                        'message': message_data,
                    }
                    if temp_id:
                        user_broadcast_data['temp_id'] = temp_id
                    async_to_sync(channel_layer.group_send)(
                        f'user_{receiver.id}',
                        user_broadcast_data
                    )
                    async_to_sync(channel_layer.group_send)(
                        f'user_{sender.id}',
                        user_broadcast_data
                    )
                except Exception as _e:
                    logger.warning(f"[REST->WS] Failed to send to user notification groups: {_e}")
            except Exception as ws_exc:
                logger.error(f"Failed to broadcast WebSocket chat_message: {ws_exc}")
            if chat_message.media:
                # Robustly print media URL for both images and videos
                media_url = serializer.data.get('media')
                logger.debug("Media URL generated successfully")
        except ValidationError as ve:
            logger.error(f"ValidationError during media save: {ve}")
            logger.error(traceback.format_exc())
            return Response({'error': f'Invalid media file: {str(ve)}'}, status=400)
        except Exception as e:
            import cloudinary
            import cloudinary.uploader
            # Try to distinguish Cloudinary errors
            if 'cloudinary' in str(type(e)).lower() or isinstance(e, (cloudinary.exceptions.Error,)):
                logger.error(f"Cloudinary error during media save: {e}")
                logger.error(traceback.format_exc())
                return Response({'error': 'Cloud storage error: ' + str(e)}, status=500)
            elif 'cannot identify image file' in str(e).lower() or 'PIL' in str(type(e)):
                logger.error(f"Pillow error during media save: {e}")
                logger.error(traceback.format_exc())
                return Response({'error': 'Invalid image file or unsupported media type.'}, status=400)
            else:
                logger.error(f"Error creating message: {e}")
                logger.error(traceback.format_exc())
                return Response({'error': f'Failed to create message: {str(e)}'}, status=500)

        serializer = ChatMessageSerializer(chat_message, context={'request': request})
        # Push the freshly sent message into Redis cache so subsequent history fetches are up-to-date
        try:
            push_message_to_cache(match.id, serializer.data)
        except Exception as _e:
            logger.warning(f"[Cache] push_message_to_cache failed: {_e}")
        logger.debug("Message serialized successfully")
        logger.info("Message sent successfully")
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
            # Build absolute photo URL for rich notifications
            try:
                sender_photo_abs = request.build_absolute_uri(sender.profile_photo.url) if sender.profile_photo else ''
            except Exception:
                sender_photo_abs = str(sender.profile_photo.url) if sender.profile_photo else ''

            send_fcm_push_notification(
                receiver.fcm_token,
                notification_title,
                notification_body,
                data={
                    'type': 'chat_message',
                    'sender_username': sender.username,
                    'body': message,
                    'media_type': media_type or '',
                    # Provide both casings for broader client compatibility
                    'matchId': match.id,
                    'match_id': match.id,
                    # Always identify the chat partner (the sender) for the receiver's device
                    'userId': sender.id,
                    'user_id': sender.id,
                    'sender_id': sender.id,
                    'sender_photo': sender_photo_abs
                },
                data_only=True
            )
            return Response(serializer.data, status=201)


class DeleteMessageView(APIView):
    authentication_classes = [DualAuthentication]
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
            logger.error(f"Error sending WebSocket notification: {e}")
        # Invalidate chat cache so it refills on next open
        try:
            invalidate_cache(message.match_id)
        except Exception as _e:
            logger.warning(f"[Cache] invalidate_cache failed: {_e}")
        return Response({'status': 'deleted', 'had_media': has_media}, status=200)


class BulkDeleteMessagesView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        message_ids = request.data.get('message_ids')
        if not message_ids or not isinstance(message_ids, list):
            return Response({'error': 'message_ids (list) is required.'}, status=400)
        deleted_ids = []
        invalid_ids = []
        match_ids_to_invalidate = set()
        for mid in message_ids:
            try:
                mid_int = int(mid)
            except (TypeError, ValueError):
                invalid_ids.append(mid)
                continue
            try:
                msg = ChatMessage.objects.get(id=mid_int)
                if msg.sender == user:
                    # Track match_id before deleting so we can invalidate cache later
                    if msg.match_id is not None:
                        match_ids_to_invalidate.add(msg.match_id)
                    msg.delete()
                    deleted_ids.append(mid_int)
                else:
                    invalid_ids.append(mid)
            except ChatMessage.DoesNotExist:
                invalid_ids.append(mid)
        # Invalidate cache for any affected matches so cleared/deleted messages
        # do not reappear from Redis on next chat open.
        for mid in match_ids_to_invalidate:
            try:
                invalidate_cache(mid)
            except Exception as _e:
                logger.warning(f"[Cache] invalidate_cache failed during bulk delete for match_id={mid}: {_e}")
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
            logger.error(f"Error sending WebSocket notification: {e}")
        
        return Response({'status': 'deleted', 'had_media': has_media}, status=200)

class MarkMessageDeliveredView(APIView):
    authentication_classes = [DualAuthentication]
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

        # Invalidate chat cache so cleared messages do not reappear from Redis
        try:
            invalidate_cache(match_id)
        except Exception as _e:
            logger.warning(f"[Cache] invalidate_cache failed during clear_chat for match_id={match_id}: {_e}")

        return Response({'message': f'{deleted_count} messages deleted.'}, status=200)
    except Match.DoesNotExist:
        return Response({'error': 'Match not found.'}, status=404)


class UnreadSummaryView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user_id = request.user.id
        data = {}
        try:
            data = get_all_unread(int(user_id)) or {}
        except Exception:
            data = {}
        total = sum(int(v) for v in data.values()) if isinstance(data, dict) else 0
        return Response({'unread': data, 'total': total}, status=200)
