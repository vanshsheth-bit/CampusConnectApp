from rest_framework import serializers
from .models import CustomUser, College, Photo, EmailOTP
from django.contrib.auth.password_validation import validate_password
from django.conf import settings
import re


def normalize_college_name(name):
    """Simplify college name to lowercase and remove non-alphanumerics"""
    return re.sub(r'[^a-z0-9]', '', name.lower().strip())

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

    class Meta:
        model = CustomUser
        fields = [
            'username',
            'email',
            'phone',
            'password',
            'gender',
            'intent',
            'college',
            'college_name',
            'college_id_photo',
            'referral_code',
            'year',
            'branch',
        ]
        extra_kwargs = {
            'password': {'write_only': True},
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
        
        print(f"🔍 Serializer validation - college: {college} (type: {type(college)})")
        print(f"🔍 Serializer validation - college_name: '{college_name}'")
        
        # FIX: Proper validation for college selection
        if not college and not college_name:
            raise serializers.ValidationError('Please select a college or enter a new one.')
        
        # If college object is provided (from PrimaryKeyRelatedField), it's already validated
        if college:
            print(f"✅ College object validated: {college.name} (ID: {college.id})")
        
        # If custom college name provided, validate it's not empty
        if college_name and len(college_name.strip()) < 2:
            raise serializers.ValidationError("College name must be at least 2 characters long.")
        
        return data

    def create(self, validated_data):
        college = validated_data.pop('college', None)
        college_name = validated_data.pop('college_name', '').strip()
        year = validated_data.pop('year', None)
        branch = validated_data.pop('branch', None)

        final_college_name = ""
        
        print(f"🔍 Create method - college: {college} (type: {type(college)})")
        print(f"🔍 Create method - college_name: '{college_name}'")
        
        # FIX: Handle college creation properly
        # Case 1: College object provided (from PrimaryKeyRelatedField)
        if college:
            final_college_name = college.name
            print(f"✅ Using existing college: {final_college_name} (ID: {college.id})")
        
        # Case 2: Custom college name provided
        elif college_name:
            # Check if a similar college already exists
            existing_colleges = College.objects.all()
            normalized_input = normalize_college_name(college_name)
            
            # Look for existing match
            for existing_college in existing_colleges:
                if normalize_college_name(existing_college.name) == normalized_input:
                    final_college_name = existing_college.name
                    print(f"✅ Found similar existing college: {final_college_name}")
                    break
            else:
                # Use the custom name as provided
                final_college_name = college_name
                print(f"✅ Using custom college name: {final_college_name}")

        user = CustomUser(
            username=validated_data['username'],
            email=validated_data['email'],
            gender=validated_data['gender'],
            intent=validated_data['intent'],
            college=college,
            college_name=final_college_name,
            college_id_photo=validated_data.get('college_id_photo'),
            year=year,
            branch=branch,
            is_verified=False
        )
        user.set_password(validated_data['password'])
        user.save()
        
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
                    print(f"📝 Recorded college submission: {college_name}")
                    
                    # Check if we should add this college to the main list
                    if CustomCollegeSubmission.should_add_to_colleges(college_name):
                        CustomCollegeSubmission.approve_college(college_name)
                        print(f"🎉 Added {college_name} to colleges after 2+ submissions!")
            except Exception as e:
                print(f"❌ Error recording college submission: {e}")
        
        print(f"👤 Created user {user.username} with college: {final_college_name}")
        return user

class PhotoSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    
    class Meta:
        model = Photo
        fields = ['id', 'image', 'uploaded_at', 'order']
    
    def get_image(self, obj):
        if obj.image:
            try:
                request = self.context.get('request')
                if request:
                    url = request.build_absolute_uri(obj.image.url)
                    print(f"📸 Extra photo URL generated: {url}")
                    return url
                url = obj.image.url
                print(f"📸 Extra photo URL (no request): {url}")
                return url
            except Exception as e:
                print(f"❌ Error generating extra photo URL: {e}")
                return None
        else:
            print(f"📸 No image for photo {obj.id}")
        return None

class UserProfileSerializer(serializers.ModelSerializer):
    extra_photos = PhotoSerializer(many=True, read_only=True)
    college_name = serializers.CharField(source='college.name', read_only=True)
    year = serializers.CharField(required=False, allow_blank=True)
    branch = serializers.CharField(required=False, allow_blank=True)
    profile_photo = serializers.SerializerMethodField()
    college_id_photo = serializers.SerializerMethodField()
    
    class Meta:
        model = CustomUser
        fields = [
            'id', 'username', 'email', 'phone', 'bio', 'hobbies', 'gender', 'intent',
            'profile_photo', 'extra_photos', 'college_name', 'college',
            'referral_code', 'is_verified', 'college_id_photo',
            'expo_push_token', 'year', 'branch',
        ]
        read_only_fields = ['id', 'username', 'email', 'referral_code', 'is_verified', 'college_id_photo']
        extra_kwargs = {
            'password': {'write_only': True},
        }
    
    def get_profile_photo(self, obj):
        if obj.profile_photo:
            try:
                request = self.context.get('request')
                if request:
                    url = request.build_absolute_uri(obj.profile_photo.url)
                    print(f"📸 Profile photo URL generated: {url}")
                    return url
                url = obj.profile_photo.url
                print(f"📸 Profile photo URL (no request): {url}")
                return url
            except Exception as e:
                print(f"❌ Error generating profile photo URL: {e}")
                return None
        else:
            print(f"📸 No profile photo for user {obj.id}")
        return None
    
    def get_college_id_photo(self, obj):
        if obj.college_id_photo:
            try:
                request = self.context.get('request')
                if request:
                    url = request.build_absolute_uri(obj.college_id_photo.url)
                    print(f"📸 College ID photo URL generated: {url}")
                    return url
                url = obj.college_id_photo.url
                print(f"📸 College ID photo URL (no request): {url}")
                return url
            except Exception as e:
                print(f"❌ Error generating college ID photo URL: {e}")
                return None
        else:
            print(f"📸 No college ID photo for user {obj.id}")
        return None

    def update(self, instance, validated_data):
        # Handle profile photo upload
        if 'profile_photo' in self.context.get('request').FILES:
            instance.profile_photo = self.context['request'].FILES['profile_photo']
            print(f"📸 Profile photo updated: {instance.profile_photo}")
        
        # Update other fields
        for field in ['bio', 'hobbies', 'gender', 'intent', 'year', 'branch']:
            if field in validated_data:
                setattr(instance, field, validated_data[field])
        
        instance.save()
        return instance

# ✅ KEEPING THIS AT THE END — NEEDED BY MANAGEMENT COMMAND
class CollegeSerializer(serializers.ModelSerializer):
    class Meta:
        model = College
        fields = ['id', 'name', 'city', 'state', 'tier', 'email_domain']
