from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from users.auth import DualAuthentication
from .models import Notification
from .serializers import NotificationSerializer
from django.utils import timezone
from datetime import timedelta
from django.core.cache import cache
from matching.models import Match

class NotificationListView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        notifications = Notification.objects.filter(user=request.user).order_by('-created_at')[:50]
        unread_count = Notification.objects.filter(user=request.user, is_read=False).count()
        serializer = NotificationSerializer(notifications, many=True)
        return Response({
            'notifications': serializer.data,
            'unread_count': unread_count
        })

    def post(self, request):
        # Mark notifications as read
        notification_ids = request.data.get('notification_ids', [])
        if notification_ids:
            Notification.objects.filter(
                id__in=notification_ids,
                user=request.user
            ).update(is_read=True)
        return Response({'status': 'success'})


class MarkNotificationReadView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        notification_id = request.data.get('id')
        if notification_id:
            try:
                notification = Notification.objects.get(id=notification_id, user=request.user)
                notification.is_read = True
                notification.save()
                return Response({'status': 'success'})
            except Notification.DoesNotExist:
                return Response({'error': 'Notification not found'}, status=404)
        return Response({'error': 'Notification ID required'}, status=400)


class OnlineStatusView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request, user_id):
        """Check if a specific user is online"""
        # Presence is tracked per-match. Resolve the match between requester and target user.
        is_online = False
        match = (
            Match.objects.filter(is_unlocked=True, user1_id=request.user.id, user2_id=user_id).first()
            or Match.objects.filter(is_unlocked=True, user2_id=request.user.id, user1_id=user_id).first()
            or Match.objects.filter(user1_id=request.user.id, user2_id=user_id).first()
            or Match.objects.filter(user2_id=request.user.id, user1_id=user_id).first()
        )
        if match:
            cache_key = f'chat_online_{match.id}_{user_id}'
            is_online = bool(cache.get(cache_key, False))

        # You can add more sophisticated online status logic here
        # For example, check last activity timestamp
        from users.models import CustomUser
        try:
            user = CustomUser.objects.get(id=user_id)
            last_seen = None
            
            # If not online, you could check their last activity
            # This would require adding a last_activity field to your user model
            if not is_online and hasattr(user, 'last_activity'):
                last_seen = user.last_activity
                
            return Response({
                'online': is_online,
                'last_seen': last_seen,
                'user_id': user_id
            })
        except CustomUser.DoesNotExist:
            return Response({'error': 'User not found'}, status=404) 