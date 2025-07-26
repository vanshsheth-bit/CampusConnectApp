from django.urls import path
from .views import NotificationListView, OnlineStatusView, MarkNotificationReadView

urlpatterns = [
    path('', NotificationListView.as_view(), name='notification_list'),
    path('mark-read/', MarkNotificationReadView.as_view(), name='mark_notification_read'),
    path('online-status/<int:user_id>/', OnlineStatusView.as_view(), name='online_status'),
] 