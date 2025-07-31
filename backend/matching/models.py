from django.db import models
from users.models import CustomUser
from cloudinary_storage.storage import MediaCloudinaryStorage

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
        return f"{self.swiper} {self.action} {self.target} at {self.timestamp}"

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
        return f"Match: {self.user1} & {self.user2} at {self.created_at}"

class UnlockHint(models.Model):
    unlocker = models.ForeignKey(CustomUser, related_name='hints_unlocked', on_delete=models.CASCADE)
    unlocked = models.ForeignKey(CustomUser, related_name='hints_received', on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.unlocker} unlocked {self.unlocked} at {self.created_at}"

class BoostedSuggestion(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='boosted_suggestions')
    suggested_user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='boosted_for')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'suggested_user')

    def __str__(self):
        return f"{self.user} boosted {self.suggested_user} at {self.created_at}"

class BoostQuota(models.Model):
    user = models.OneToOneField(CustomUser, on_delete=models.CASCADE)
    free_suggestions_used = models.IntegerField(default=0)
    last_reset = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"BoostQuota for {self.user.username}: {self.free_suggestions_used} used, last reset {self.last_reset}"

class ChatMessage(models.Model):
    sender = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='sent_messages')
    receiver = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='received_messages')
    message = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)
    match_id = models.IntegerField()
    is_read = models.BooleanField(default=False)
    status = models.CharField(max_length=12, default='sent', choices=[('sent', 'Sent'), ('delivered', 'Delivered'), ('read', 'Read')])
    media = models.FileField(upload_to='chat_media/', storage=MediaCloudinaryStorage(), blank=True, null=True)
    media_type = models.CharField(max_length=10, choices=[('image', 'Image'), ('video', 'Video')], blank=True, null=True)

    class Meta:
        ordering = ['timestamp']

    def save(self, *args, **kwargs):
        # Only handle Cloudinary video upload for new video files
        if self.media and self.media_type == 'video':
            import cloudinary.uploader
            from django.core.files.base import ContentFile
            import os
            # If already a Cloudinary URL, do not re-upload
            if isinstance(self.media, str) and self.media.startswith('http'):
                pass  # Already uploaded
            else:
                # Only seek/read if self.media is a file-like object
                if hasattr(self.media, 'seek') and hasattr(self.media, 'read'):
                    self.media.seek(0)
                    file_data = self.media.read()
                    file_name = os.path.basename(self.media.name)
                    try:
                        upload_result = cloudinary.uploader.upload(
                            ContentFile(file_data, name=file_name),
                            resource_type="video",
                            folder="chat_media/"
                        )
                        self.media = upload_result['secure_url']
                    except Exception as e:
                        import traceback
                        print(f"[ERROR] Cloudinary video upload failed: {e}")
                        print(traceback.format_exc())
                        raise
                else:
                    # Already a URL or not a file, skip manual upload
                    pass
                    upload_result = cloudinary.uploader.upload(
                        ContentFile(file_data, name=file_name),
                        resource_type="video",
                        folder="chat_media/"
                    )
                    self.media = upload_result['secure_url']
                except Exception as e:
                    import traceback
                    print(f"[ERROR] Cloudinary video upload failed: {e}")
                    print(traceback.format_exc())
                    raise
        # For images, use normal FileField/CloudinaryStorage logic (no manual upload)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.sender} to {self.receiver} at {self.timestamp}: {self.message[:30]}"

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

    class Meta:
        unique_together = ('liked_user', 'liker')
        ordering = ['-created_at']

    def __str__(self):
        if self.is_revealed:
            return f"{self.liker.username} liked {self.liked_user.username} (revealed)"
        else:
            return f"Someone liked {self.liked_user.username} (hidden)"
