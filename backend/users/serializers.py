from rest_framework import serializers
from django.contrib.auth.password_validation import validate_password
from .models import CustomUser, College, Photo, CustomCollegeSubmission, EmailOTP
from fuzzywuzzy import fuzz
from django.conf import settings
import logging
from django.utils.text import slugify
from django.utils.crypto import get_random_string

logger = logging.getLogger(__name__)

# Conditionally import Cloudinary based on settings
try:
    import cloudinary
    import cloudinary.uploader
    from cloudinary.models import CloudinaryField
    CLOUDINARY_AVAILABLE = hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE is not None
except ImportError:
    CLOUDINARY_AVAILABLE = False

def normalize_college_name(name):
    """Normalize college name for better matching"""
    return name.strip().title()

class UserRegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, validators=[validate_password])
    referral_code = serializers.CharField(write_only=True, required=False)
    college = serializers.PrimaryKeyRelatedField(
        queryset=College.objects.all(), required=False, allow_null=True
    )
    college_name = serializers.CharField(required=False, allow_blank=True)
    intent = serializers.CharField()
    year = serializers.CharField(required=False, allow_blank=True)
    branch = serializers.CharField(required=False, allow_blank=True)
    # New: accept a human full name that can repeat and contain spaces
    full_name = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = CustomUser
        fields = [
            'username',  # read-only; auto-generated internally
            'email',
            'phone',
            'password',
            'gender',
            'intent',
            'college',
            'college_name',
            # 'college_id_photo',  # disabled per requirement
            'referral_code',
            'year',
            'branch',
            'full_name',
        ]
        extra_kwargs = {
            'password': {'write_only': True},
            # Make username read-only so client input does not trigger UniqueValidator/UsernameValidator
            'username': {'read_only': True},
        }

    def validate(self, data):
        email = data.get("email")

        try:
            otp_entry = EmailOTP.objects.get(email=email)
            if not otp_entry.is_verified:
                raise serializers.ValidationError("OTP not verified. Please verify your email first.")
        except EmailOTP.DoesNotExist:
            raise serializers.ValidationError("OTP not requested or expired. Please request and verify your email first.")

        college = data.get('college')
        college_name = data.get('college_name', '').strip()
        
        logger.debug(f"Serializer validation - college: type={type(college)}")
        logger.debug("Serializer validation - college_name provided (value redacted for privacy)")
        
        # FIX: Proper validation for college selection
        if not college and not college_name:
            raise serializers.ValidationError('Please select a college or enter a new one.')
        
        # If college object is provided (from PrimaryKeyRelatedField), it's already validated
        if college:
            logger.debug(f"College object validated: ID={college.id}")
        
        # If custom college name provided, validate it's not empty
        if college_name and len(college_name.strip()) < 2:
            raise serializers.ValidationError("College name must be at least 2 characters long.")
        
        return data

    def create(self, validated_data):
        # Derive a unique username if not provided or already exists
        provided_username = (validated_data.get('username') or '').strip()
        email = validated_data.get('email')
        full_name = (validated_data.pop('full_name', '') or '').strip()
        # Build a base from provided username or email local-part
        base_candidate = provided_username or (email.split('@')[0] if email and '@' in email else '')
        base_candidate = slugify(base_candidate)[:20] if base_candidate else 'user'
        # Ensure uniqueness by appending a short suffix when needed
        username_final = base_candidate
        # If provided username collides, or empty, iterate to find a free one
        if not username_final or CustomUser.objects.filter(username=username_final).exists():
            # Try deterministic short attempts, then random
            attempts = 0
            while attempts < 5 and CustomUser.objects.filter(username=username_final).exists():
                attempts += 1
                username_final = f"{base_candidate}{attempts}"
            # If still exists, add random 4-char suffixes until unique
            while CustomUser.objects.filter(username=username_final).exists():
                suffix = get_random_string(4).lower()
                username_final = f"{base_candidate}{suffix}"[:30]

        # Put back into validated_data for user creation
        validated_data['username'] = username_final

        college = validated_data.pop('college', None)
        college_name = validated_data.pop('college_name', '').strip()
        year = validated_data.pop('year', None)
        branch = validated_data.pop('branch', None)

        final_college_name = ""
        
        logger.debug(f"Create method - college: type={type(college)}")
        logger.debug("Create method - college_name provided (value redacted for privacy)")
        
        # FIX: Handle college creation properly
        # Case 1: College object provided (from PrimaryKeyRelatedField)
        if college:
            final_college_name = college.name
            logger.debug(f"Using existing college: ID={college.id}")
        
        # Case 2: Custom college name provided
        elif college_name:
            # Check if a similar college already exists
            existing_colleges = College.objects.all()
            normalized_input = normalize_college_name(college_name)
            
            # Look for existing match
            for existing_college in existing_colleges:
                if normalize_college_name(existing_college.name) == normalized_input:
                    final_college_name = existing_college.name
                    logger.debug("Found similar existing college")
                    break
            else:
                # Use the custom name as provided
                final_college_name = college_name
                logger.debug("Using custom college name")

        user = CustomUser(
            username=validated_data['username'],
            email=validated_data['email'],
            gender=validated_data['gender'],
            intent=validated_data['intent'],
            college=college,
            college_name=final_college_name,
            # college_id_photo=validated_data.get('college_id_photo'),  # disabled per requirement
            year=year,
            branch=branch,
            is_verified=False
        )
        # Store the human name (can contain spaces, duplicates allowed) in first_name
        if full_name:
            user.first_name = full_name
        user.xp = 20  # Credit new user with 20XP
        user.set_password(validated_data['password'])
        user.save()
        # Optional: log XP history for transparency
        try:
            from users.models import XPHistory
            XPHistory.objects.create(user=user, change_type='earn', amount=20, reason='Welcome bonus for registration')
        except Exception as e:
            logger.error(f'Could not create XPHistory for new user: {e}')
        
        # SMART COLLEGE LOGIC: Track custom college submissions
        if college_name and not college:
            from .models import CustomCollegeSubmission
            try:
                # Record this submission
                submission, created = CustomCollegeSubmission.objects.get_or_create(
                    college_name=college_name,
                    submitted_by=user,
                    defaults={'is_approved': False}
                )
                
                if created:
                    logger.debug("Recorded college submission")
                    
                    # Check if we should add this college to the main list
                    # Use the new fuzzy matching logic to check for similar submissions
                    should_add, similar_submissions = CustomCollegeSubmission.should_add_to_colleges(college_name, submitted_by=user)
                    if should_add:
                        CustomCollegeSubmission.approve_college(similar_submissions)
                        logger.info(f"Approved and added a new college based on {len(similar_submissions)} similar submissions.")
            except Exception as e:
                logger.error(f"Error recording college submission: {e}")
        
        logger.info(f"Created user with ID: {user.id}")
        return user

class PhotoSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    
    class Meta:
        model = Photo
        fields = ['id', 'image', 'uploaded_at', 'order']
    
    def get_image(self, obj):
        """Return full URL for the image"""
        if obj.image:
            try:
                if CLOUDINARY_AVAILABLE and hasattr(obj.image, 'url'):
                    # For CloudinaryField, the URL is automatically a full Cloudinary URL
                    url = str(obj.image.url)
                    logger.debug("Extra photo URL generated")
                    
                    # Ensure it's a full URL (should already be with CloudinaryField)
                    if not url.startswith('http'):
                        # This shouldn't happen with CloudinaryField, but just in case
                        url = f"https://res.cloudinary.com/{cloudinary.config().cloud_name}/image/upload/{url}"
                    
                    return url
                else:
                    # For regular ImageField, build the URL
                    request = self.context.get('request')
                    if request:
                        url = request.build_absolute_uri(obj.image.url)
                    else:
                        url = obj.image.url
                    logger.debug("Extra photo URL generated (local)")
                    logger.debug("Original image URL available")
                    logger.debug(f"Request available: {request is not None}")
                    return url
            except Exception as e:
                logger.error(f"Error generating extra photo URL: {e}")
                return None
        else:
            logger.debug(f"No image for photo {obj.id}")
        return None

class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomUser
        fields = [
            'id', 'username', 'email', 'phone', 'gender', 'intent', 'college', 'college_name',
            'profile_photo', 'college_id_photo', 'year', 'branch', 'date_joined', 'last_login',
            'is_verified', 'is_active', 'extra_photos', 'referral_code', 'referred_by',
            # add/remove fields as needed for privacy
        ]
    extra_photos = PhotoSerializer(many=True, read_only=True)
    college_name = serializers.SerializerMethodField()
    year = serializers.CharField(required=False, allow_blank=True)
    branch = serializers.CharField(required=False, allow_blank=True)
    
    # For both CloudinaryField and ImageField, we can use ImageField serializer
    profile_photo = serializers.ImageField(required=False, allow_null=True)

    def validate_profile_photo(self, value):
        """Validate uploaded profile photo: type (JPEG/PNG), size (<=5MB)"""
        if value is None:
            return value
        allowed_types = ['image/jpeg', 'image/png']  # .jpg, .jpeg, .png
        max_size = 5 * 1024 * 1024  # 5MB
        content_type = getattr(value, 'content_type', None)
        if content_type not in allowed_types:
            raise serializers.ValidationError('Only JPEG and PNG images are allowed for profile photo.')
        if value.size > max_size:
            raise serializers.ValidationError('Profile photo must be 5MB or less.')
        return value

    def get_college_name(self, obj):
        if obj.college:
            return obj.college.name
        return obj.college_name or ""

    def to_representation(self, instance):
        """Custom representation to ensure proper URLs are returned"""
        data = super().to_representation(instance)
        
        # Handle profile photo URL
        if instance.profile_photo:
            try:
                if CLOUDINARY_AVAILABLE and hasattr(instance.profile_photo, 'url'):
                    # For CloudinaryField, this should automatically be a full Cloudinary URL
                    url = str(instance.profile_photo.url)
                    logger.debug("Profile photo URL generated")
                    
                    # Ensure it's a full URL (should already be with CloudinaryField)
                    if not url.startswith('http'):
                        # This shouldn't happen with CloudinaryField, but just in case
                        url = f"https://res.cloudinary.com/{cloudinary.config().cloud_name}/image/upload/{url}"
                    
                    data['profile_photo'] = url
                else:
                    # For regular ImageField, build the URL
                    request = self.context.get('request')
                    if request:
                        url = request.build_absolute_uri(instance.profile_photo.url)
                    else:
                        url = instance.profile_photo.url
                    logger.debug("Profile photo URL generated (local)")
                    logger.debug("Original profile_photo URL available")
                    logger.debug(f"Request available: {request is not None}")
                    data['profile_photo'] = url
            except Exception as e:
                logger.error(f"Error generating profile photo URL: {e}")
                data['profile_photo'] = None
        else:
            logger.debug(f"No profile photo for user {instance.id}")
            data['profile_photo'] = None
        
        return data
    
    def get_college_id_photo(self, obj):
        """Return full URL for college ID photo"""
        if obj.college_id_photo:
            try:
                if CLOUDINARY_AVAILABLE and hasattr(obj.college_id_photo, 'url'):
                    # For CloudinaryField, this should automatically be a full Cloudinary URL
                    url = str(obj.college_id_photo.url)
                    logger.debug("College ID photo URL generated")
                    
                    # Ensure it's a full URL (should already be with CloudinaryField)
                    if not url.startswith('http'):
                        # This shouldn't happen with CloudinaryField, but just in case
                        url = f"https://res.cloudinary.com/{cloudinary.config().cloud_name}/image/upload/{url}"
                    
                    return url
                else:
                    # For regular ImageField, build the URL
                    request = self.context.get('request')
                    if request:
                        url = request.build_absolute_uri(obj.college_id_photo.url)
                    else:
                        url = obj.college_id_photo.url
                    logger.debug("College ID photo URL generated (local)")
                    return url
            except Exception as e:
                logger.error(f"Error generating college ID photo URL: {e}")
                return None
        else:
            logger.debug(f"No college ID photo for user {obj.id}")
        return None
    
    def update(self, instance, validated_data):
        """Handle profile photo upload properly"""
        profile_photo = validated_data.get('profile_photo', None)
        
        if profile_photo is not None:
            if CLOUDINARY_AVAILABLE and instance.profile_photo:
                # Delete old profile photo from Cloudinary if it exists
                try:
                    # Extract public_id from the existing photo
                    public_id = instance.profile_photo.public_id
                    cloudinary.uploader.destroy(public_id)
                    logger.debug("Deleted old profile photo")
                except Exception as e:
                    logger.warning(f"Could not delete old profile photo: {e}")
            
            # The field will handle the upload automatically
            instance.profile_photo = profile_photo
            logger.debug("New profile photo will be uploaded")
        
        # Update other fields
        for attr, value in validated_data.items():
            if attr != 'profile_photo':  # Already handled above
                setattr(instance, attr, value)
        
        instance.save()
        return instance

# ✅ KEEPING THIS AT THE END — NEEDED BY MANAGEMENT COMMAND
class CollegeSerializer(serializers.ModelSerializer):
    class Meta:
        model = College
        fields = ['id', 'name', 'city', 'state', 'tier', 'email_domain']
