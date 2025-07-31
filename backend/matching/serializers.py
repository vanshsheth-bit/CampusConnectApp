from rest_framework import serializers
from .models import Match, SwipeHistory, UnlockHint, BoostedSuggestion, BoostQuota, ChatMessage, WhoLikedYou
from users.models import CustomUser

class MatchSerializer(serializers.ModelSerializer):
    user1_username = serializers.CharField(source='user1.username', read_only=True)
    user2_username = serializers.CharField(source='user2.username', read_only=True)
    user1_profile_photo = serializers.SerializerMethodField()
    user2_profile_photo = serializers.SerializerMethodField()

    class Meta:
        model = Match
        fields = ['id', 'user1', 'user2', 'user1_username', 'user2_username', 
                 'user1_profile_photo', 'user2_profile_photo', 'created_at', 
                 'is_unlocked', 'hint_revealed', 'half_revealed', 'full_reveal']

    def get_user1_profile_photo(self, obj):
        if obj.user1.profile_photo:
            return obj.user1.profile_photo.url
        return None

    def get_user2_profile_photo(self, obj):
        if obj.user2.profile_photo:
            return obj.user2.profile_photo.url
        return None

class SwipeHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SwipeHistory
        fields = '__all__'

class UnlockHintSerializer(serializers.ModelSerializer):
    class Meta:
        model = UnlockHint
        fields = '__all__'

class BoostedSuggestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = BoostedSuggestion
        fields = '__all__'

class BoostQuotaSerializer(serializers.ModelSerializer):
    class Meta:
        model = BoostQuota
        fields = '__all__'

class ChatMessageSerializer(serializers.ModelSerializer):
    media = serializers.SerializerMethodField()
    media_type = serializers.CharField(required=False, allow_null=True)

    class Meta:
        model = ChatMessage
        fields = ['id', 'sender', 'receiver', 'message', 'timestamp', 'match_id', 'is_read', 'status', 'media', 'media_type']

    def get_media(self, obj):
        try:
            request = self.context.get('request')
            if obj.media:
                url = getattr(obj.media, 'url', None)
                if not url:
                    return None
                # Fix double-URL bug: if url contains '/media/http' or '/media/https', strip the leading '/media/'
                if url.startswith('/media/http') or url.startswith('/media/https'):
                    import logging
                    logging.warning(f"[ChatMessageSerializer.get_media] Stripping double-URL prefix: {url}")
                    url = url[len('/media/'):]
                # If url is already absolute (starts with http/https), return as-is
                if url.startswith('http://') or url.startswith('https://'):
                    # Force HTTPS for production safety
                    if url.startswith('http://'):
                        url = url.replace('http://', 'https://', 1)
                    return url
                # If url is relative, build absolute URL if possible
                if request is not None:
                    abs_url = request.build_absolute_uri(url)
                    if abs_url.startswith('http://'):
                        abs_url = abs_url.replace('http://', 'https://', 1)
                    return abs_url
                # Fallback: just force HTTPS if needed
                if url.startswith('http://'):
                    url = url.replace('http://', 'https://', 1)
                return url
            return None
        except Exception as e:
            import logging
            logging.error(f"[ChatMessageSerializer.get_media] Error: {e}")
            return None

class WhoLikedYouSerializer(serializers.ModelSerializer):
    liker_username = serializers.CharField(source='liker.username', read_only=True)
    liker_profile_photo = serializers.SerializerMethodField()
    liker_college_name = serializers.CharField(source='liker.college_name', read_only=True)
    liker_bio = serializers.CharField(source='liker.bio', read_only=True)
    liker_hobbies = serializers.CharField(source='liker.hobbies', read_only=True)
    liker = serializers.PrimaryKeyRelatedField(source='liker.id', read_only=True)
    hint_revealed = serializers.BooleanField(read_only=True)
    
    class Meta:
        model = WhoLikedYou
        fields = [
            'id', 'liker', 'liker_username', 'liker_profile_photo', 
            'liker_college_name', 'liker_bio', 'liker_hobbies',
            'is_revealed', 'revealed_at', 'unlock_method', 'created_at',
            'hint_revealed',
        ]
    
    def get_liker_profile_photo(self, obj):
        """Return profile photo URL if revealed, else fallback to college_id_photo if available"""
        if obj.is_revealed:
            if obj.liker.profile_photo:
                return obj.liker.profile_photo.url
            elif obj.liker.college_id_photo:
                return obj.liker.college_id_photo.url
        return None
    
    def to_representation(self, instance):
        """Custom representation to hide liker identity if not revealed"""
        data = super().to_representation(instance)
        
        if not instance.is_revealed:
            # Hide all identifying information except liker ID
            data['liker_username'] = 'Someone'
            data['liker_profile_photo'] = None
            data['liker_college_name'] = None
            data['liker_bio'] = None
            data['liker_hobbies'] = None
        
        return data

class WhoLikedYouListSerializer(serializers.ModelSerializer):
    """
    Serializer for listing WhoLikedYou entries (shows count and unlock options)
    """
    total_likes = serializers.SerializerMethodField()
    revealed_count = serializers.SerializerMethodField()
    hidden_count = serializers.SerializerMethodField()
    
    class Meta:
        model = WhoLikedYou
        fields = ['total_likes', 'revealed_count', 'hidden_count']
    
    def get_total_likes(self, obj):
        """Get total number of likes received by the user"""
        user = self.context['request'].user
        return WhoLikedYou.objects.filter(liked_user=user).count()
    
    def get_revealed_count(self, obj):
        """Get number of revealed likes"""
        user = self.context['request'].user
        return WhoLikedYou.objects.filter(liked_user=user, is_revealed=True).count()
    
    def get_hidden_count(self, obj):
        """Get number of hidden likes"""
        user = self.context['request'].user
        return WhoLikedYou.objects.filter(liked_user=user, is_revealed=False).count() 