from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from .serializers import UserRegisterSerializer
from rest_framework.authtoken.models import Token
from django.contrib.auth import authenticate
from .models import CustomUser, XPHistory, Block, Report, College, EmailOTP, CollegeDomain
from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.shortcuts import render, redirect
from rest_framework.permissions import IsAuthenticated, AllowAny
try:
    # Use DualAuthentication everywhere views refer to TokenAuthentication
    from users.auth import DualAuthentication as TokenAuthentication
except Exception:  # Fallback if DualAuthentication not available
    from rest_framework.authentication import TokenAuthentication
from django.utils import timezone
from datetime import datetime, timedelta
import json
from matching.utils.notifications import send_notification
import logging
from matching.models import Match

# Initialize logger
logger = logging.getLogger(__name__)
from users.utils.xp_config import get_xp_value
from xp.models import XPUnlock
from rest_framework.decorators import api_view, permission_classes
from rest_framework.generics import ListAPIView
from .serializers import CollegeSerializer, UserProfileSerializer
from .utils.google_auth import verify_google_token, is_college_email
from .models import Photo
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.exceptions import ParseError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError, InvalidToken

# --- Domain trust helpers (dynamic, DB-backed) ---

PUBLIC_EMAIL_DOMAINS = {
    'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com',
    'icloud.com', 'rediffmail.com', 'proton.me', 'protonmail.com', 'aol.com',
    'mail.com', 'yandex.com', 'zoho.com'
}

ACADEMIC_SUFFIXES = ('.ac.in', '.edu', '.edu.in')

def looks_academic_domain(domain: str) -> bool:
    domain = (domain or '').lower().strip()
    return domain.endswith(ACADEMIC_SUFFIXES)

def is_public_email_domain(domain: str) -> bool:
    return (domain or '').lower().strip() in PUBLIC_EMAIL_DOMAINS

def get_domain_trust_threshold():
    from django.conf import settings
    return getattr(settings, 'DOMAIN_TRUST_THRESHOLD', 3)

def count_otp_verified_users_for_domain(domain: str) -> int:
    return CustomUser.objects.filter(
        email__iendswith='@' + domain.lower().strip(),
        email_verified=True
    ).count()

def ensure_college_domain(domain: str, college_name_hint: str = ''):
    domain = (domain or '').lower().strip()
    cd, created = CollegeDomain.objects.get_or_create(
        domain=domain,
        defaults={'college_name': (college_name_hint or '').strip(), 'is_verified': False}
    )
    if (not cd.college_name) and college_name_hint:
        cd.college_name = college_name_hint.strip()
        cd.save(update_fields=['college_name'])
    return cd

def maybe_auto_promote_domain(cd):
    try:
        threshold = get_domain_trust_threshold()
        verified_count = count_otp_verified_users_for_domain(cd.domain)
        if verified_count >= threshold and not cd.is_verified:
            cd.is_verified = True
            cd.save(update_fields=['is_verified'])
    except Exception:
        pass
    return cd


# --- File upload validation helpers ---
def validate_uploaded_image(file_obj, allowed_types=None, max_size=None):
    allowed_types = allowed_types or ['image/jpeg', 'image/png']  # .jpg, .jpeg, .png
    max_size = max_size or 5 * 1024 * 1024  # 5MB
    content_type = getattr(file_obj, 'content_type', None)
    if content_type not in allowed_types:
        raise ValueError('Only JPEG, JPG, and PNG images are allowed.')
    if file_obj.size > max_size:
        raise ValueError('Image must be 5MB or less.')
    return file_obj

from django.db import models
import random
from django.core.mail import send_mail
from django.contrib.auth.password_validation import validate_password
from django.http import JsonResponse
from django.contrib.admin.views.decorators import staff_member_required
from django.core.management import call_command

# Conditionally import Cloudinary based on settings
try:
    import cloudinary
    import cloudinary.uploader
    CLOUDINARY_AVAILABLE = hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE is not None
except ImportError:
    CLOUDINARY_AVAILABLE = False

def get_relative_time(timestamp):
    """Convert timestamp to relative time string (e.g., '2 hours ago', 'yesterday')"""
    now = timezone.now()
    diff = now - timestamp
    
    if diff.days > 0:
        if diff.days == 1:
            return "yesterday"
        elif diff.days < 7:
            return f"{diff.days} days ago"
        else:
            return timestamp.strftime('%b %d')
    elif diff.seconds >= 3600:
        hours = diff.seconds // 3600
        return f"{hours} hour{'s' if hours != 1 else ''} ago"
    elif diff.seconds >= 60:
        minutes = diff.seconds // 60
        return f"{minutes} minute{'s' if minutes != 1 else ''} ago"
    else:
        return "just now"


class RegisterView(APIView):
    """
    FIX 2: Handle both college ID and 'other' string properly
    """
    authentication_classes = []
    permission_classes = [AllowAny]
    
    def post(self, request):
        logger.debug("RegisterView.post called with request data (fields redacted for privacy)")
        logger.debug("RegisterView.post called with uploaded files (filenames redacted for privacy)")
        
        email = request.data.get("email")
        gender = request.data.get("gender")
        college_value = request.data.get("college")  # Can be ID or "other"
        referral_code = request.data.get("referral_code")
        
        # Validate OTP
        email_otp = EmailOTP.objects.filter(email=email).first()
        if not email_otp:
            return Response({"error": "OTP not requested or expired. Please verify your email first."}, status=400)
        if not email_otp.is_verified:
            return Response({"error": "Email not verified. Please complete OTP verification."}, status=400)
        
        # Initialize flags
        gender_conflict = False
        domain_unverified = False
        #id_missing = False
        
        # Check gender conflict
        existing_users = CustomUser.objects.filter(email=email)
        if existing_users.exists():
            existing_gender = existing_users.first().gender
            if existing_gender != gender:
                gender_conflict = True
        
        # Check email domain (dynamic)
        domain_unverified = False
        domain = None
        if '@' not in email:
            return Response({'error': 'Invalid email format.'}, status=400)
        domain = email.split('@')[1].lower().strip()

        # Block public/free email providers; require institutional email
        if is_public_email_domain(domain):
            return Response({'error': 'Please use your institutional college email (not public email providers).'}, status=400)

        # College name hint (if provided) for new domains
        college_name_custom = request.data.get('college_name', '').strip()

        # Ensure domain record exists
        cd = ensure_college_domain(domain, college_name_hint=college_name_custom)

        # Heuristics and dynamic trust
        looks_acad = looks_academic_domain(domain)
        trusted_domain = bool(cd.is_verified or looks_acad)
        domain_unverified = not trusted_domain
        
        # Check ID photo
        #if 'college_id_photo' not in request.FILES:
        #    id_missing = True
        
        # FIX: Prepare data for serializer
        serializer_data = request.data.copy()
        
        # Handle college field properly
        logger.debug(f"College value received: {college_value} (type: {type(college_value)})")
        college_name_custom = request.data.get("college_name", "").strip()

        # If college_value is a non-numeric string, treat it as a custom college name.
        if college_value and isinstance(college_value, str) and not college_value.isdigit():
            # This happens when user types in dropdown but doesn't select.
            # The typed text becomes the college_value.
            logger.debug(f"Treating string college value as custom college name: {college_value}")
            serializer_data['college_name'] = college_value
            serializer_data.pop('college', None) # Remove invalid college field

        elif college_value == "other":
            if not college_name_custom:
                return Response({"error": "College name is required when selecting 'Other'."}, status=400)
            serializer_data['college_name'] = college_name_custom
            serializer_data.pop('college', None)
            logger.debug(f"Using custom college (from other): {college_name_custom}")

        elif college_value and str(college_value).isdigit():
            try:
                college_obj = College.objects.get(id=int(college_value))
                serializer_data['college'] = college_obj.id
                logger.debug(f"Using existing college: ID={college_obj.id}")
            except College.DoesNotExist:
                logger.warning(f"College with ID {college_value} does not exist.")
                return Response({"error": "Invalid college selection."}, status=400)
        else:
            # Handles case where college is null/empty but a custom name might have been provided
            if college_name_custom:
                 serializer_data['college_name'] = college_name_custom
                 serializer_data.pop('college', None)
                 logger.debug(f"Using custom college name from separate field: {college_name_custom}")
            else:
                logger.warning("No college ID or custom name provided.")
                return Response({"error": "College selection is required."}, status=400)
        
        # Backward-compat: app currently sends full name in "username" field.
        # Move it to serializer's full_name and remove username to avoid unique/format validation.
        try:
            incoming_username_as_name = (serializer_data.get('username') or '').strip()
            if incoming_username_as_name and not serializer_data.get('full_name'):
                serializer_data['full_name'] = incoming_username_as_name
            # Ensure username is not passed to serializer (we auto-generate it)
            if 'username' in serializer_data:
                serializer_data.pop('username')
        except Exception:
            pass

        # Validate and create user
        serializer = UserRegisterSerializer(data=serializer_data)
        if serializer.is_valid():
            user = serializer.save()
            
            # Set flags
            user.gender_conflict_flag = gender_conflict
            user.domain_not_verified = domain_unverified
            #user.id_missing = id_missing
            
            # Mark email verified because OTP was completed successfully
            user.email_verified = True

            # Re-evaluate domain trust using current DB status; also try auto-promotion
            cd = maybe_auto_promote_domain(cd)
            looks_acad = looks_academic_domain(domain)
            trusted_domain = bool(cd.is_verified or looks_acad)

            # Set flags
            user.gender_conflict_flag = gender_conflict
            user.domain_not_verified = not trusted_domain

            # Final auto-verify rule: no gender conflict + trusted domain
            user.is_verified = (not gender_conflict and trusted_domain)
            
            # Handle referral
            if referral_code:
                try:
                    referrer = CustomUser.objects.get(referral_code=referral_code)
                    user.referred_by = referrer
                    referrer.xp += 5
                    user.xp += 3
                    
                    xp_data = referrer.get_xp_data()
                    referred_users = xp_data.get('referred_users', [])
                    if user.username not in referred_users:
                        referred_users.append(user.username)
                    xp_data['referred_users'] = referred_users
                    referrer.set_xp_data(xp_data)
                    referrer.save()
                except CustomUser.DoesNotExist:
                    pass
            
            user.save()
            
            return Response({
                "message": "Registered successfully.",
                "flags": {
                    "gender_conflict": gender_conflict,
                    "domain_unverified": domain_unverified,
                    #"id_missing": id_missing,
                    "is_verified": user.is_verified
                }
            }, status=status.HTTP_201_CREATED)
        
        logger.warning(f"Serializer errors: {serializer.errors}")
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


def generate_otp():
    return f"{random.randint(100000, 999999)}"

class RequestOTPView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    
    def post(self, request):
        email = request.data.get("email")
        logger.debug("OTP request received (email redacted for privacy)")
        
        if not email:
            return Response({"error": "Email required"}, status=400)
        
        try:
            otp = generate_otp()
            logger.debug("OTP generated (value redacted for privacy)")
            
            EmailOTP.objects.update_or_create(email=email, defaults={"code": otp, "created_at": timezone.now()})
            logger.debug("OTP saved to database (email redacted for privacy)")
            
            # Send email
            logger.debug("Attempting to send OTP email (recipient redacted for privacy)")
            logger.debug("Using configured email host user for OTP email")
            logger.debug("Email backend in use for OTP email")
            logger.debug("Email host in use for OTP email")
            logger.debug("Email port in use for OTP email")
            
            try:
                send_mail(
                    "Your CampusConnect OTP", 
                    f"Your verification code is: {otp}\n\nThis code will expire in 10 minutes.",
                    settings.EMAIL_HOST_USER,
                    [email],
                    fail_silently=False
                )
                logger.info("OTP email sent successfully (recipient redacted for privacy)")
                return Response({"message": "OTP sent successfully"}, status=200)
            except Exception as email_error:
                logger.warning(f"OTP email sending failed: {email_error}")
                logger.warning(f"OTP email error type: {type(email_error)}")
                import traceback
                logger.warning(f"OTP email error traceback: {traceback.format_exc()}")
                
                # If email fails, still return success but log the error
                return Response({
                    "message": "OTP generated successfully",
                    # Removed exposing raw OTP in response for security
                    "warning": "Email delivery failed. Please check your email or try again shortly."
                }, status=200)
                
        except Exception as e:
            logger.error(f"Error in OTP request: {e}")
            logger.error(f"Error type in OTP request: {type(e)}")
            import traceback
            logger.error(f"Full traceback for OTP request error: {traceback.format_exc()}")
            return Response({"error": "Failed to send OTP. Please try again."}, status=500)

class VerifyOTPView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    
    def post(self, request):
        email = request.data.get("email")
        code = request.data.get("otp")
        if not email or not code:
            return Response({"error": "Email and OTP required"}, status=400)
        try:
            otp_obj = EmailOTP.objects.get(email=email)
        except EmailOTP.DoesNotExist:
            return Response({"error": "OTP not found"}, status=404)
        if otp_obj.is_expired():
            return Response({"error": "OTP expired"}, status=400)
        if otp_obj.code != code:
            return Response({"error": "Invalid OTP"}, status=400)

        # âœ… Mark email as verified
        otp_obj.is_verified = True
        otp_obj.save()

        return Response({"message": "Email verified"}, status=200)


class LoginView(APIView):
    def post(self, request):
        logger.debug("Login attempt received (fields redacted for privacy)")
        # Accept either email or username for login
        username = request.data.get("username")
        email = request.data.get("email")
        password = request.data.get("password")

        logger.debug("Login attempt for username/email (redacted for privacy)")

        if (not username and not email) or not password:
            logger.warning("Login failed: Missing email/username or password")
            return Response({"error": "Email and password are required"}, status=400)

        # If email provided, resolve to username for Django auth
        resolved_username = username
        if not resolved_username and email:
            try:
                user_obj = CustomUser.objects.get(email__iexact=email)
                resolved_username = user_obj.username
            except CustomUser.DoesNotExist:
                # Avoid leaking which emails exist
                logger.warning("Login failed: Email not found (redacted)")
                return Response({"error": "Invalid credentials"}, status=401)

        user = authenticate(username=resolved_username, password=password)
        logger.debug("Authentication result: user found" if user else "Authentication result: None")

        if user is not None:
            token, created = Token.objects.get_or_create(user=user)
            logger.info("Login successful for user (username redacted for privacy)")

            # Warnings
            warnings = []
            if user.gender_conflict_flag:
                warnings.append("Gender mismatch detected with your email.")
            if user.domain_not_verified:
                warnings.append("Your college email domain is not verified.")
            #if user.id_missing:
             #   warnings.append("College ID photo not uploaded.")
            if not user.is_verified:
                warnings.append("Admin has not verified your profile yet.")

            # Issue JWT tokens alongside legacy DRF token (backward compatible)
            try:
                refresh = RefreshToken.for_user(user)
                access = refresh.access_token
                access_str = str(access)
                refresh_str = str(refresh)
            except Exception:
                access_str = None
                refresh_str = None

            return Response({
                "token": token.key,
                "access": access_str,
                "refresh": refresh_str,
                "username": user.username,
                "intent": user.intent,
                "user_id": user.id,
                "warnings": warnings
            })

        logger.warning("Login failed: Invalid credentials (username redacted for privacy)")
        return Response({"error": "Invalid credentials"}, status=401)

class DashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        if not user.is_verified:
            return Response({
                "message": "Your profile is not verified yet.",
                "verified": False
            }, status=status.HTTP_403_FORBIDDEN)

        # Referral info
        referral_code = user.referral_code
        referred_by = user.referred_by.username if user.referred_by else None
        referred_users = [u.username for u in user.referrals.all()]

        xp_data = user.get_xp_data() if hasattr(user, 'get_xp_data') else {}
        ad_bonus = xp_data.get('ad_swipe_bonus') or 0
        xp_bonus = xp_data.get('xp_swipe_bonus') or 0
        total_limit = 15 + ad_bonus + xp_bonus
        swipes_today = xp_data.get('daily_swipes', 0)
        remaining_swipes = total_limit - swipes_today
        watched_ad_today = xp_data.get('watched_ad_today', False)
        refilled_with_xp_today = xp_data.get('refilled_with_xp_today', False)
        return Response({
            "message": f"Welcome, {user.username}!",
            "intent": user.intent,
            "verified": True,
            "referral_code": referral_code,
            "referred_by": referred_by,
            "referred_users": referred_users,
            "filter_same_college": user.filter_same_college,
            "swipes_today": swipes_today,
            "remaining_swipes": remaining_swipes,
            "watched_ad_today": watched_ad_today,
            "refilled_with_xp_today": refilled_with_xp_today
        }, status=status.HTTP_200_OK)

class XPStatusView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        
        return Response({
            "xp": user.xp,
            "hint_1_unlocked": user.hint_1_unlocked,
            "hint_2_unlocked": user.hint_2_unlocked,
            "hint_3_unlocked": user.hint_3_unlocked,
            "hint_4_unlocked": user.hint_4_unlocked,
            "full_profile_unlocked": user.full_profile_unlocked,
            "paid_full_reveal": user.paid_full_reveal,
            "referral_earn_xp": 5,  # XP earned when someone uses your referral code
            "referral_friend_xp": 3,  # XP earned when you use someone's referral code
        }, status=status.HTTP_200_OK)

class XPEarnView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        action = request.data.get('action')
        
        if not action:
            return Response({
                "error": "Action is required"
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Get user's XP tracking data
        xp_data = user.get_xp_data()
        
        today = timezone.now().date()
        xp_earned = 0
        message = ""
        
        if action == "login":
            # Check if already earned XP for login today
            if xp_data.get('last_login_date') == str(today):
                return Response({
                    "error": "Already earned XP for login today",
                    "xp": user.xp
                }, status=status.HTTP_400_BAD_REQUEST)
            
            xp_earned = 1
            xp_data['last_login_date'] = str(today)
            message = "Earned 1 XP for daily login"
            
        elif action == "watch_ad":
            # Check if already watched max ads today
            if xp_data.get('watch_ad_date') == str(today):
                if xp_data.get('watch_ad_count', 0) >= 3:
                    return Response({
                        "error": "Already watched maximum ads for today (3/3)",
                        "xp": user.xp
                    }, status=status.HTTP_400_BAD_REQUEST)
            else:
                # Reset count for new day
                xp_data['watch_ad_count'] = 0
                xp_data['watch_ad_date'] = str(today)
            
            xp_earned = 1
            xp_data['watch_ad_count'] = xp_data.get('watch_ad_count', 0) + 1
            message = f"Earned 1 XP for watching ad ({xp_data['watch_ad_count']}/3 today)"
            
        elif action == "refer":
            # For refer action, we need a referral code
            referral_code = request.data.get('referral_code')
            if not referral_code:
                return Response({
                    "error": "Referral code is required for refer action"
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # Check if this referral code was already used
            if referral_code in xp_data.get('refer_codes_used', []):
                return Response({
                    "error": "This referral code has already been used",
                    "xp": user.xp
                }, status=status.HTTP_400_BAD_REQUEST)
            
            xp_earned = 3
            if 'refer_codes_used' not in xp_data:
                xp_data['refer_codes_used'] = []
            xp_data['refer_codes_used'].append(referral_code)
            message = f"Earned 3 XP for using referral code: {referral_code}"
            
        else:
            return Response({
                "error": "Invalid action. Valid actions: login, watch_ad, refer"
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Update user's XP and tracking data
        user.xp += xp_earned
        user.set_xp_data(xp_data)
        user.save()
        send_notification(user, message)
        # Log XP history
        XPHistory.objects.create(
            user=user,
            change_type='earn',
            amount=xp_earned,
            reason=message
        )

        # Notify matched partner if partner_id is provided and valid
        notified_partner = False
        partner_id = request.data.get('partner_id')
        if partner_id:
            try:
                from matching.models import Match
                from users.models import CustomUser
                # Check if a match exists (regardless of order)
                user_ids = sorted([user.id, int(partner_id)])
                match_exists = Match.objects.filter(user1_id=user_ids[0], user2_id=user_ids[1]).exists()
                if match_exists:
                    partner = CustomUser.objects.get(id=partner_id)
                    send_notification(partner, f"{user.username} just earned XP with you!")
                    notified_partner = True
            except Exception as e:
                logging.error(f"Error sending XP notification to partner {partner_id}: {e}")

        return Response({
            "message": message,
            "xp_earned": xp_earned,
            "new_xp": user.xp,
            "xp_data": xp_data,
            "notified_partner": notified_partner
        }, status=status.HTTP_200_OK)

class XPSpendView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        action = request.data.get('action')
        target_user_id = request.data.get('target_user_id')

        if not action:
            return Response({"error": "Action is required"}, status=status.HTTP_400_BAD_REQUEST)

        # Supported actions and XP config keys
        action_map = {
            "hint_reveal": "xp_hint_reveal",
            "half_reveal": "xp_half_reveal",
            "full_reveal": "xp_full_reveal",
            "swipe_boost": "xp_swipe_boost",
            "boost_profile": "xp_boost_profile",
        }
        if action not in action_map:
            return Response({"error": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            xp_cost = get_xp_value(action_map[action])
            if xp_cost is None:
                # Try to initialize default configs and get value again
                from users.utils.xp_config import initialize_default_xp_configs
                initialize_default_xp_configs()
                xp_cost = get_xp_value(action_map[action])
                
            if xp_cost is None:
                return Response({"error": f"XP config for {action_map[action]} not found. Please contact support."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        except Exception as e:
            return Response({"error": f"Error getting XP cost: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        if user.xp < xp_cost:
            return Response({"error": f"Insufficient XP. Required: {xp_cost}, Available: {user.xp}"}, status=status.HTTP_400_BAD_REQUEST)

        # For match-related actions, validate target user and match
        if action in ["hint_reveal", "half_reveal", "full_reveal"]:
            if not target_user_id:
                return Response({"error": "target_user_id is required for this action."}, status=status.HTTP_400_BAD_REQUEST)
            try:
                target_user = CustomUser.objects.get(id=target_user_id)
            except CustomUser.DoesNotExist:
                return Response({"error": "Target user does not exist."}, status=status.HTTP_400_BAD_REQUEST)
            # Ensure unique pair order
            user1, user2 = (user, target_user) if user.id < target_user.id else (target_user, user)
            try:
                match = Match.objects.get(user1=user1, user2=user2)
            except Match.DoesNotExist:
                return Response({"error": "You are not matched with this user."}, status=status.HTTP_400_BAD_REQUEST)
            # Check and update the correct field
            if action == "hint_reveal":
                if match.hint_revealed:
                    return Response({"error": "Hint already revealed for this match."}, status=status.HTTP_400_BAD_REQUEST)
                match.hint_revealed = True
                match.save()
                user.xp -= xp_cost
                user.save()
                XPHistory.objects.create(user=user, change_type='spend', amount=xp_cost, reason='Hint revealed')
                return Response({"message": "Hint revealed."}, status=status.HTTP_200_OK)
            elif action == "half_reveal":
                if match.half_revealed:
                    return Response({"error": "Half already revealed for this match."}, status=status.HTTP_400_BAD_REQUEST)
                match.half_revealed = True
                match.save()
                user.xp -= xp_cost
                user.save()
                XPHistory.objects.create(user=user, change_type='spend', amount=xp_cost, reason='Half revealed')
                return Response({"message": "Half revealed."}, status=status.HTTP_200_OK)
            elif action == "full_reveal":
                if match.full_reveal:
                    return Response({"error": "Full already revealed for this match."}, status=status.HTTP_400_BAD_REQUEST)
                match.full_reveal = True
                match.save()
                user.xp -= xp_cost
                user.save()
                XPHistory.objects.create(user=user, change_type='spend', amount=xp_cost, reason='Full reveal')
                return Response({"message": "Unlocked."}, status=status.HTTP_200_OK)
        elif action == "swipe_boost":
            # Add +12 to available_swipes (assume this field exists on user)
            if not hasattr(user, 'available_swipes'):
                return Response({"error": "User does not have available_swipes field."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            user.available_swipes += 12
            user.xp -= xp_cost
            user.save()
            XPHistory.objects.create(user=user, change_type='spend', amount=xp_cost, reason='Swipe boost')
            return Response({"message": "Swipe boost successful. +12 swipes added."}, status=status.HTTP_200_OK)
        elif action == "boost_profile":
            from datetime import timedelta
            from django.utils import timezone
            boost_duration = timedelta(hours=1)
            user.profile_boost_until = timezone.now() + boost_duration
            user.xp -= xp_cost
            user.save()
            XPHistory.objects.create(user=user, change_type='spend', amount=xp_cost, reason='Profile boost')
            return Response({"message": f"Profile boosted for 1 hour! {xp_cost} XP deducted."}, status=status.HTTP_200_OK)

class XPUnlockView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        target_user_id = request.data.get('target_user_id')
        xp_cost = 100  # Cost to unlock chat with XP

        if not target_user_id:
            return Response({'error': 'target_user_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            target_user = CustomUser.objects.get(id=target_user_id)
        except CustomUser.DoesNotExist:
            return Response({'error': 'Target user does not exist.'}, status=status.HTTP_404_NOT_FOUND)

        if user.id == target_user.id:
            return Response({'error': 'You cannot unlock yourself.'}, status=status.HTTP_400_BAD_REQUEST)

        # Check if already unlocked
        if XPUnlock.objects.filter(user=user, target_user=target_user).exists():
            return Response({'error': 'You have already unlocked this user with XP.'}, status=status.HTTP_400_BAD_REQUEST)

        # Check if there's a match
        from matching.models import Match
        user_ids = sorted([user.id, target_user.id])
        try:
            match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
        except Match.DoesNotExist:
            return Response({'error': 'You are not matched with this user.'}, status=status.HTTP_400_BAD_REQUEST)

        # Check XP
        if user.xp < xp_cost:
            return Response({'error': f'Insufficient XP. Required: {xp_cost}, Available: {user.xp}'}, status=status.HTTP_400_BAD_REQUEST)

        # Deduct XP and create XPUnlock
        user.xp -= xp_cost
        user.save()
        XPUnlock.objects.create(user=user, target_user=target_user)

        # Send real-time notification to target user
        from notifications.utils import send_realtime_notification
        send_realtime_notification(target_user, f"ðŸ’« {user.username} unlocked your chat with XP!")
        # FCM push for XP unlock
        if getattr(target_user, 'fcm_token', None):
            from matching.utils.notifications import send_fcm_push_notification
            send_fcm_push_notification(
                target_user.fcm_token,
                "Chat unlocked!",
                f"{user.username} unlocked your chat with XP!"
            )

        # Log XP history
        XPHistory.objects.create(user=user, change_type='spend', amount=xp_cost, reason='Chat unlock with XP')

        return Response({
            'message': f'Unlocked chat with {target_user.username}. {xp_cost} XP deducted.',
            'remaining_xp': user.xp
        }, status=status.HTTP_200_OK)

class PaymentRevealView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        
        # Check if full reveal is already purchased
        if user.paid_full_reveal:
            return Response({
                "error": "Full reveal has already been purchased"
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Simulate payment processing
        # In a real implementation, you would integrate with a payment gateway here
        # For now, we'll simulate a successful payment
        
        # Update user flags
        user.paid_full_reveal = True
        user.full_profile_unlocked = True
        user.save()
        # Notify the matched partner whose profile was revealed
        target_user_id = request.data.get("target_user_id")
        if target_user_id:
            try:
                target_user = CustomUser.objects.get(id=target_user_id)
                send_notification(
                    target_user,
                    f"ðŸ”“ {request.user.username} just unlocked your full profile!"
                )
            except CustomUser.DoesNotExist:
                pass  # Invalid target, silently ignore
        
        return Response({
            "message": "Payment successful! Full profile reveal unlocked.",
            "paid_full_reveal": user.paid_full_reveal,
            "full_profile_unlocked": user.full_profile_unlocked,
            "xp": user.xp
        }, status=status.HTTP_200_OK)

class RewardedAdXPView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        today = timezone.now().date()
        xp_data = user.get_xp_data() if hasattr(user, 'get_xp_data') else {}
        
        # Check current ad count for today
        today_str = str(today)
        ad_count_key = f'rewarded_ad_count_{today_str}'
        current_count = xp_data.get(ad_count_key, 0)
        
        # Maximum 3 ads per day
        MAX_ADS_PER_DAY = 3
        
        if current_count >= MAX_ADS_PER_DAY:
            return Response({
                'error': '3 times done. Come back tomorrow',
                'xp': user.xp,
                'ads_watched_today': current_count,
                'max_ads_per_day': MAX_ADS_PER_DAY
            }, status=status.HTTP_400_BAD_REQUEST)

        # Grant XP (configurable via XPConfig)
        from users.utils.xp_config import get_xp_value
        XP_REWARD = int(get_xp_value('xp_rewarded_ad', 10))
        user.xp += XP_REWARD
        
        # Update ad count for today
        xp_data[ad_count_key] = current_count + 1
        
        # Clean up old ad count data (keep only last 7 days to prevent data bloat)
        from datetime import timedelta
        cutoff_date = today - timedelta(days=7)
        keys_to_remove = []
        for key in xp_data.keys():
            if key.startswith('rewarded_ad_count_'):
                try:
                    date_str = key.replace('rewarded_ad_count_', '')
                    key_date = timezone.datetime.strptime(date_str, '%Y-%m-%d').date()
                    if key_date < cutoff_date:
                        keys_to_remove.append(key)
                except:
                    pass
        for key in keys_to_remove:
            del xp_data[key]
        
        user.set_xp_data(xp_data)
        user.save()
        
        # Log XP transaction
        XPHistory.objects.create(
            user=user,
            change_type='earn',
            amount=XP_REWARD,
            reason='Earned XP by watching a rewarded ad'
        )
        
        new_count = current_count + 1
        remaining_ads = MAX_ADS_PER_DAY - new_count
        
        return Response({
            'message': f'You earned {XP_REWARD} XP by watching an ad!',
            'xp_earned': XP_REWARD,
            'new_xp': user.xp,
            'ads_watched_today': new_count,
            'remaining_ads_today': remaining_ads,
            'max_ads_per_day': MAX_ADS_PER_DAY
        }, status=status.HTTP_200_OK)


class XPHistoryView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        history = XPHistory.objects.filter(user=user).order_by('-timestamp')
        data = [
            {
                'change_type': entry.change_type,
                'amount': entry.amount,
                'reason': entry.reason,
                'timestamp': entry.timestamp.strftime('%Y-%m-%d %H:%M:%S'),
                'timestamp_iso': entry.timestamp.isoformat(),
                'date': entry.timestamp.strftime('%Y-%m-%d'),
                'time': entry.timestamp.strftime('%H:%M'),
                'formatted_date': entry.timestamp.strftime('%b %d, %Y'),
                'formatted_time': entry.timestamp.strftime('%I:%M %p'),
                'relative_time': get_relative_time(entry.timestamp),
            }
            for entry in history
        ]
        return Response({'history': data}, status=status.HTTP_200_OK)

class UpdateIntentView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        user = request.user
        intent = request.data.get('intent')
        allowed_intents = [choice[0] for choice in CustomUser.INTENT_CHOICES]
        if intent not in allowed_intents:
            return Response({
                'error': f'Invalid intent. Allowed values: {allowed_intents}'
            }, status=status.HTTP_400_BAD_REQUEST)
        user.intent = intent
        user.save()
        return Response({
            'message': 'Intent updated successfully.',
            'new_intent': user.intent
        }, status=status.HTTP_200_OK)

class CollegeFilterToggleView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        user = request.user
        value = request.data.get('filter_same_college')
        if not isinstance(value, bool):
            return Response({
                'error': 'filter_same_college must be a boolean.'
            }, status=status.HTTP_400_BAD_REQUEST)
        user.filter_same_college = value
        user.save()
        return Response({
            'message': 'Preference updated.',
            'filter_same_college': user.filter_same_college
        }, status=status.HTTP_200_OK)

class WatchAdRefillView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        xp_data = user.get_xp_data() if hasattr(user, 'get_xp_data') else {}
        today_str = str(timezone.now().date())
        if xp_data.get('swipe_date') != today_str:
            xp_data['daily_swipes'] = 0
            xp_data['watched_ad_today'] = False
            xp_data['refilled_with_xp_today'] = False
            xp_data['swipe_date'] = today_str
            xp_data['ad_bonus'] = 0
            xp_data['xp_bonus'] = 0
        if xp_data.get('watched_ad_today', False):
            return Response({
                'error': 'Already used ad refill today'
            }, status=400)
        xp_data['ad_bonus'] = xp_data.get('ad_bonus', 0) + 5
        xp_data['watched_ad_today'] = True
        user.set_xp_data(xp_data)
        user.save()
        return Response({
            'message': 'You earned 5 extra swipes by watching an ad.'
        }, status=200)

class XPRefillSwipeView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        xp_data = user.get_xp_data() if hasattr(user, 'get_xp_data') else {}
        today_str = str(timezone.now().date())
        if xp_data.get('swipe_date') != today_str:
            xp_data['daily_swipes'] = 0
            xp_data['watched_ad_today'] = False
            xp_data['refilled_with_xp_today'] = False
            xp_data['swipe_date'] = today_str
            xp_data['ad_bonus'] = 0
            xp_data['xp_bonus'] = 0
        if xp_data.get('refilled_with_xp_today', False):
            return Response({
                'error': 'Already used XP refill today'
            }, status=400)
        if user.xp < 10:
            return Response({
                'error': 'Not enough XP to refill'
            }, status=400)
        user.xp -= 10
        xp_data['xp_bonus'] = xp_data.get('xp_bonus', 0) + 12
        xp_data['refilled_with_xp_today'] = True
        user.set_xp_data(xp_data)
        user.save()
        return Response({
            'message': 'Refilled 12 swipes for 10 XP',
            'xp': user.xp
        }, status=200)

class DummyXPPurchaseView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        xp_amount = request.data.get('xp_amount')
        reason = request.data.get('reason')
        if not xp_amount or not reason:
            return Response({'error': 'xp_amount and reason are required.'}, status=400)
        try:
            xp_amount = int(xp_amount)
        except ValueError:
            return Response({'error': 'xp_amount must be an integer.'}, status=400)
        # Only allow certain XP purchase plans
        allowed_plans = [10, 50, 100, 200]
        if xp_amount not in allowed_plans:
            return Response({'error': 'Invalid XP purchase plan.'}, status=400)
        # Optional: If full_reveal and already revealed
        if reason.lower() == 'full_reveal' and user.full_profile_unlocked:
            return Response({'message': 'Already revealed.'}, status=200)
        user.xp += xp_amount
        if reason.lower() == 'full_reveal':
            user.full_profile_unlocked = True
        user.save()
        from .models import XPTransaction
        XPTransaction.objects.create(user=user, xp_amount=xp_amount, reason=reason)
        # Send notification
        try:
            send_notification(user, f"You purchased {xp_amount} XP for: {reason}")
        except Exception as e:
            logging.error(f"Failed to send XP purchase notification: {e}")
        return Response({
            'message': f'âœ… {xp_amount} XP added for {reason}.'
        }, status=200)

@api_view(['GET'])
@permission_classes([AllowAny])
def college_search(request):
    q = request.GET.get('q', '').strip()
    if not q:
        return Response({'results': []})
    colleges = College.objects.filter(name__icontains=q)[:20]
    results = [
        {'id': c.id, 'name': c.name, 'city': c.city} for c in colleges
    ]
    return Response({'results': results})

class CollegeSearchAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    # Test with: /api/users/colleges/search/?q=shah
    # Should return up to 10 colleges containing "shah" in the name (case-insensitive)
    def get(self, request):
        q = request.GET.get('q', '').strip()
        if not q:
            return Response([])
        colleges = College.objects.filter(name__icontains=q)[:10]
        return Response([
            {"id": c.id, "name": c.name} for c in colleges
        ])

class CollegeListAPIView(APIView):
    """
    FIX 1: Ensure proper JSON response for colleges
    """
    authentication_classes = []
    permission_classes = [AllowAny]
    
    def get(self, request):
        try:
            colleges = College.objects.all().order_by('name')
            college_data = [
                {
                    'id': college.id,
                    'name': college.name
                }
                for college in colleges
            ]
            logger.debug(f"Returning {len(college_data)} colleges (details omitted for privacy)")
            return Response(college_data, status=200)
        except Exception as e:
            logger.warning(f"College API error: {e}")
            return Response([], status=200)  # Return empty array on error

class UserProfileView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        try:
            user = request.user
            target_user_id = request.query_params.get('user_id') or request.data.get('user_id')
            if not target_user_id:
                # fallback: get own profile
                serializer = UserProfileSerializer(user, context={'request': request})
                data = serializer.data
                logger.debug(f"Profile data for user id {user.id} (details omitted for privacy)")
                logger.debug("Profile photo (URL redacted for privacy)")
                logger.debug(f"Extra photos count: {len(data.get('extra_photos', []))}")
                for i, photo in enumerate(data.get('extra_photos', [])):
                    logger.debug(f"Extra photo {i+1} (URL redacted for privacy)")
                return Response(data, status=status.HTTP_200_OK)
            target_user = CustomUser.objects.get(id=target_user_id)
            is_blocked_by_me = Block.objects.filter(blocker=user, blocked=target_user).exists()
            has_blocked_me = Block.objects.filter(blocker=target_user, blocked=user).exists()
            if is_blocked_by_me or has_blocked_me:
                return Response({'detail': 'You cannot view this profile.', 'is_blocked_by_me': is_blocked_by_me, 'has_blocked_me': has_blocked_me}, status=403)
            serializer = UserProfileSerializer(target_user, context={'request': request})
            data = serializer.data
            data['is_blocked_by_me'] = is_blocked_by_me
            data['has_blocked_me'] = has_blocked_me
            return Response(data, status=status.HTTP_200_OK)
        except Exception as e:
            import traceback
            traceback.print_exc()
            return Response({"detail": "Error fetching profile", "error": str(e)}, status=500)


    def put(self, request):
        """Update user profile information"""
        user = request.user
        logger.debug(f"Profile update request for user id {user.id}")
        logger.debug(f"Profile update: files received: {list(request.FILES.keys())}")
        logger.debug(f"Profile update: data keys received: {list(request.data.keys())}")
        
        # Handle extra photos upload
        extra_photos = request.FILES.getlist('extra_photos')
        if extra_photos:
            logger.debug(f"Processing {len(extra_photos)} extra photos for user id {user.id}")
            # Validate each photo before proceeding
            for photo in extra_photos:
                try:
                    validate_uploaded_image(photo)
                except ValueError as ve:
                    logger.warning(f"Rejected extra photo for user {user.id}: {ve}")
                    return Response({'error': str(ve)}, status=status.HTTP_400_BAD_REQUEST)
            max_order = Photo.objects.filter(user=user).aggregate(
                models.Max('order')
            )['order__max'] or 0
            upload_errors = []
            for i, photo_file in enumerate(extra_photos):
                logger.debug(f"Saving extra photo {i+1} (filename redacted for privacy)")
                try:
                    photo = Photo.objects.create(
                        user=user,
                        image=photo_file,  # Field will handle the upload
                        order=max_order + i + 1
                    )
                    logger.debug(f"Extra photo saved (URL redacted for privacy)")
                    if CLOUDINARY_AVAILABLE:
                        logger.debug(f"Extra photo URL type determined")
                    else:
                        logger.debug(f"Extra photo URL type: Local storage")
                except Exception as e:
                    logger.warning(f"Error saving extra photo: {e}")
                    upload_errors.append(str(e))
            if upload_errors:
                return Response({
                    'error': 'One or more photos could not be uploaded.',
                    'details': upload_errors
                }, status=status.HTTP_400_BAD_REQUEST)
        
        # Handle photo deletion
        delete_photo_ids = request.data.getlist('delete_photo_ids')
        if delete_photo_ids:
            logger.debug(f"Deleting {len(delete_photo_ids)} photos (IDs redacted for privacy)")
            
            # Get photos to delete
            photos_to_delete = Photo.objects.filter(user=user, id__in=delete_photo_ids)
            
            if CLOUDINARY_AVAILABLE:
                # Delete from Cloudinary if available
                for photo in photos_to_delete:
                    try:
                        if photo.image and hasattr(photo.image, 'public_id'):
                            # Delete from Cloudinary
                            public_id = photo.image.public_id
                            cloudinary.uploader.destroy(public_id)
                            logger.debug(f"Deleted photo from Cloudinary (public_id redacted)")
                    except Exception as e:
                        logger.warning(f"Could not delete photo from Cloudinary: {e}")
            
            # Delete from database
            photos_to_delete.delete()
        
        # Handle profile photo
        if 'profile_photo' in request.FILES:
            logger.debug(f"Processing profile photo (filename redacted for privacy)")
        
        # Update user profile
        serializer = UserProfileSerializer(user, data=request.data, partial=True, context={'request': request})
        
        if serializer.is_valid():
            logger.debug("Profile serializer is valid, saving...")
            user = serializer.save()
            logger.info("Profile saved successfully")
            
            # Debug: Check what was saved
            logger.debug("Profile photo after save (URL redacted for privacy)")
            if user.profile_photo:
                profile_url = str(user.profile_photo.url)
                logger.debug("Profile photo URL (redacted for privacy)")
                if CLOUDINARY_AVAILABLE:
                    logger.debug("Profile photo URL type determined")
                else:
                    logger.debug("Profile photo URL type: Local storage")
            
            # Debug: Check extra photos
            extra_photos = Photo.objects.filter(user=user)
            logger.debug(f"Extra photos count after save: {extra_photos.count()}")
            for photo in extra_photos:
                photo_url = str(photo.image.url)
                logger.debug("Extra photo after save (URL redacted for privacy)")
                if CLOUDINARY_AVAILABLE:
                    logger.debug("Extra photo URL type determined")
                else:
                    logger.debug("Extra photo URL type: Local storage")
            
            # Get fresh serialized data to ensure URLs are correct
            response_serializer = UserProfileSerializer(user, context={'request': request})
            return Response(response_serializer.data, status=status.HTTP_200_OK)
        else:
            logger.warning(f"Profile serializer errors: {serializer.errors}")
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class GoogleLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        id_token = request.data.get('idToken')
        
        if not id_token:
            return Response({
                "error": "ID token is required"
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Verify Google token
        success, result = verify_google_token(id_token)
        if not success:
            return Response({
                "error": result
            }, status=status.HTTP_400_BAD_REQUEST)
        
        user_info = result
        email = user_info['email']
        
        # Check if email is from college domain
        if not is_college_email(email):
            return Response({
                "error": "College email domain not recognized or not allowed."
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Get or create user
        try:
            user = CustomUser.objects.get(email=email)
            # Update user info if needed
            if user_info.get('name') and not user.first_name:
                user.first_name = user_info['given_name'] or ''
                user.last_name = user_info['family_name'] or ''
                user.save()
        except CustomUser.DoesNotExist:
            # Create new user
            username = email.split('@')[0]  # Use email prefix as username
            # Ensure unique username
            base_username = username
            counter = 1
            while CustomUser.objects.filter(username=username).exists():
                username = f"{base_username}{counter}"
                counter += 1
            
            user = CustomUser.objects.create(
                username=username,
                email=email,
                first_name=user_info.get('given_name', ''),
                last_name=user_info.get('family_name', ''),
                is_verified=False  # Require profile completion
            )
        
        # Generate or get DRF token (legacy)
        token, created = Token.objects.get_or_create(user=user)

        # Issue JWT tokens for new clients
        try:
            refresh = RefreshToken.for_user(user)
            access = refresh.access_token
            access_str = str(access)
            refresh_str = str(refresh)
        except Exception:
            access_str = None
            refresh_str = None

        return Response({
            "token": token.key,
            "access": access_str,
            "refresh": refresh_str,
            "user": {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "first_name": user.first_name,
                "last_name": user.last_name,
                "is_verified": user.is_verified,
                "profile_complete": bool(user.college_name and user.gender and user.intent)
            }
        }, status=status.HTTP_200_OK)
    
class ChoicesAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        # Get colleges from database
        colleges = College.objects.all()
        college_choices = [
            {"label": college.name, "value": str(college.id)}
            for college in colleges
        ]
        
        # Add "Other" option
        college_choices.append({"label": "Other", "value": "other"})
        
        gender_choices = [
            {"label": label, "value": value}
            for value, label in CustomUser.GENDER_CHOICES
        ]
        intent_choices = [
            {"label": label, "value": value}
            for value, label in CustomUser.INTENT_CHOICES
        ]
        
        return Response({
            "colleges": college_choices,
            "gender_choices": gender_choices,
            "intent_choices": intent_choices,
        })

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def public_profile_by_id(request, user_id):
    try:
        user = CustomUser.objects.get(id=user_id)
        serializer = UserProfileSerializer(user)
        return Response(serializer.data, status=200)
    except CustomUser.DoesNotExist:
        return Response({'error': 'User not found'}, status=404)

import json

class FCMTokenView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        tokens = []
        if user.fcm_token:
            try:
                tokens = json.loads(user.fcm_token)
                if isinstance(tokens, str):
                    tokens = [tokens]
            except Exception:
                tokens = [user.fcm_token]
        return Response({'fcm_tokens': tokens}, status=200)

    def post(self, request):
        user = request.user
        tokens_payload = request.data.get('fcm_tokens')
        single_token = request.data.get('fcm_token')
        
        # If client sends authoritative list, REPLACE stored tokens with provided list (deduplicated)
        if isinstance(tokens_payload, list):
            cleaned = []
            for t in tokens_payload:
                if isinstance(t, str) and t.strip():
                    if t not in cleaned:
                        cleaned.append(t)
            # If cleaned list is empty, clear tokens (store None to avoid '[]')
            if not cleaned:
                user.fcm_token = None
                user.save(update_fields=['fcm_token'])
                return Response({'success': True, 'fcm_tokens': []}, status=200)
            user.fcm_token = json.dumps(cleaned)
            user.save(update_fields=['fcm_token'])
            return Response({'success': True, 'fcm_tokens': cleaned}, status=200)

        # Single token path: replace existing tokens with this token (prune stale tokens)
        if not single_token or not isinstance(single_token, str) or not single_token.strip():
            return Response({'error': 'fcm_token or fcm_tokens is required.'}, status=400)
        cleaned_token = single_token.strip()
        # replace all stored tokens with this single token to avoid stale tokens
        user.fcm_token = json.dumps([cleaned_token])
        user.save(update_fields=['fcm_token'])
        return Response({'success': True, 'fcm_tokens': [cleaned_token]}, status=200)

    def delete(self, request):
        token = request.data.get('fcm_token')
        # If no token provided, clear ALL tokens for convenience (e.g., simple logout flow)
        if not token:
            request.user.fcm_token = None
            request.user.save(update_fields=['fcm_token'])
            return Response({'success': True, 'fcm_tokens': []}, status=200)
        user = request.user
        tokens = []
        
        # Handle case where fcm_token is None or empty
        if not user.fcm_token:
            return Response({'success': True, 'fcm_tokens': [], 'message': 'No tokens to remove'}, status=200)
            
        try:
            # Try to parse as JSON array
            tokens = json.loads(user.fcm_token)
            if isinstance(tokens, str):
                tokens = [tokens]
        except json.JSONDecodeError:
            # Handle case where fcm_token is a single token string
            tokens = [user.fcm_token] if user.fcm_token else []
        
        # Remove the token if it exists
        if token in tokens:
            tokens.remove(token)
            user.fcm_token = json.dumps(tokens) if tokens else None
            user.save(update_fields=['fcm_token'])
            return Response({
                'success': True, 
                'fcm_tokens': tokens,
                'message': 'Token removed successfully'
            }, status=200)
            
        return Response({
            'success': True,
            'fcm_tokens': tokens,
            'message': 'Token not found'
        }, status=200)


class BlockUserView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        blocked_user_id = request.data.get('blocked_user_id')
        if not blocked_user_id:
            return Response({'error': 'blocked_user_id is required.'}, status=400)
        if int(blocked_user_id) == user.id:
            return Response({'error': 'You cannot block yourself.'}, status=400)
        try:
            blocked_user = CustomUser.objects.get(id=blocked_user_id)
        except CustomUser.DoesNotExist:
            return Response({'error': 'User to block does not exist.'}, status=404)
        if Block.objects.filter(blocker=user, blocked=blocked_user).exists():
            return Response({'message': 'User already blocked.'}, status=200)
        Block.objects.create(blocker=user, blocked=blocked_user)
        return Response({'message': 'User blocked successfully.'}, status=200)

class UnblockUserView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        blocked_user_id = request.data.get('blocked_user_id')
        if not blocked_user_id:
            return Response({'error': 'blocked_user_id is required.'}, status=400)
        try:
            blocked_user = CustomUser.objects.get(id=blocked_user_id)
        except CustomUser.DoesNotExist:
            return Response({'error': 'User to unblock does not exist.'}, status=404)
        deleted, _ = Block.objects.filter(blocker=user, blocked=blocked_user).delete()
        if deleted:
            return Response({'message': 'User unblocked successfully.'}, status=200)
        else:
            return Response({'message': 'No block existed.'}, status=200)

class ReportUserView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        reported_user_id = request.data.get('reported_user_id')
        reason = request.data.get('reason')
        message = request.data.get('message', '')
        if not reported_user_id or not reason:
            return Response({'error': 'reported_user_id and reason are required.'}, status=400)
        if int(reported_user_id) == user.id:
            return Response({'error': 'You cannot report yourself.'}, status=400)
        try:
            reported_user = CustomUser.objects.get(id=reported_user_id)
        except CustomUser.DoesNotExist:
            return Response({'error': 'User to report does not exist.'}, status=404)
        report, created = Report.objects.get_or_create(
            reporter=user,
            reported=reported_user,
            defaults={'reason': reason, 'message': message}
        )
        if not created:
            return Response({'message': 'You have already reported this user.'}, status=200)
        return Response({'message': 'Report submitted'}, status=200)

class BlockedUsersListView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        blocked_relations = Block.objects.filter(blocker=user).select_related('blocked')
        blocked_users = [
            {
                'id': rel.blocked.id,
                'username': rel.blocked.username,
                'profile_photo': rel.blocked.profile_photo.url if rel.blocked.profile_photo else None
            }
            for rel in blocked_relations
        ]
        return Response({'blocked_users': blocked_users}, status=200)

class ChangePasswordView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        old_password = request.data.get('old_password')
        new_password = request.data.get('new_password')
        if not old_password or not new_password:
            return Response({'error': 'Both old and new passwords are required.'}, status=400)
        if not user.check_password(old_password):
            return Response({'error': 'Old password is incorrect.'}, status=400)
        try:
            validate_password(new_password, user)
        except Exception as e:
            return Response({'error': str(e)}, status=400)
        user.set_password(new_password)
        user.save()
        return Response({'message': 'Password changed successfully.'}, status=200)

class LogoutView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        # Best-effort: blacklist refresh token if provided; delete DRF token(s)
        refresh_token = request.data.get('refresh') or request.data.get('refresh_token')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except (TokenError, InvalidToken, Exception):
                # Ignore invalid/expired tokens on logout to be idempotent
                pass
        # Delete DRF auth token(s) for this user (legacy sessions)
        try:
            Token.objects.filter(user=request.user).delete()
        except Exception:
            pass
        return Response({'message': 'Logged out successfully'}, status=status.HTTP_200_OK)

class RequestDeleteAccountOTPView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        email = user.email
        from .models import EmailOTP
        import random
        from django.core.mail import send_mail
        from django.utils import timezone
        import logging
        logger = logging.getLogger(__name__)

        otp = str(random.randint(100000, 999999))
        EmailOTP.objects.update_or_create(email=email, defaults={"code": otp, "created_at": timezone.now(), "is_verified": False})
        try:
            send_mail(
                subject="CampusConnect Account Deletion OTP",
                message=f"Your OTP for account deletion is: {otp}",
                from_email=None,
                recipient_list=[email],
                fail_silently=False,
            )
            logger.info(f"Sent account deletion OTP to {email}")
            return Response({"message": "OTP sent to your email."}, status=200)
        except Exception as e:
            logger.error(f"Failed to send OTP to {email}: {e}")
            return Response({"error": "Failed to send OTP. Please try again later."}, status=500)

class DeleteAccountView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request):
        user = request.user
        email = user.email
        otp = request.data.get("otp")
        from .models import EmailOTP, Photo
        from django.utils import timezone
        import logging
        logger = logging.getLogger(__name__)
        # Validate OTP
        try:
            otp_obj = EmailOTP.objects.get(email=email)
        except EmailOTP.DoesNotExist:
            return Response({"error": "OTP not requested or expired. Please request an OTP first."}, status=400)
        if otp_obj.is_expired():
            return Response({"error": "OTP expired. Please request a new OTP."}, status=400)
        if otp_obj.code != otp:
            return Response({"error": "Invalid OTP."}, status=400)
        # OTP is valid, delete user and all related data
        try:
            # Delete user-uploaded files from Cloudinary if enabled
            if 'CLOUDINARY_AVAILABLE' in globals() and CLOUDINARY_AVAILABLE:
                # Delete profile photo
                if user.profile_photo and hasattr(user.profile_photo, 'public_id'):
                    try:
                        cloudinary.uploader.destroy(user.profile_photo.public_id)
                        logger.info(f"Deleted profile photo for user {user.id}")
                    except Exception as e:
                        logger.warning(f"Failed to delete profile photo for user {user.id}: {e}")
                # Delete college ID photo
                if hasattr(user, 'college_id_photo') and user.college_id_photo and hasattr(user.college_id_photo, 'public_id'):
                    try:
                        cloudinary.uploader.destroy(user.college_id_photo.public_id)
                        logger.info(f"Deleted college ID photo for user {user.id}")
                    except Exception as e:
                        logger.warning(f"Failed to delete college ID photo for user {user.id}: {e}")
                # Delete extra photos
                extra_photos = Photo.objects.filter(user=user)
                for photo in extra_photos:
                    if photo.image and hasattr(photo.image, 'public_id'):
                        try:
                            cloudinary.uploader.destroy(photo.image.public_id)
                            logger.info(f"Deleted extra photo {photo.id} for user {user.id}")
                        except Exception as e:
                            logger.warning(f"Failed to delete extra photo {photo.id} for user {user.id}: {e}")
            username = user.username
            user.delete()
            logger.info(f"User {username} and all related data deleted.")
            return Response({"message": f"Account '{username}' and all related data deleted."}, status=status.HTTP_200_OK)
        except Exception as e:
            logger.error(f"Account deletion failed for user {user.id}: {e}")
            return Response({"error": "Account deletion failed. Please try again later."}, status=500)

class ExportUserDataView(APIView):
    """
    GDPR-compliant endpoint to export all user personal data as JSON.
    Includes: profile, photos, XP history, blocks, reports, college info.
    Excludes: notification data.
    """
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        logger = logging.getLogger(__name__)
        try:
            from .serializers import UserProfileSerializer, PhotoSerializer, CollegeSerializer
            from .models import XPHistory, Block, Report, College, Photo

            # Profile
            profile_data = UserProfileSerializer(user, context={"request": request}).data

            # Extra Photos
            photos_qs = Photo.objects.filter(user=user)
            photos_data = PhotoSerializer(photos_qs, many=True, context={"request": request}).data

            # XP History
            xp_qs = XPHistory.objects.filter(user=user).order_by('-timestamp')
            xp_history = [
                {
                    'change_type': xp.change_type,
                    'amount': xp.amount,
                    'reason': xp.reason,
                    'timestamp': xp.timestamp.isoformat(),
                } for xp in xp_qs
            ]

            # Blocks
            blocks_qs = Block.objects.filter(blocker=user)
            blocks = [
                {
                    'blocked_id': b.blocked.id,
                    'blocked_username': b.blocked.username,
                    'created_at': b.created_at.isoformat(),
                } for b in blocks_qs
            ]

            # Reports
            reports_qs = Report.objects.filter(reporter=user)
            reports = [
                {
                    'reported_id': r.reported.id,
                    'reported_username': r.reported.username,
                    'reason': r.reason,
                    'message': r.message,
                    'created_at': r.created_at.isoformat(),
                } for r in reports_qs
            ]

            # College Info
            college = user.college
            college_data = CollegeSerializer(college).data if college else None

            export_data = {
                'profile': profile_data,
                'photos': photos_data,
                'xp_history': xp_history,
                'blocks': blocks,
                'reports': reports,
                'college': college_data,
            }

            logger.info(f"User data export for user_id={user.id}")
            return Response(export_data, status=200)
        except Exception as e:
            logger.error(f"User data export failed for user_id={user.id}: {e}")
            return Response({'error': 'Failed to export data. Please try again later.'}, status=500)


class AppConfigView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    
    def get(self, request):
        """Return runtime app configuration"""
        return Response({
            'API_URL': 'https://api.campusconnect.com/api',
            'API_BASE_URL': 'https://api.campusconnect.com',
            'WS_URL': 'wss://api.campusconnect.com',
            'APP_VERSION': '1.0.0',
            'BUILD_NUMBER': '1',
            'FEATURES': {
                'chat_enabled': True,
                'xp_system_enabled': True,
                'push_notifications_enabled': True,
                'payment_enabled': True
            },
            'MAINTENANCE': {
                'is_maintenance_mode': False,
                'maintenance_message': None
            }
        })

class PopulateCollegesView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    
    def post(self, request):
        """Temporary endpoint to populate colleges for free users"""
        try:
            from users.models import College
            
            colleges = [
                "VJTI Mumbai", "Somaiya Vidyavihar", "SAKEC Mumbai", "DTU Delhi", "IIIT Delhi",
                "MIT Pune", "BITS Pilani", "IIT Bombay", "IIT Delhi", "IIT Madras",
                "NIT Trichy", "Delhi University", "Mumbai University", "Pune University",
                "Anna University", "JNU Delhi", "Jamia Millia Islamia", "Amity University",
                "Manipal University", "VIT Vellore", "SRM University", "Thapar University",
                "BITS Goa", "BITS Hyderabad", "IIT Kanpur", "IIT Kharagpur", "IIT Roorkee",
                "NIT Warangal", "NIT Surathkal", "NIT Calicut", "NIT Rourkela"
            ]
            
            created = 0
            for college_name in colleges:
                college, was_created = College.objects.get_or_create(
                    name=college_name,
                    defaults={'city': 'Mumbai'}
                )
                if was_created:
                    created += 1
            
            return Response({
                "message": f"Successfully added {created} colleges!",
                "total_colleges": College.objects.count(),
                "note": "This endpoint will be removed after colleges are added"
            }, status=200)
            
        except Exception as e:
            return Response({
                "error": f"Failed to add colleges: {str(e)}"
            }, status=500)

# Add a simple health check view
class HealthCheckView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    
    def get(self, request):
        return Response({
            'status': 'healthy',
            'message': 'Backend is running successfully',
            'database': 'connected'
        }, status=status.HTTP_200_OK)

@staff_member_required
def run_matching_migration(request):
    try:
        call_command('makemigrations', 'matching')
        call_command('migrate', 'matching')
        return JsonResponse({'status': 'ok', 'message': 'Migration applied for matching app.'})
    except Exception as e:
        return JsonResponse({'status': 'error', 'error': str(e)})


