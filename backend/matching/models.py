from django.db import models
from users.models import CustomUser
from cloudinary_storage.storage import MediaCloudinaryStorage
import os
import logging

logger = logging.getLogger(__name__)

# Create your models here.

class SwipeHistory(models.Model):
    ACTION_CHOICES = [
        ('like', 'Like'),
        ('pass', 'Pass'),
    ]
    swiper = models.ForeignKey(CustomUser, related_name='swipes_made', on_delete=models.CASCADE)
    target = models.ForeignKey(CustomUser, related_name='swipes_received', on_delete=models.CASCADE)
    action = models.CharField(max_length=4, choices=ACTION_CHOICES)
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        swiper = str(self.swiper.username) if getattr(self.swiper, 'username', None) else str(self.swiper or "")
        target = str(self.target.username) if getattr(self.target, 'username', None) else str(self.target or "")
        action = str(self.action or "")
        timestamp = str(self.timestamp or "")
        return f"{swiper} {action} {target} at {timestamp}"

class Match(models.Model):
    user1 = models.ForeignKey(CustomUser, related_name='matches_initiated', on_delete=models.CASCADE)
    user2 = models.ForeignKey(CustomUser, related_name='matches_received', on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    is_unlocked = models.BooleanField(default=False)
    hint_revealed = models.BooleanField(default=False)
    half_revealed = models.BooleanField(default=False)
    full_reveal = models.BooleanField(default=False)

    class Meta:
        unique_together = (('user1', 'user2'),)

    def save(self, *args, **kwargs):
        # Ensure user1_id < user2_id for unique identification
        if self.user1_id and self.user2_id and self.user1_id > self.user2_id:
            self.user1, self.user2 = self.user2, self.user1
        super().save(*args, **kwargs)

    def __str__(self):
        user1 = str(self.user1.username) if getattr(self.user1, 'username', None) else str(self.user1 or "")
        user2 = str(self.user2.username) if getattr(self.user2, 'username', None) else str(self.user2 or "")
        created = str(self.created_at or "")
        return f"Match: {user1} & {user2} at {created}"

class UnlockHint(models.Model):
    unlocker = models.ForeignKey(CustomUser, related_name='hints_unlocked', on_delete=models.CASCADE)
    unlocked = models.ForeignKey(CustomUser, related_name='hints_received', on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        unlocker = str(self.unlocker.username) if getattr(self.unlocker, 'username', None) else str(self.unlocker or "")
        unlocked = str(self.unlocked.username) if getattr(self.unlocked, 'username', None) else str(self.unlocked or "")
        created = str(self.created_at or "")
        return f"{unlocker} unlocked {unlocked} at {created}"

class BoostedSuggestion(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='boosted_suggestions')
    suggested_user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='boosted_for')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'suggested_user')

    def __str__(self):
        user = str(self.user.username) if getattr(self.user, 'username', None) else str(self.user or "")
        suggested_user = str(self.suggested_user.username) if getattr(self.suggested_user, 'username', None) else str(self.suggested_user or "")
        created = str(self.created_at or "")
        return f"{user} boosted {suggested_user} at {created}"

class BoostQuota(models.Model):
    user = models.OneToOneField(CustomUser, on_delete=models.CASCADE)
    free_suggestions_used = models.IntegerField(default=0)
    last_reset = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        user = str(self.user.username) if getattr(self.user, 'username', None) else str(self.user or "")
        used = str(self.free_suggestions_used or "")
        last_reset = str(self.last_reset or "")
        return f"BoostQuota for {user}: {used} used, last reset {last_reset}"

class ChatMessage(models.Model):
    sender = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='sent_messages')
    receiver = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='received_messages')
    message = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)
    match_id = models.IntegerField()
    is_read = models.BooleanField(default=False)
    status = models.CharField(max_length=12, default='sent', choices=[('sent', 'Sent'), ('delivered', 'Delivered'), ('read', 'Read')])
    from cloudinary.models import CloudinaryField
    media = CloudinaryField('media', blank=True, null=True, resource_type='auto')
    media_type = models.CharField(max_length=10, choices=[('image', 'Image'), ('video', 'Video')], blank=True, null=True)

    class Meta:
        ordering = ['timestamp']

    def save(self, *args, **kwargs):
        # Handle media uploads to Cloudinary for both images and videos
        if self.media and self.media_type:
            # Only intercept when a file-like object is provided
            if hasattr(self.media, 'read') and hasattr(self.media, 'seek'):
                try:
                    self.media.seek(0)
                    file_data = self.media.read()
                    file_name = os.path.basename(getattr(self.media, 'name', 'upload'))
                    import cloudinary.uploader
                    from django.core.files.base import ContentFile

                    resource_type = "video" if self.media_type == 'video' else "image"

                    upload_result = cloudinary.uploader.upload(
                        ContentFile(file_data, name=file_name),
                        resource_type=resource_type,
                        folder="chat_media/"
                    )

                    # Store ONLY the public_id (without file extension)
                    public_id = upload_result.get('public_id', '') or ''
                    last_segment = public_id.split('/')[-1]
                    if '.' in last_segment:
                        public_id = public_id.rsplit('.', 1)[0]

                    self.media = public_id
                    logger.info(f"Cloudinary upload success: public_id={public_id}")
                except Exception as e:
                    import traceback
                    logger.error(f"Cloudinary upload failed: {e}")
                    logger.error(traceback.format_exc())
                    raise
        super().save(*args, **kwargs)

    def __str__(self):
        sender = str(self.sender.username) if getattr(self.sender, 'username', None) else str(self.sender or "")
        receiver = str(self.receiver.username) if getattr(self.receiver, 'username', None) else str(self.receiver or "")
        timestamp = str(self.timestamp or "")
        msg = self.message[:30] if self.message else ""
        return f"{sender} to {receiver} at {timestamp}: {msg}"

class WhoLikedYou(models.Model):
    """
    Tracks who liked a user and whether the identity has been revealed
    """
    liked_user = models.ForeignKey(CustomUser, related_name='likes_received', on_delete=models.CASCADE)
    liker = models.ForeignKey(CustomUser, related_name='likes_sent', on_delete=models.CASCADE)
    is_revealed = models.BooleanField(default=False)
    revealed_at = models.DateTimeField(null=True, blank=True)
    unlock_method = models.CharField(max_length=20, choices=[
        ('xp', 'XP Unlock'),
        ('payment', 'Payment Unlock'),
    ], null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    hint_revealed = models.BooleanField(default=False)
    half_revealed = models.BooleanField(default=False)

    class Meta:
        unique_together = ('liked_user', 'liker')
        ordering = ['-created_at']

    def __str__(self):
        liker = getattr(self.liker, 'username', None)
        liked_user = getattr(self.liked_user, 'username', None)
        if self.is_revealed and liker and liked_user:
            return f"{liker} liked {liked_user} (revealed)"
        elif liked_user:
            return f"Someone liked {liked_user} (hidden)"
        else:
            return "Someone liked a user (hidden)"
