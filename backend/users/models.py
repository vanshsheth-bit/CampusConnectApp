from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils.crypto import get_random_string
import json
import logging
from django.utils import timezone
from PIL import Image, ImageFilter
from io import BytesIO
from django.core.files.base import ContentFile
from django.conf import settings

logger = logging.getLogger(__name__)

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
    blurred_profile_photo = CloudinaryField('profile_photos/blurred_profile_photos', blank=True, null=True) if CLOUDINARY_AVAILABLE else models.ImageField(upload_to='profile_photos/', null=True, blank=True)
    fcm_token = models.TextField(blank=True, null=True, help_text="List of FCM device tokens for push notifications (JSON-encoded)")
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
                if CLOUDINARY_AVAILABLE and hasattr(self.profile_photo, 'url'):
                    import requests
                    import cloudinary.uploader
                    response = requests.get(self.profile_photo.url)
                    response.raise_for_status()
                    img = Image.open(BytesIO(response.content))
                    if img.mode not in ('RGB', 'RGBA'):
                        img = img.convert('RGB')
                    blurred_img = img.filter(ImageFilter.GaussianBlur(radius=20))
                    buffer = BytesIO()
                    blurred_img.save(buffer, format='JPEG')
                    buffer.seek(0)
                    # Upload to Cloudinary directly
                    upload_result = cloudinary.uploader.upload(
                        buffer,
                        folder='profile_photos/blurred_profile_photos',
                        resource_type='image',
                        overwrite=True,
                        format='jpg',
                        public_id=f'blurred_{self.username}_{self.pk}'
                    )
                    self.blurred_profile_photo = upload_result['public_id']
                elif not CLOUDINARY_AVAILABLE and hasattr(self.profile_photo, 'path'):
                    img = Image.open(self.profile_photo.path)
                    if img.mode not in ('RGB', 'RGBA'):
                        img = img.convert('RGB')
                    blurred_img = img.filter(ImageFilter.GaussianBlur(radius=20))
                    buffer = BytesIO()
                    blurred_img.save(buffer, format='JPEG')
                    buffer.seek(0)
                    file_name = f"blurred_{self.profile_photo.name.split('/')[-1]}"
                    self.blurred_profile_photo.save(file_name, ContentFile(buffer.read()), save=False)
            except Exception as e:
                logger.error(f"Error generating blurred photo: {e}")
                import traceback
                logger.error(traceback.format_exc())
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
    def get_similar_submissions(cls, college_name, threshold=90):
        """Find submissions with similar names using fuzzy matching."""
        from fuzzywuzzy import fuzz
        
        normalized_input = college_name.strip().title()
        similar_submissions = []
        
        # Fetch all unapproved submissions to avoid re-checking approved ones
        unapproved_submissions = cls.objects.filter(is_approved=False)

        for submission in unapproved_submissions:
            normalized_existing = submission.college_name.strip().title()
            similarity_score = fuzz.token_set_ratio(normalized_input, normalized_existing)
            
            if similarity_score >= threshold:
                similar_submissions.append(submission)
        
        # The current submission is not in the DB yet, so we add it to the group manually for counting
        # To do this, we create a temporary, unsaved instance
        current_submission_obj = cls(college_name=college_name)
        similar_submissions.append(current_submission_obj)

        return similar_submissions

    @classmethod
    def should_add_to_colleges(cls, college_name, submitted_by=None):
        """Check if a group of similar colleges has enough distinct submitters to be added.

        Threshold is configurable via settings.CUSTOM_COLLEGE_PROMOTION_THRESHOLD (default 3).
        """
        from django.conf import settings
        # First, a quick check to see if an exact match already exists in the main College table
        normalized_name = college_name.strip().title()
        if College.objects.filter(name__iexact=normalized_name).exists():
            return False, None  # It already exists, no need to add

        threshold_distinct = getattr(settings, 'CUSTOM_COLLEGE_PROMOTION_THRESHOLD', 3)

        similar_submissions = cls.get_similar_submissions(college_name)

        # Count distinct submitters among persisted similar submissions
        submitter_ids = set(
            s.submitted_by_id for s in similar_submissions if getattr(s, 'submitted_by_id', None)
        )
        # Include current submitter (not yet saved) if provided
        if submitted_by is not None and getattr(submitted_by, 'id', None) is not None:
            submitter_ids.add(submitted_by.id)

        if len(submitter_ids) >= threshold_distinct:
            return True, similar_submissions

        return False, None

    @classmethod
    def approve_college(cls, similar_submissions):
        """Add the most common name from a group of similar submissions to the College model."""
        from collections import Counter
        from django.core.cache import cache
        from .models import CustomUser  # local import to avoid circulars if any

        # Find the most common name in the group to use as the canonical name
        name_counts = Counter(s.college_name.strip().title() for s in similar_submissions)
        canonical_name = name_counts.most_common(1)[0][0]
        
        # Check one last time if the college was created by a parallel process
        if College.objects.filter(name__iexact=canonical_name).exists():
            return None

        # Create the new college
        college = College.objects.create(name=canonical_name)
        logger.info(f"Created new college: {canonical_name}")

        # Get the IDs of all similar submissions to mark them as approved
        submission_ids_to_approve = [s.id for s in similar_submissions if s.id is not None]
        submissions_qs = cls.objects.filter(id__in=submission_ids_to_approve)
        submissions_qs.update(is_approved=True)
        logger.info(f"Approved {submissions_qs.count()} submissions related to {canonical_name}")

        # Auto-link and auto-verify all submitter users for this college name.
        # This makes previously "blocked" users (due to unverified domain) trusted
        # once their college has been recognized and added to the main list.
        submitter_ids = list(submissions_qs.values_list('submitted_by_id', flat=True))
        if submitter_ids:
            # Only touch users who actually submitted this custom college.
            users_qs = CustomUser.objects.filter(id__in=submitter_ids)

            # Update their college FK and college_name to the canonical name
            # for all submitters (even if they have a gender conflict).
            updated_count = users_qs.update(college=college, college_name=canonical_name)
            logger.info(
                f"Updated college field for {updated_count} user(s) linked to promoted college {canonical_name}"
            )

            # Auto-verify only users without a gender conflict, mirroring the
            # registration rule: gender conflicts prevent automatic verification.
            to_verify_qs = users_qs.filter(gender_conflict_flag=False)
            verified_count = to_verify_qs.update(domain_not_verified=False, is_verified=True)
            logger.info(
                f"Auto-verified {verified_count} user(s) without gender conflict whose custom college was promoted to {canonical_name}"
            )

        # Clear the cache to ensure the new college appears in the API
        cache.delete('college_list')
        logger.info(f"Cleared college_list cache after adding {canonical_name}")

        return college