from django.urls import path
from .views import MessageHistoryView, SendMessageView, clear_chat, MarkMessageDeliveredView

urlpatterns = [
    path('send/', SendMessageView.as_view(), name='send_message'),
    path('history/<int:partner_id>/', MessageHistoryView.as_view(), name='message_history'),
    path('mark-delivered/', MarkMessageDeliveredView.as_view(), name='mark_message_delivered'),
    path('clear/', clear_chat, name='clear_chat'),
]
