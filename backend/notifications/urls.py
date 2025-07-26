from django.urls import path
from .views import NotificationListView, MarkNotificationReadView, UserOnlineStatusView

urlpatterns = [
    # GET /api/notifications/ → list all notifications
    path('', NotificationListView.as_view(), name='notification_list'),
    # POST /api/notifications/mark-read/ → mark one as read
    path('mark-read/', MarkNotificationReadView.as_view(), name='notification_mark_read'),
    # GET /api/notifications/online-status/<user_id>/ → check if user is online
    path('online-status/<int:user_id>/', UserOnlineStatusView.as_view(), name='user_online_status'),
] 