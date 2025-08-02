from django.urls import path
from .views import MessageHistoryView, SendMessageView, clear_chat, MarkMessageDeliveredView, DeleteMessageView, BulkDeleteMessagesView

urlpatterns = [
    path('send/', SendMessageView.as_view(), name='send_message'),
    path('history/<int:partner_id>/', MessageHistoryView.as_view(), name='message_history'),
    path('mark-delivered/', MarkMessageDeliveredView.as_view(), name='mark_message_delivered'),
    path('clear/', clear_chat, name='clear_chat'),
    path('delete/', DeleteMessageView.as_view(), name='delete_message'),
    path('bulk-delete/', BulkDeleteMessagesView.as_view(), name='bulk_delete_messages'),
]
