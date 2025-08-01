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
        
    def _clean_cloudinary_public_id(self, public_id):
        """Helper method to clean and normalize Cloudinary public_id
        Removes any repeated upload path segments that might cause malformed URLs
        """
        if not public_id:
            return public_id
            
        original_public_id = public_id
        
        # Clean and normalize the public_id by removing any existing prefixes
        # that might cause duplication when constructing the URL
        prefixes_to_remove = [
            'auto/upload/', 
            'video/upload/', 
            'image/upload/',
            'v1/auto/upload/',
            'v1/video/upload/',
            'v1/image/upload/'
        ]
        
        # Repeatedly clean until no more prefixes are found
        cleaned = True
        while cleaned:
            cleaned = False
            for prefix in prefixes_to_remove:
                if public_id.startswith(prefix):
                    public_id = public_id[len(prefix):]
                    cleaned = True
                # Also check for prefixes in the middle of the string
                elif '/'+prefix in public_id:
                    parts = public_id.split('/'+prefix, 1)
                    public_id = parts[0] + '/' + parts[1]
                    cleaned = True
        
        # Log if we fixed a malformed public_id
        if original_public_id != public_id:
            import logging
            logging.warning(f"[SERIALIZER DEBUG] Malformed public_id detected and fixed: '{original_public_id}' -> '{public_id}'")
            
        return public_id
        
    def _clean_cloudinary_url(self, url, media_type=None):
        """Helper method to clean and normalize Cloudinary URLs
        Fixes malformed URLs with repeated segments and ensures correct resource type
        """
        if not url or 'cloudinary.com' not in url:
            return url
            
        original_url = url
        
        # Always use HTTPS
        if url.startswith('http://'):
            url = url.replace('http://', 'https://', 1)
        
        # Fix malformed Cloudinary URLs with repeated segments
        if 'res.cloudinary.com' in url:
            # Extract the cloud name and resource type
            import re
            match = re.search(r'https://res\.cloudinary\.com/([^/]+)/([^/]+)/upload/', url)
            
            if match:
                cloud_name = match.group(1)
                resource_type = match.group(2)  # 'image', 'video', or 'auto'
                
                # Extract everything after the last '/upload/'
                public_id_match = re.search(r'/upload/(.+)$', url)
                if public_id_match:
                    public_id = public_id_match.group(1)
                    
                    # Clean the public_id
                    public_id = self._clean_cloudinary_public_id(public_id)
                    
                    # Determine correct resource type for videos
                    if media_type == 'video':
                        resource_type = 'video'
                    elif resource_type == 'auto' and media_type == 'video':
                        resource_type = 'video'
                    
                    # Reconstruct the URL with the cleaned public_id
                    url = f"https://res.cloudinary.com/{cloud_name}/{resource_type}/upload/{public_id}"
        
        # Log if we fixed a malformed URL
        if original_url != url:
            import logging
            logging.warning(f"[SERIALIZER DEBUG] Malformed URL detected and fixed: '{original_url}' -> '{url}'")
            
        return url

    def get_media(self, obj):
        # DEBUG: Print all relevant info for diagnostics
        import logging
        try:
            logging.warning(f"[SERIALIZER DEBUG] get_media: message_id={getattr(obj, 'id', None)}, media={getattr(obj, 'media', None)}, media_type={getattr(obj, 'media_type', None)}")
        except Exception as e:
            logging.error(f"[SERIALIZER DEBUG] Error logging media info: {e}")
        """
        Return clean Cloudinary URL for media field.
        Handles CloudinaryField, legacy string URLs, and FileField double-URL issues.
        Ensures correct Cloudinary video URL if media_type is 'video'.
        """
        if not obj.media:
            return None
            
        # Get media_type for proper URL construction
        media_type = getattr(obj, 'media_type', None)
            
        try:
            # Case 1: If media is a Cloudinary public_id (not a full URL)
            if isinstance(obj.media, str) and not obj.media.startswith(('http://', 'https://')):
                public_id = obj.media
                
                # Clean the public_id to remove any problematic prefixes
                public_id = self._clean_cloudinary_public_id(public_id)
                
                # Get cloud name from Django settings
                from django.conf import settings
                cloud_name = None
                
                # Try to get cloud name from CLOUDINARY_STORAGE settings
                if hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE:
                    cloud_name = settings.CLOUDINARY_STORAGE.get('CLOUD_NAME')
                
                # Fallback to direct settings attribute
                if not cloud_name:
                    cloud_name = getattr(settings, 'CLOUDINARY_CLOUD_NAME', None)
                
                # Last fallback to environment variable
                if not cloud_name:
                    import os
                    cloud_name = os.environ.get('CLOUDINARY_CLOUD_NAME')
                
                if cloud_name:
                    # For video, construct the correct Cloudinary video URL
                    if media_type == 'video':
                        url = f"https://res.cloudinary.com/{cloud_name}/video/upload/{public_id}"
                        return url
                    # For image, construct the correct Cloudinary image URL
                    else:
                        url = f"https://res.cloudinary.com/{cloud_name}/image/upload/{public_id}"
                        return url
                        
            # Case 2: Direct string URL (already absolute or relative)
            if isinstance(obj.media, str):
                url = obj.media
                
                # Clean URL from common issues
                if '/media/https://res.cloudinary.com/' in url:
                    url = url.split('/media/')[-1]
                elif url.startswith('/media/') and ('cloudinary.com' in url):
                    url = url[7:]
                
                # If it's a Cloudinary URL, clean it
                if 'cloudinary.com' in url:
                    url = self._clean_cloudinary_url(url, media_type)
                
                # Handle relative URLs
                if not url.startswith(('http://', 'https://')):
                    request = self.context.get('request')
                    if request:
                        url = request.build_absolute_uri(url)
                        if url.startswith('http://'):
                            url = url.replace('http://', 'https://', 1)
                
                return url
                
            # Case 3: CloudinaryField or FileField with .url
            elif hasattr(obj.media, 'url'):
                url = obj.media.url
                
                # Clean URL from common issues
                if '/media/https://res.cloudinary.com/' in url:
                    url = url.split('/media/')[-1]
                elif url.startswith('/media/') and ('cloudinary.com' in url):
                    url = url[7:]
                
                # If it's a Cloudinary URL, clean it
                if 'cloudinary.com' in url:
                    url = self._clean_cloudinary_url(url, media_type)
                
                # Handle relative URLs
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