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

        try:
            partner = CustomUser.objects.get(id=partner_id)
        except CustomUser.DoesNotExist:
            return Response({'error': 'Receiver not found.'}, status=404)

        is_blocked_by_me = Block.objects.filter(blocker=request.user, blocked=partner).exists()
        has_blocked_me = Block.objects.filter(blocker=partner, blocked=request.user).exists()
        if is_blocked_by_me or has_blocked_me:
            return Response({
                'detail': 'You cannot chat with this user.',
                'is_blocked_by_me': is_blocked_by_me,
                'has_blocked_me': has_blocked_me
            }, status=403)

        messages = ChatMessage.objects.filter(
            (models.Q(sender=user, receiver_id=partner_id) |
             models.Q(sender_id=partner_id, receiver=user))
        ).order_by('timestamp')

        serializer = MessageSerializer(messages, many=True, context={'request': request})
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

        if not receiver_id or (not message and not media):
            return Response({'error': 'receiver_id and message or media are required.'}, status=400)

        try:
            receiver = User.objects.get(id=receiver_id)
        except User.DoesNotExist:
            return Response({'error': 'Receiver not found.'}, status=404)

        is_blocked_by_me = Block.objects.filter(blocker=sender, blocked=receiver).exists()
        has_blocked_me = Block.objects.filter(blocker=receiver, blocked=sender).exists()
        if is_blocked_by_me or has_blocked_me:
            return Response({
                'detail': 'You cannot chat with this user.',
                'is_blocked_by_me': is_blocked_by_me,
                'has_blocked_me': has_blocked_me
            }, status=403)

        # ✅ Enforce unlock rule
        is_paid = PaymentUnlock.objects.filter(user=sender, target_user=receiver).exists()
        is_xp = XPUnlock.objects.filter(user=sender, target_user=receiver).exists()

        # You can optionally also check if `match.is_unlocked` is True (from Match model)
        try:
            user_ids = sorted([sender.id, receiver.id])
            match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
        except Match.DoesNotExist:
            return Response({'error': 'Match not found.'}, status=404)

        if not (is_paid or is_xp or match.is_unlocked):
            return Response({'error': 'Chat is locked. Unlock with XP or Payment.'}, status=403)

        # ✅ Create message
        chat_message = ChatMessage.objects.create(
            sender=sender,
            receiver=receiver,
            message=message,
            match_id=match.id,
            media=media if media else None,
            media_type=media_type if media else None
        )
        serializer = ChatMessageSerializer(chat_message, context={'request': request})
        return Response(serializer.data, status=201)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def clear_chat(request):
    user = request.user
    match_id = request.data.get('match_id')
    if not match_id:
        return Response({'error': 'match_id is required.'}, status=400)
    # Only allow clearing chat for matches the user is part of
    from matching.models import Match, ChatMessage
    try:
        match = Match.objects.get(id=match_id)
        if match.user1 != user and match.user2 != user:
            return Response({'error': 'Not authorized.'}, status=403)
    except Match.DoesNotExist:
        return Response({'error': 'Match not found.'}, status=404)
    ChatMessage.objects.filter(match_id=match_id).delete()
    return Response({'success': True})
