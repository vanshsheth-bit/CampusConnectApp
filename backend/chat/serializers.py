from rest_framework import serializers
from matching.models import ChatMessage
from matching.serializers import ChatMessageSerializer

class MessageSerializer(ChatMessageSerializer):
    class Meta(ChatMessageSerializer.Meta):
        pass 