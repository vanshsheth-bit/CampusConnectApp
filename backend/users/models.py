from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils.crypto import get_random_string
import json
from django.utils import timezone
from PIL import Image, ImageFilter
from io import BytesIO
from django.core.files.base import ContentFile

class CustomUser(AbstractUser):
    GENDER_CHOICES = [
        ('M', 'Male'),
        ('F', 'Female'),
        ('O', 'Other'),
    ]
    INTENT_CHOICES = [
        ('DATING', 'Dating'),
        ('FRIEND', 'Friendship'),
        ('STUDY', 'Study Partner'),
    ]
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=15, blank=True, null=True, help_text="Phone number for payment verification")
    college_name = models.CharField(max_length=100)
    gender = models.CharField(max_length=1, choices=GENDER_CHOICES)
    intent = models.CharField(max_length=10, choices=INTENT_CHOICES)
    college_id_photo = models.ImageField(upload_to='college_ids/', null=True, blank=True)
    college = models.ForeignKey('College', null=True, blank=True, on_delete=models.SET_NULL, related_name='users')
    email_verified = models.BooleanField(default=False)

    is_verified = models.BooleanField(default=False)
    gender_conflict_flag = models.BooleanField(default=False)
    domain_not_verified = models.BooleanField(default=False)
    id_missing = models.BooleanField(default=False)

    # XP and hint fields
    xp = models.IntegerField(default=0)
    hint_1_unlocked = models.BooleanField(default=False)
    hint_2_unlocked = models.BooleanField(default=False)
    hint_3_unlocked = models.BooleanField(default=False)
    hint_4_unlocked = models.BooleanField(default=False)
    full_profile_unlocked = models.BooleanField(default=False)
    paid_full_reveal = models.BooleanField(default=False)
    xp_data = models.TextField(default='{}', blank=True)  # JSON field for tracking XP actions

    referral_code = models.CharField(max_length=20, unique=True, blank=True, null=True)
    referred_by = models.ForeignKey('self', null=True, blank=True, on_delete=models.SET_NULL, related_name='referrals')

    daily_streak = models.IntegerField(default=0)
    streak_last_updated = models.DateField(null=True, blank=True)
    last_checkin_date = models.DateField(null=True, blank=True)

    filter_same_college = models.BooleanField(default=True)

    bio = models.TextField(blank=True, null=True)
    hobbies = models.TextField(blank=True, null=True, help_text="Comma-separated list of hobbies")
    profile_photo = models.ImageField(upload_to='profile_photos/', null=True, blank=True)
    blurred_profile_photo = models.ImageField(upload_to='profile_photos/', null=True, blank=True)
    expo_push_token = models.CharField(max_length=255, blank=True, null=True, help_text="Expo push notification token")
    available_swipes = models.IntegerField(default=0)
    profile_boost_until = models.DateTimeField(null=True, blank=True)

    year = models.CharField(max_length=10, blank=True, null=True)
    branch = models.CharField(max_length=100, blank=True, null=True)

    REQUIRED_FIELDS = ['email']

    def __str__(self):
        return self.username

    def get_xp_data(self):
        """Get XP tracking data as dictionary"""
        try:
            return json.loads(self.xp_data) if self.xp_data else {}
        except json.JSONDecodeError:
            return {}

    def set_xp_data(self, data):
        """Set XP tracking data from dictionary"""
        self.xp_data = json.dumps(data)

    def has_unlocked(self, other_user):
        """
        Return True if:
        - self.paid_full_reveal is True
        - OR there's an UnlockHint entry showing self unlocked other_user
        """
        if self.paid_full_reveal:
            return True
        from matching.models import UnlockHint  # Import here to avoid circular import
        return UnlockHint.objects.filter(unlocker=self, unlocked=other_user).exists()

    def save(self, *args, **kwargs):
        if not self.referral_code:
            # Ensure uniqueness
            while True:
                code = get_random_string(10).upper()
                if not CustomUser.objects.filter(referral_code=code).exists():
                    self.referral_code = code
                    break
        # Generate blurred profile photo if profile_photo is set and changed
        if self.profile_photo and (not self.blurred_profile_photo or self._state.adding or self.profile_photo.name != getattr(self.blurred_profile_photo, 'name', None)):
            try:
                self.profile_photo.open()
                image = Image.open(self.profile_photo)
                image = image.convert('RGB')
                blurred = image.filter(ImageFilter.GaussianBlur(radius=16))
                buffer = BytesIO()
                blurred.save(buffer, format='JPEG')
                buffer.seek(0)
                file_name = f"blurred_{self.profile_photo.name.split('/')[-1]}"
                self.blurred_profile_photo.save(file_name, ContentFile(buffer.read()), save=False)
            except Exception as e:
                print(f"[Blurred Photo] Error generating blurred image: {e}")
        super().save(*args, **kwargs)

    def update_streak(self):
        today = timezone.now().date()
        if self.streak_last_updated == today:
            return  # already updated
        elif self.streak_last_updated == today - timezone.timedelta(days=1):
            self.daily_streak += 1
        else:
            self.daily_streak = 1  # reset streak
        self.streak_last_updated = today
        self.save()

class XPHistory(models.Model):
    EARN = 'earn'
    SPEND = 'spend'
    CHANGE_TYPE_CHOICES = [
        (EARN, 'Earn'),
        (SPEND, 'Spend'),
    ]
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='xp_history')
    change_type = models.CharField(max_length=5, choices=CHANGE_TYPE_CHOICES)
    amount = models.PositiveIntegerField()
    reason = models.CharField(max_length=255)
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} {self.change_type} {self.amount} XP at {self.timestamp}"
    

class Block(models.Model):
    blocker = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="blocks_sent")
    blocked = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="blocks_received")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('blocker', 'blocked')

    def __str__(self):
        return f"{self.blocker} blocked {self.blocked} at {self.created_at}"

class Report(models.Model):
    reporter = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="reports_sent")
    reported = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="reports_received")
    reason = models.CharField(max_length=255)
    message = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('reporter', 'reported')

    def __str__(self):
        return f"{self.reporter} reported {self.reported} for {self.reason} at {self.created_at}"

class XPTransaction(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='xp_transactions')
    xp_amount = models.IntegerField()
    reason = models.CharField(max_length=255)
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} {self.xp_amount:+d} XP for {self.reason} at {self.timestamp}"

#  class Notification(models.Model):
#     user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='notifications')
#     message = models.CharField(max_length=255)
#     is_read = models.BooleanField(default=False)
#     created_at = models.DateTimeField(auto_now_add=True)

#     def __str__(self):
#         return f"To {self.user.username}: {self.message[:30]}..."

class XPConfig(models.Model):
    key = models.CharField(max_length=100, unique=True)
    value = models.IntegerField()

    def __str__(self):
        return self.key

class College(models.Model):
    TIER_CHOICES = [
        ("Tier 1", "Tier 1"),
        ("Tier 2", "Tier 2"),
        ("Tier 3", "Tier 3"),
    ]
    name = models.CharField(max_length=255, unique=True, db_index=True)
    city = models.CharField(max_length=100, blank=True, null=True)
    state = models.CharField(max_length=100, blank=True, null=True)
    tier = models.CharField(max_length=10, choices=TIER_CHOICES, blank=True, null=True)
    email_domain = models.CharField(max_length=255, blank=True, null=True)  # 🆕 Add this


    def __str__(self):
        return self.name

class Photo(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='extra_photos')
    image = models.ImageField(upload_to='extra_photos/')
    uploaded_at = models.DateTimeField(auto_now_add=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['order', 'uploaded_at']

    def __str__(self):
        return f"{self.user.username}'s photo {self.id}"

class CollegeDomain(models.Model):
    domain = models.CharField(max_length=100, unique=True, db_index=True)
    college_name = models.CharField(max_length=255)
    is_verified = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.domain} ({self.college_name})"

    class Meta:
        ordering = ['domain']

class EmailOTP(models.Model):
    email = models.EmailField(unique=True)
    code = models.CharField(max_length=6)
    created_at = models.DateTimeField(auto_now_add=True)
    is_verified = models.BooleanField(default=False)
    def is_expired(self):
        return self.created_at < timezone.now() - timezone.timedelta(minutes=10)

class PendingCollegeRequest(models.Model):
    email_domain = models.CharField(max_length=100)
    submitted_college_name = models.CharField(max_length=255)
    user = models.ForeignKey('CustomUser', on_delete=models.CASCADE)
    timestamp = models.DateTimeField(auto_now_add=True)
    verified = models.BooleanField(default=False)

class CustomCollegeSubmission(models.Model):
    """
    Track custom college submissions from users
    Only add to main College model after 2+ users submit the same college
    """
    college_name = models.CharField(max_length=255)
    submitted_by = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='college_submissions')
    submitted_at = models.DateTimeField(auto_now_add=True)
    is_approved = models.BooleanField(default=False)  # True when added to main College model
    
    class Meta:
        unique_together = ['college_name', 'submitted_by']  # Prevent duplicate submissions
        ordering = ['-submitted_at']
    
    def __str__(self):
        return f"{self.college_name} (submitted by {self.submitted_by.username})"
    
    @classmethod
    def should_add_to_colleges(cls, college_name):
        """
        Check if a college should be added to the main College model
        Returns True if 2+ different users have submitted this college
        """
        normalized_name = normalize_college_name(college_name)
        submissions = cls.objects.filter(
            college_name__iexact=college_name,
            is_approved=False
        ).values('submitted_by').distinct()
        
        return submissions.count() >= 2
    
    @classmethod
    def approve_college(cls, college_name):
        """
        Add college to main College model and mark submissions as approved
        """
        from .models import College
        
        # Create the college
        college, created = College.objects.get_or_create(
            name=college_name,
            defaults={'city': 'Mumbai'}
        )
        
        if created:
            # Mark all submissions as approved
            cls.objects.filter(
                college_name__iexact=college_name
            ).update(is_approved=True)
            
            print(f"✅ Added {college_name} to colleges after 2+ submissions")
            return college
        
        return college