from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils.crypto import get_random_string
import json
from django.utils import timezone
from PIL import Image, ImageFilter
from io import BytesIO
from django.core.files.base import ContentFile
from django.conf import settings

# Conditionally import CloudinaryField based on settings
try:
    from cloudinary.models import CloudinaryField
    import cloudinary
    import cloudinary.uploader
    CLOUDINARY_AVAILABLE = hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE is not None
except ImportError:
    CLOUDINARY_AVAILABLE = False

# Define field types based on Cloudinary availability
if CLOUDINARY_AVAILABLE:
    ProfilePhotoField = lambda: CloudinaryField(
        'profile_photos',
        blank=True,
        null=True,
        folder='profile_photos',
        transformation={
            'width': 500,
            'height': 500,
            'crop': 'fill',
            'quality': 'auto:good'
        }
    )
    CollegeIdPhotoField = lambda: CloudinaryField(
        'college_id_photos',
        blank=True,
        null=True,
        folder='college_id_photos',
        transformation={
            'width': 800,
            'height': 600,
            'crop': 'fit',
            'quality': 'auto:good'
        }
    )
    ExtraPhotoField = lambda: CloudinaryField(
        'extra_photos',
        folder='extra_photos',
        transformation={
            'width': 800,
            'height': 800,
            'crop': 'fill',
            'quality': 'auto:good'
        }
    )
else:
    ProfilePhotoField = lambda: models.ImageField(upload_to='profile_photos/', null=True, blank=True)
    CollegeIdPhotoField = lambda: models.ImageField(upload_to='college_ids/', null=True, blank=True)
    ExtraPhotoField = lambda: models.ImageField(upload_to='extra_photos/')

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
    
    # Use conditional field based on Cloudinary availability
    college_id_photo = CollegeIdPhotoField()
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
    
    # Use conditional field based on Cloudinary availability
    profile_photo = ProfilePhotoField()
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
        if self.college and (not self.college_name or self.college_name != self.college.name):
            self.college_name = self.college.name
        if not self.referral_code:
            # Ensure uniqueness
            while True:
                code = get_random_string(10).upper()
                if not CustomUser.objects.filter(referral_code=code).exists():
                    self.referral_code = code
                    break
        # Always generate blurred profile photo if profile_photo is set
        if self.profile_photo and not self.blurred_profile_photo:
            try:
                # Try to generate blurred photo with PIL if available
                try:
                    if CLOUDINARY_AVAILABLE and hasattr(self.profile_photo, 'url'):
                        # For CloudinaryField, we need to download the image from URL
                        import requests
                        response = requests.get(self.profile_photo.url)
                        response.raise_for_status()
                        
                        # Open image from downloaded content
                        img = Image.open(BytesIO(response.content))
                        blurred_img = img.filter(ImageFilter.GaussianBlur(radius=20))
                        
                        # Save to a BytesIO object
                        buffer = BytesIO()
                        blurred_img.save(buffer, format='JPEG')
                        buffer.seek(0)
                        
                        # Create a ContentFile and save to blurred_profile_photo
                        file_name = f'blurred_{self.profile_photo.public_id}.jpg' if hasattr(self.profile_photo, 'public_id') else f'blurred_{self.pk}.jpg'
                        self.blurred_profile_photo.save(
                            file_name,
                            ContentFile(buffer.getvalue()),
                            save=False
                        )
                    elif not CLOUDINARY_AVAILABLE and hasattr(self.profile_photo, 'path'):
                        # For regular ImageField
                        img = Image.open(self.profile_photo.path)
                        blurred_img = img.filter(ImageFilter.GaussianBlur(radius=20))
                        buffer = BytesIO()
                        blurred_img.save(buffer, format='JPEG')
                        buffer.seek(0)
                        file_name = f"blurred_{self.profile_photo.name.split('/')[-1]}"
                        self.blurred_profile_photo.save(file_name, ContentFile(buffer.read()), save=False)
                except (ImportError, Exception) as pil_error:
                    # Fallback: create a simple placeholder if PIL/requests not available
                    print(f"PIL/requests not available, creating placeholder: {pil_error}")
                    placeholder_data = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x00\x01\x00\x18\xdd\x8d\xb4\x1c\x00\x00\x00\x00IEND\xaeB`\x82'
                    self.blurred_profile_photo.save(
                        f'blurred_placeholder_{self.pk}.png',
                        ContentFile(placeholder_data),
                        save=False
                    )
            except Exception as e:
                print(f"Error generating blurred photo: {e}")
                import traceback
                traceback.print_exc()
        super().save(*args, **kwargs)

    def update_streak(self):
        """Update daily streak"""
        today = timezone.now().date()
        if self.last_checkin_date != today:
            if self.last_checkin_date and (today - self.last_checkin_date).days == 1:
                self.daily_streak += 1
            else:
                self.daily_streak = 1
            self.last_checkin_date = today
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

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.user.username} {self.change_type}ed {self.amount} XP"

class Block(models.Model):
    blocker = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="blocks_sent")
    blocked = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="blocks_received")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('blocker', 'blocked')

    def __str__(self):
        return f"{self.blocker.username} blocked {self.blocked.username}"

class Report(models.Model):
    reporter = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="reports_sent")
    reported = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="reports_received")
    reason = models.CharField(max_length=255)
    message = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('reporter', 'reported')

    def __str__(self):
        return f"{self.reporter.username} reported {self.reported.username}"

class XPTransaction(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='xp_transactions')
    xp_amount = models.IntegerField()
    reason = models.CharField(max_length=255)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.user.username}: {self.xp_amount} XP - {self.reason}"

class XPConfig(models.Model):
    key = models.CharField(max_length=100, unique=True)
    value = models.IntegerField()

    def __str__(self):
        return f"{self.key}: {self.value}"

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

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name

class Photo(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='extra_photos')
    
    # Use conditional field based on Cloudinary availability
    image = ExtraPhotoField()
    uploaded_at = models.DateTimeField(auto_now_add=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['order', 'uploaded_at']

    def __str__(self):
        return f"Photo {self.id} for {self.user.username}"

class CollegeDomain(models.Model):
    domain = models.CharField(max_length=100, unique=True, db_index=True)
    college_name = models.CharField(max_length=255)
    is_verified = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['domain']

    def __str__(self):
        return f"{self.domain} -> {self.college_name}"

class EmailOTP(models.Model):
    email = models.EmailField(unique=True)
    code = models.CharField(max_length=6)
    created_at = models.DateTimeField(auto_now_add=True)
    is_verified = models.BooleanField(default=False)

    def is_expired(self):
        from django.utils import timezone
        return (timezone.now() - self.created_at).total_seconds() > 300  # 5 minutes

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
        """Check if a college should be added to the main College model"""
        # Normalize the college name
        normalized_name = college_name.strip().title()
        
        # Check if it already exists in main College model
        if College.objects.filter(name__iexact=normalized_name).exists():
            return False
        
        # Count submissions for this college name (case-insensitive)
        submission_count = cls.objects.filter(
            college_name__iexact=normalized_name
        ).count()
        
        return submission_count >= 2

    @classmethod
    def approve_college(cls, college_name):
        """Add a college to the main College model"""
        normalized_name = college_name.strip().title()
        
        # Create the college
        college = College.objects.create(name=normalized_name)
        
        # Mark all submissions as approved
        cls.objects.filter(college_name__iexact=normalized_name).update(is_approved=True)
        
        return college