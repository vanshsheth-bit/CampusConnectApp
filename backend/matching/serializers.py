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
        # DEBUG: Print all relevant info for diagnostics
        import logging
        """
        Always return the correct Cloudinary URL based on media_type.
        Extracts public_id from any form of media field and reconstructs the proper URL.
        """
        if not obj.media:
            return None
        
        import re
        from django.conf import settings
        
        # Get cloud name from settings
        cloud_name = getattr(settings, 'CLOUDINARY_CLOUD_NAME', None)
        if not cloud_name:
            # Fallback: return original media if no cloud name configured
            return str(obj.media) if obj.media else None
        
        # Extract public_id from various input formats
        public_id = None
        media_str = str(obj.media)
        
        # Case 1: Full Cloudinary URL - extract public_id
        cloudinary_pattern = r'https?://res\.cloudinary\.com/[^/]+/(?:image|video|auto)/upload/(?:v\d+/)?(.+?)(?:\.[a-zA-Z0-9]+)?(?:\?.*)?$'
        match = re.search(cloudinary_pattern, media_str)
        
        if match:
            # Extract public_id from full Cloudinary URL
            public_id = match.group(1)
        elif media_str.startswith(('http://', 'https://')):
            # Non-Cloudinary URL - return as is (edge case)
            return media_str
        else:
            # Case 2: Already a public_id or relative path
            public_id = media_str
        
        # Clean up public_id (remove any leading/trailing slashes or whitespace)
        if public_id:
            public_id = public_id.strip().strip('/')
        
        if not public_id:
                    cloud_name = settings.CLOUDINARY_STORAGE.get('CLOUD_NAME')
                if not cloud_name:
                    cloud_name = getattr(settings, 'CLOUDINARY_CLOUD_NAME', None)
                if not cloud_name:
                    import os
                    cloud_name = os.environ.get('CLOUDINARY_CLOUD_NAME')
                if cloud_name:
                    if hasattr(obj, 'media_type') and obj.media_type == 'video':
                        url = f"https://res.cloudinary.com/{cloud_name}/video/upload/{public_id}"
                    else:
                        url = f"https://res.cloudinary.com/{cloud_name}/image/upload/{public_id}"
                    # Remove any /auto/upload/ or other repeated/malformed segments
                    url = re.sub(r'/auto/upload/', '/video/upload/' if (hasattr(obj, 'media_type') and obj.media_type == 'video') else '/image/upload/', url)
                    url = re.sub(r'((?:video|image|media)/upload/)+(?![^/]*upload/)', lambda m: m.group(1).split('/')[0] + '/upload/', url)
                    url = re.sub(r'(/upload/)+', '/upload/', url)
                    url = re.sub(r'(/v1/)+', '/v1/', url)
                    url = re.sub(r'^/media/(https://res\.cloudinary\.com/)', r'\1', url)
                    if url.startswith('http://'):
                        url = url.replace('http://', 'https://', 1)
                    logging.warning(f"[SERIALIZER DEBUG FINAL] get_media: message_id={getattr(obj, 'id', None)}, media_type={getattr(obj, 'media_type', None)}, media={getattr(obj, 'media', None)}, FINAL_URL={url}")
                    return url
            # Case 1: Direct string URL (already absolute)
            if isinstance(obj.media, str):
                url = obj.media
                # --- PATCH: If this is a Cloudinary URL, always normalize to correct type ---
                from urllib.parse import urlparse
                parsed = urlparse(url)
                import re
                if 'res.cloudinary.com' in url:
                    # Extract public_id and resource_type
                    match = re.search(r'/upload/(?:v\d+/)?(?P<public_id>.+)$', url)
                    public_id = match.group('public_id') if match else None
                    # Get cloud_name from URL if possible
                    cloud_name = None
                    match_cloud = re.search(r'res\.cloudinary\.com/([^/]+)/', url)
                    if match_cloud:
                        cloud_name = match_cloud.group(1)
                    if not cloud_name:
                        from django.conf import settings
                        cloud_name = getattr(settings, 'CLOUDINARY_CLOUD_NAME', None)
                    if hasattr(obj, 'media_type') and obj.media_type == 'video':
                        url = f"https://res.cloudinary.com/{cloud_name}/video/upload/{public_id}"
                    else:
                        url = f"https://res.cloudinary.com/{cloud_name}/image/upload/{public_id}"
                url = re.sub(r'((?:video|image|auto|media)/upload/)+(?![^/]*upload/)', lambda m: m.group(1).split('/')[0] + '/upload/', url)
                url = re.sub(r'(/upload/)+', '/upload/', url)
                url = re.sub(r'(/v1/)+', '/v1/', url)
                url = re.sub(r'^/media/(https://res\.cloudinary\.com/)', r'\1', url)
                if url.startswith('http://'):
                    url = url.replace('http://', 'https://', 1)
                if not url.startswith(('http://', 'https://')):
                    request = self.context.get('request')
                    if request:
                        url = request.build_absolute_uri(url)
                        if url.startswith('http://'):
                            url = url.replace('http://', 'https://', 1)
                logging.warning(f"[SERIALIZER DEBUG FINAL] get_media: message_id={getattr(obj, 'id', None)}, media_type={getattr(obj, 'media_type', None)}, media={getattr(obj, 'media', None)}, FINAL_URL={url}")
                return url
            # Case 2: CloudinaryField or FileField with .url
            elif hasattr(obj.media, 'url'):
                url = obj.media.url
                url = re.sub(r'^/media/(https://res\.cloudinary\.com/)', r'\1', url)
                if url.startswith('http://'):
                    url = url.replace('http://', 'https://', 1)
                if not url.startswith(('http://', 'https://')):
                    request = self.context.get('request')
                    if request:
                        url = request.build_absolute_uri(url)
                return url
            else:
                logging.error(f"[ChatMessageSerializer.get_media] Unexpected media type: {type(obj.media)} for message {obj.id}")
                return None
        except Exception as e:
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