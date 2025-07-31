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

    import re
    import logging
    from django.conf import settings
    import os

    def get_media(self, obj):
        """
        Return clean Cloudinary URL for media field.
        Ensures correct resource type (video/image/auto) based on media_type.
        """
        if not obj.media:
            return None
        try:
            # Get cloud name from settings
            cloud_name = self._get_cloud_name()
            if not cloud_name:
                logging.error("[ChatMessageSerializer.get_media] CLOUDINARY_CLOUD_NAME not found in settings")
                return None
            # Extract public_id from various possible formats
            public_id = self._extract_public_id(obj.media)
            if not public_id:
                logging.error(f"[ChatMessageSerializer.get_media] Could not extract public_id from media: {obj.media}")
                return None
            # Determine resource type based on media_type
            resource_type = self._get_resource_type(getattr(obj, 'media_type', None))
            # Construct the correct Cloudinary URL
            url = f"https://res.cloudinary.com/{cloud_name}/{resource_type}/upload/{public_id}"
            logging.info(f"[ChatMessageSerializer.get_media] Generated URL: {url} for media_type: {getattr(obj, 'media_type', None)}")
            return url
        except Exception as e:
            logging.error(f"[ChatMessageSerializer.get_media] Error processing media for message {getattr(obj, 'id', None)}: {e}")
            return None

    def _get_cloud_name(self):
        from django.conf import settings
        import os
        if hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE:
            cloud_name = settings.CLOUDINARY_STORAGE.get('CLOUD_NAME')
            if cloud_name:
                return cloud_name
        cloud_name = getattr(settings, 'CLOUDINARY_CLOUD_NAME', None)
        if cloud_name:
            return cloud_name
        return os.environ.get('CLOUDINARY_CLOUD_NAME')

    def _extract_public_id(self, media_field):
        import re
        # Case 1: Already a public_id (no URL format)
        if isinstance(media_field, str) and not media_field.startswith(('http://', 'https://', '/media/')):
            return media_field
        # Case 2: String URL
        if isinstance(media_field, str):
            url = media_field
        # Case 3: FileField/CloudinaryField with .url attribute
        elif hasattr(media_field, 'url'):
            url = media_field.url
        else:
            return None
        # Clean up double URL issues
        if '/media/https://res.cloudinary.com/' in url:
            url = url.split('/media/')[-1]
        elif url.startswith('/media/') and 'cloudinary.com' in url:
            url = url[7:]
        # Extract public_id from Cloudinary URL patterns
        cloudinary_pattern = r'https?://res\.cloudinary\.com/[^/]+/(?:image|video|auto)/upload/(.+?)(?:\?|$)'
        match = re.search(cloudinary_pattern, url)
        if match:
            return match.group(1)
        cloudinary_pattern_no_type = r'https?://res\.cloudinary\.com/[^/]+/upload/(.+?)(?:\?|$)'
        match = re.search(cloudinary_pattern_no_type, url)
        if match:
            return match.group(1)
        if url.startswith('/'):
            return url.split('/')[-1]
        return None

    def _get_resource_type(self, media_type):
        if media_type == 'video':
            return 'video'
        elif media_type == 'image':
            return 'image'
        else:
            return 'auto'  # Let Cloudinary determine

        """
        Return clean Cloudinary URL for media field.
        Handles CloudinaryField, legacy string URLs, and FileField double-URL issues.
        Ensures correct Cloudinary video URL if media_type is 'video'.
        """
        if not obj.media:
            return None
        try:
            # If media is a Cloudinary public_id (not a full URL)
            if isinstance(obj.media, str) and not obj.media.startswith(('http://', 'https://')):
                public_id = obj.media
                url = obj.media
                if '/media/https://res.cloudinary.com/' in url:
                    url = url.split('/media/')[-1]
                elif url.startswith('/media/') and ('cloudinary.com' in url):
                    url = url[7:]
                if 'cloudinary.com' in url and url.startswith('http://'):
                    url = url.replace('http://', 'https://', 1)
                if not url.startswith(('http://', 'https://')):
                    request = self.context.get('request')
                    if request:
                        url = request.build_absolute_uri(url)
                        if url.startswith('http://'):
                            url = url.replace('http://', 'https://', 1)
                return url
            elif hasattr(obj.media, 'url'):
                url = obj.media.url
                if '/media/https://res.cloudinary.com/' in url:
                    url = url.split('/media/')[-1]
                elif url.startswith('/media/') and ('cloudinary.com' in url):
                    url = url[7:]
                if not url.startswith(('http://', 'https://')):
                    request = self.context.get('request')
                    if request:
                        url = request.build_absolute_uri(url)
                if url.startswith('http://'):
                    url = url.replace('http://', 'https://', 1)
                return url
            else:
                import logging
                logging.error(f"[ChatMessageSerializer.get_media] Unexpected media type: {type(obj.media)} for message {obj.id}")
                return None
        except Exception as e:
            import logging
            logging.error(f"[ChatMessageSerializer.get_media] Error processing media for message {obj.id}: {e}")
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