from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import IsAuthenticated
from .models import Notification
from .serializers import NotificationSerializer
from django.http import JsonResponse
import sys
sys.path.append('..')
from notifications.consumers import online_users

class NotificationListView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        """
        Returns all notifications for the logged-in user, most recent first.
        Also includes a count of unread notifications.
        """
        notifications = Notification.objects.filter(user=request.user).order_by('-created_at')
        serializer = NotificationSerializer(notifications, many=True)
        unread_count = notifications.filter(is_read=False).count()
        return Response({
            'notifications': serializer.data,
            'unread_count': unread_count
        }, status=status.HTTP_200_OK)

class MarkNotificationReadView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        """
        Marks a notification as read for the logged-in user.
        """
        notification_id = request.data.get('id')
        if not notification_id:
            return Response({'error': 'Notification id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            notification = Notification.objects.get(id=notification_id, user=request.user)
            notification.is_read = True
            notification.save()
            return Response({'success': True}, status=status.HTTP_200_OK)
        except Notification.DoesNotExist:
            return Response({'error': 'Notification not found.'}, status=status.HTTP_404_NOT_FOUND)

class UserOnlineStatusView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request, user_id):
        """
        Returns whether the user with user_id is online.
        """
        try:
            user_id_int = int(user_id)
        except Exception:
            return Response({'error': 'Invalid user_id'}, status=status.HTTP_400_BAD_REQUEST)
        is_online = user_id_int in online_users
        return Response({'online': is_online}, status=status.HTTP_200_OK) 