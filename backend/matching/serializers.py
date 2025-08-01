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
        """
        Return clean Cloudinary URL for media field.
        Handles CloudinaryField, legacy string URLs, and FileField double-URL issues.
        Ensures correct Cloudinary video/image URL, strips repeated segments, never returns malformed URLs.
        """
        import logging
        import re
        from django.conf import settings
        import os

        # Log for debugging
        try:
            logging.warning(f"[SERIALIZER DEBUG] get_media: message_id={getattr(obj, 'id', None)}, media={getattr(obj, 'media', None)}, media_type={getattr(obj, 'media_type', None)}")
        except Exception as e:
            logging.error(f"[SERIALIZER DEBUG] Error logging media info: {e}")

        if not obj.media:
            return None

        try:
            # Get cloud name from settings or environment
            cloud_name = None
            if hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE:
                cloud_name = settings.CLOUDINARY_STORAGE.get('CLOUD_NAME')
            if not cloud_name:
                cloud_name = getattr(settings, 'CLOUDINARY_CLOUD_NAME', None)
            if not cloud_name:
                cloud_name = os.environ.get('CLOUDINARY_CLOUD_NAME')

            if not cloud_name:
                logging.error("[ChatMessageSerializer.get_media] Cloudinary cloud name not found in settings")
                return None

            # Determine media type
            media_type = 'image'  # Default to image
            if hasattr(obj, 'media_type') and obj.media_type == 'video':
                media_type = 'video'

            # Extract public_id from various formats
            public_id = None

            # Case 1: If media is already a public_id string (not a full URL)
            if isinstance(obj.media, str):
                if not obj.media.startswith(('http://', 'https://')):
                    # It's already a public_id
                    public_id = obj.media
                else:
                    # It's a URL, extract the public_id
                    # First, clean any repeated segments
                    clean_url = obj.media
                    # Replace http with https
                    if clean_url.startswith('http://'):
                        clean_url = clean_url.replace('http://', 'https://', 1)
                    
                    # Extract public_id from URL
                    # Pattern to match: https://res.cloudinary.com/<cloud_name>/(image|video|auto)/upload/[v1/][folder/]<public_id>
                    url_pattern = rf'https://res\.cloudinary\.com/[^/]+/(?:image|video|auto|media)/upload/(?:v\d+/)?(.+)'
                    match = re.search(url_pattern, clean_url)
                    if match:
                        public_id = match.group(1)
                    else:
                        # If we can't extract a public_id, use the whole string after the last slash
                        public_id = clean_url.split('/')[-1]

            # Case 2: CloudinaryField with url attribute
            elif hasattr(obj.media, 'url'):
                url = obj.media.url
                # Extract public_id from CloudinaryField URL
                url_pattern = rf'https://res\.cloudinary\.com/[^/]+/(?:image|video|auto|media)/upload/(?:v\d+/)?(.+)'
                match = re.search(url_pattern, url)
                if match:
                    public_id = match.group(1)
                else:
                    # If we can't extract a public_id, use the whole URL
                    return url

            # Case 3: CloudinaryField with public_id attribute
            elif hasattr(obj.media, 'public_id'):
                public_id = obj.media.public_id

            # If we have a public_id, construct a clean URL
            if public_id:
                # Remove any repeated upload segments from public_id
                public_id = re.sub(r'(auto|media)/upload/', '', public_id)
                
                # Construct the final URL
                url = f"https://res.cloudinary.com/{cloud_name}/{media_type}/upload/{public_id}"
                
                # Final cleanup to ensure no repeated segments
                url = re.sub(r'((?:video|image|auto|media)/upload/)+', f'{media_type}/upload/', url)
                url = re.sub(r'(/upload/)+', '/upload/', url)
                url = re.sub(r'(/v1/)+', '/v1/', url)
                
                return url
            else:
                logging.error(f"[ChatMessageSerializer.get_media] Could not extract public_id from media: {obj.media}")
                return None

        except Exception as e:
            logging.error(f"[ChatMessageSerializer.get_media] Error processing media for message {getattr(obj, 'id', 'unknown')}: {e}")
            import traceback
            logging.error(traceback.format_exc())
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