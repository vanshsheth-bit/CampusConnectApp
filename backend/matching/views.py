from django.shortcuts import render
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.authentication import TokenAuthentication
from users.auth import DualAuthentication
from rest_framework.permissions import IsAuthenticated, IsAdminUser
from users.models import CustomUser, Block
from .models import SwipeHistory, Match, UnlockHint, WhoLikedYou, ChatMessage, BoostedSuggestion, BoostQuota
from django.core.exceptions import ObjectDoesNotExist
from django.db import models
from matching.utils.notifications import send_notification
from django.utils import timezone
from matching.utils.suggestions import reset_suggestion_quota_if_needed
from django.conf import settings
from .serializers import (
    MatchSerializer, SwipeHistorySerializer, UnlockHintSerializer, 
    BoostedSuggestionSerializer, BoostQuotaSerializer, ChatMessageSerializer,
    WhoLikedYouSerializer, WhoLikedYouListSerializer
)
from rest_framework.decorators import api_view, permission_classes
from django.urls import reverse
from django.http import JsonResponse
import random
import os
import logging

logger = logging.getLogger(__name__)

def debug_urls(request):
    """Debug view to check URL patterns in production"""
    try:
        swipe_url = reverse('swipe_profile')
        return JsonResponse({
            'status': 'success',
            'swipe_profile_url': swipe_url,
            'resolved': True
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'error': str(e),
            'resolved': False
        })

def debug_user_intents(user, queryset):
    """Debug helper to log intent matching"""
    logger.info(f"Current user: {user.username}, Intent: {user.intent}, College: {user.college_name}")
    
    # Log all users in queryset with their intents
    for u in queryset[:10]:  # First 10 for debugging
        logger.info(f"Available user: {u.username}, Intent: {u.intent}, College: {u.college_name}")
    
    return queryset

def build_absolute_url(relative_url):
    """Convert relative URL to absolute URL"""
    if not relative_url:
        return None
    if relative_url.startswith('http'):
        return relative_url
    
    # Use the current request's domain or fallback to settings
    from django.conf import settings
    if hasattr(settings, 'SITE_URL'):
        base_url = settings.SITE_URL
    else:
        # Fallback for production
        base_url = "https://campusconnect-backend-366k.onrender.com"
    
    return f"{base_url}{relative_url}"

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from rest_framework.response import Response
from rest_framework import status
from matching.models import ChatMessage

class DeleteMessageView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        message_id = request.data.get('message_id')
        if not message_id:
            return Response({'error': 'message_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            message_id_int = int(message_id)
        except (TypeError, ValueError):
            return Response({'error': "Invalid message_id: must be an integer."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            message = ChatMessage.objects.get(id=message_id_int)
        except ChatMessage.DoesNotExist:
            return Response({'error': 'Message not found.'}, status=status.HTTP_404_NOT_FOUND)
        user = request.user
        # Only sender or receiver can delete
        if message.sender != user and message.receiver != user:
            return Response({'error': 'You do not have permission to delete this message.'}, status=status.HTTP_403_FORBIDDEN)
        message.delete()
        return Response({'success': True, 'message': 'Message deleted.'}, status=status.HTTP_200_OK)

class UnmatchView(APIView):
    """
    Delete the match between the authenticated user and the partner user, and clear messages for that match.
    Accepts either partner_user_id or match_id. If both are provided, match_id takes precedence.
    """
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        match_id = request.data.get('match_id')
        partner_user_id = request.data.get('partner_user_id')

        match = None
        try:
            if match_id:
                # Lookup by match_id and ensure user is part of the match
                m = Match.objects.get(id=int(match_id))
                if user.id not in [m.user1_id, m.user2_id]:
                    return Response({'error': 'You are not part of this match.'}, status=status.HTTP_403_FORBIDDEN)
                match = m
            elif partner_user_id:
                # Lookup by sorted user ids
                try:
                    partner_user_id = int(partner_user_id)
                except (TypeError, ValueError):
                    return Response({'error': 'Invalid partner_user_id.'}, status=status.HTTP_400_BAD_REQUEST)
                user_ids = sorted([user.id, partner_user_id])
                match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
            else:
                return Response({'error': 'match_id or partner_user_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        except Match.DoesNotExist:
            return Response({'error': 'Match not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Delete related chat messages for this match id
        try:
            deleted_count = ChatMessage.objects.filter(match_id=match.id).delete()[0]
        except Exception:
            deleted_count = 0

        # Delete the match
        match.delete()

        # Optionally notify the other user
        try:
            other_user = match.user2 if match.user1_id == user.id else match.user1
            send_notification(other_user, f"⚠️ {user.username} has unmatched you.")
        except Exception:
            pass

        return Response({'success': True, 'messages_deleted': deleted_count}, status=status.HTTP_200_OK)



class SwipeProfileView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        logger.info("SwipeProfileView GET endpoint called.")
        user = request.user

        # 1. Check for BoostedSuggestion first
        boosted = BoostedSuggestion.objects.filter(user=user).first()
        if boosted:
            profile_user = boosted.suggested_user
            BoostedSuggestion.objects.filter(id=boosted.id).delete()

            # Get extra photos with absolute URLs
            extra_photos = []
            for photo in profile_user.extra_photos.all():
                extra_photos.append(build_absolute_url(photo.image.url))
            
            response_data = {
                "user_id": profile_user.id,
                "college_name": profile_user.college_name,
                "gender": profile_user.gender,
                "intent": profile_user.intent,
                "name": profile_user.username,
                "profile_photo": build_absolute_url(profile_user.profile_photo.url if profile_user.profile_photo else (profile_user.college_id_photo.url if profile_user.college_id_photo else None)),
                "bio": profile_user.bio,
                "hobbies": profile_user.hobbies,
                "extra_photos": extra_photos,
                "boosted": True,
                "full_reveal": True
            }

            logger.info("Boosted profile_photo URL returned (not shown for privacy).")
            return Response(response_data, status=status.HTTP_200_OK)

        # 2. Get query parameters
        params = request.query_params
        gender = params.get('gender')
        intent = params.get('intent')
        same_college = params.get('same_college')
        college_id = params.get('college_id')
        year = params.get('year')
        # Default to user's saved preference if param is missing
        if same_college is None:
            same_college = user.filter_same_college
        # Remove emoji from debug print
        logger.debug(f"Query params: gender={gender}, intent={intent}, same_college={same_college}, college_id={college_id}, year={year}")

        logger.debug(f"User info: id={user.id}, gender={user.gender}, intent={user.intent}, college={user.college_name}")
        logger.debug(f"Query params (repeat): gender={gender}, intent={intent}, same_college={same_college}")

        # 3. Start with all users except self and only verified
        queryset = CustomUser.objects.exclude(id=user.id).filter(is_verified=True)
        logger.debug(f"User count after verified filter: {queryset.count()}")

        # 3.1. Filter by college_id if provided
        if college_id:
            try:
                college_id_int = int(college_id)
                queryset = queryset.filter(college_id=college_id_int)
                logger.debug(f"User count after college_id filter ({college_id_int}): {queryset.count()}")
            except Exception as e:
                logger.warning(f"Error parsing/using college_id param: {e}")

        # 3.2. Filter by year if provided
        if year:
            queryset = queryset.filter(year=year)
            logger.debug(f"User count after year filter ({year}): {queryset.count()}")

        # 4. Default gender filter (show opposite gender if not specified)
        if not gender:
            gender = 'F' if user.gender == 'M' else 'M'
        queryset = queryset.filter(gender=gender)
        logger.debug(f"User count after gender filter ({gender}): {queryset.count()}")

        # 5. Intent filter - Show users with COMPATIBLE intents
        if intent:
            # If specific intent is requested, show users with that intent
            queryset = queryset.filter(intent=intent)
            logger.debug(f"User count after intent filter (requested: {intent}): {queryset.count()}")
        else:
            # Default behavior: show users with compatible intents
            user_intent = user.intent
            
            if user_intent == 'DATING':
                # Dating users should see other DATING users
                queryset = queryset.filter(intent='DATING')
                logger.debug(f"Dating user seeing DATING users: {queryset.count()}")
            elif user_intent == 'FRIEND':
                # Friends should see other FRIEND users
                queryset = queryset.filter(intent='FRIEND')
                logger.debug(f"Friend user seeing FRIEND users: {queryset.count()}")
            elif user_intent == 'BOTH':
                # Users with BOTH intent can see everyone
                queryset = queryset.filter(intent__in=['DATING', 'FRIEND', 'BOTH'])
                logger.debug(f"BOTH user seeing all intents: {queryset.count()}")
            else:
                # Fallback: show users with same intent
                queryset = queryset.filter(intent=user_intent)
                logger.debug(f"Fallback filter (user's intent: {user_intent}): {queryset.count()}")

        # 6. Same college filter - Robust boolean parsing
        # def parse_bool(val):
        #     if isinstance(val, bool):
        #         return val
        #     if val is None:
        #         return False
        #     return str(val).strip().lower() in ['true', '1', 'yes', 'on']

        # Always apply college filter based on user preference or parameter
        # is_same_college = parse_bool(same_college)
        # print(f"\U0001f50d Debug - College filter value: {is_same_college} (from param: {same_college})")
        
        # if is_same_college:
        #     if user.college_name:
        #         # Filter to show only users from the same college
        #         queryset = queryset.filter(college_name=user.college_name).exclude(college_name__isnull=True).exclude(college_name='')
        #         print(f"\U0001f3eb Debug - After same college filter ({user.college_name}): {queryset.count()} users")
        #         
        #         # Debug: Show which users are being considered
        for u in queryset[:3]:  # Show first 3 users
            logger.debug(f"Available user: ID={u.id}, Intent: {u.intent}")
        # else:
        #     print(f"\U000026a0 Debug - User has no college_name, cannot filter by college")
        #     # If user has no college, return empty queryset when same_college is True
        #     # queryset = queryset.none()
        else:
            logger.debug("Same college filter disabled, showing all colleges")

        # 7. Exclude blocked users and blockees
        blocked_ids = Block.objects.filter(blocker=user).values_list("blocked_id", flat=True)
        blocked_by_others = Block.objects.filter(blocked=user).values_list("blocker_id", flat=True)
        queryset = queryset.exclude(id__in=blocked_ids).exclude(id__in=blocked_by_others)
        logger.debug(f"After block filter: {queryset.count()} users")

        # 8. Exclude already swiped today
        today = timezone.now().date()
        today_swiped_ids = SwipeHistory.objects.filter(
            swiper=user,
            timestamp__date=today
        ).values_list("target_id", flat=True)
        queryset = queryset.exclude(id__in=today_swiped_ids)
        logger.debug(f"After today swipe filter: {queryset.count()} users")

        # 9. Exclude already matched users
        matched_ids = set()
        matches = Match.objects.filter(models.Q(user1=user) | models.Q(user2=user))
        for match in matches:
            matched_ids.add(match.user1_id)
            matched_ids.add(match.user2_id)
        queryset = queryset.exclude(id__in=matched_ids)
        logger.debug(f"After match filter: {queryset.count()} users")
        
        # Add debug logging for intent matching
        queryset = debug_user_intents(user, queryset)
        
        # After all filters, prioritize boosted users
        now = timezone.now()
        boosted_users = queryset.filter(profile_boost_until__gt=now)
        other_users = queryset.exclude(id__in=boosted_users.values_list('id', flat=True))
        # Combine boosted users first, then others
        queryset = list(boosted_users) + list(other_users)
        
        logger.debug(f"Final available users: {len(queryset)}")
        for i, u in enumerate(queryset[:5]):  # Show first 5 users
            logger.debug(f"User {i+1}: ID={u.id}, Intent: {u.intent}, Gender: {u.gender}")
        
        if not queryset:
            logger.info("No profiles found in queryset")
            return Response({
                "error": "No profiles available based on the selected filters."
            }, status=status.HTTP_404_NOT_FOUND)

        # Pick a profile
        profile_user = random.choice(queryset)
        logger.debug(f"Selected user: ID={profile_user.id}, Intent: {profile_user.intent}")

        # Get extra photos with absolute URLs
        extra_photos = []
        for photo in profile_user.extra_photos.all():
            extra_photos.append(build_absolute_url(photo.image.url))
        
        # Build response...
        response_data = {
            "user_id": profile_user.id,
            "college_name": profile_user.college_name,
            "gender": profile_user.gender,
            "intent": profile_user.intent,
            "name": profile_user.username,
            "profile_photo": build_absolute_url(profile_user.profile_photo.url if profile_user.profile_photo else (profile_user.college_id_photo.url if profile_user.college_id_photo else None)),
            "bio": profile_user.bio,
            "hobbies": profile_user.hobbies,
            "extra_photos": extra_photos,
            "full_reveal": True
        }

        logger.debug(f"Returning profile: ID={profile_user.id}")
        logger.debug("Bio provided" if profile_user.bio else "No bio")
        logger.debug("Hobbies provided" if profile_user.hobbies else "No hobbies")
        logger.debug("Profile photo provided" if profile_user.profile_photo else "No profile photo")
        logger.debug("Profile photo URL generated" if profile_user.profile_photo else "No profile photo URL")
        logger.debug("College ID photo provided" if profile_user.college_id_photo else "No college ID photo")
        logger.debug("College ID photo URL generated" if profile_user.college_id_photo else "No college ID photo URL")
        logger.debug("Final profile_photo URL generated" if response_data.get("profile_photo") else "No final profile photo URL")
        logger.debug(f"Extra photos count: {len(response_data['extra_photos'])}")
        logger.debug(f"Extra photos URLs generated: {len(response_data['extra_photos'])} URLs")
        return Response(response_data, status=200)



class SwipeActionView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        #print("🔥 Headers:", request.headers)
        #print("🔥 Auth user:", request.user)
        #print("🔥 Data:", request.data)
        user = request.user
        target_user_id = request.data.get('target_user_id')
        action = request.data.get('action')

        # Validate action
        if action not in ['like', 'pass']:
            return Response({'error': 'Invalid action.'}, status=status.HTTP_400_BAD_REQUEST)

        # User must be verified
        if not user.is_verified:
            return Response({'error': 'Only verified users can swipe.'}, status=status.HTTP_403_FORBIDDEN)

        # Validate target user
        try:
            target_user = CustomUser.objects.get(id=target_user_id)
        except ObjectDoesNotExist:
            return Response({'error': 'Target user does not exist.'}, status=status.HTTP_404_NOT_FOUND)

        # No self-swipes
        if user.id == target_user.id:
            return Response({'error': 'You cannot swipe on yourself.'}, status=status.HTTP_400_BAD_REQUEST)

        # Enhanced daily swipe limit logic with ad/xp bonuses
        today = timezone.now().date()
        xp_data = user.get_xp_data() if hasattr(user, 'get_xp_data') else {}
        ad_bonus = xp_data.get('ad_swipe_bonus') or 0
        xp_bonus = xp_data.get('xp_swipe_bonus') or 0
        total_limit = 15 + ad_bonus + xp_bonus
        
        # Count swipes from SwipeHistory for today (CRITICAL: source of truth for swipe limit)
        swipes_today = SwipeHistory.objects.filter(
            swiper=user,
            timestamp__date=today
        ).count()
        
        if swipes_today >= total_limit:
            return Response({
                'error': 'Swipe limit reached.',
                'swipes_today': swipes_today,
                'remaining_swipes': 0
            }, status=429)
        
        # Swipe cooldown logic (keep this after limit check)
        last_swipe_time_str = xp_data.get('last_swipe_time')
        if last_swipe_time_str:
            try:
                last_swipe_time = timezone.datetime.fromisoformat(last_swipe_time_str)
                now = timezone.now()
                if timezone.is_naive(last_swipe_time):
                    last_swipe_time = timezone.make_aware(last_swipe_time)
                if (now - last_swipe_time).total_seconds() < 2:
                    return Response({
                        'error': 'Please wait before swiping again.'
                    }, status=429)
            except Exception:
                pass
        
        # Update XP data for cooldown tracking
        xp_data['last_swipe_time'] = timezone.now().isoformat()
        user.set_xp_data(xp_data)
        user.save()
        
        remaining_swipes = total_limit - swipes_today - 1  # -1 because we're about to add this swipe

        # Save swipe history
        SwipeHistory.objects.create(swiper=user, target=target_user, action=action)
        # XP for liking a boosted suggestion
        if action == 'like' and BoostedSuggestion.objects.filter(user=user, suggested_user=target_user).exists():
            user.xp += 2
            user.save()

        # Handle mutual like and match creation
        match_created = False
        if action == 'like':
            # Create WhoLikedYou entry to track this like
            WhoLikedYou.objects.get_or_create(
                liked_user=target_user,
                liker=user,
                defaults={'is_revealed': False}
            )
            
            # Send notification to the target user that they were liked (without revealing identity)
            from notifications.utils import send_notification
            send_notification(target_user, f"💝 Someone just liked you!")
            # FCM push for like
            if getattr(target_user, 'fcm_token', None):
                from matching.utils.notifications import send_fcm_push_notification
                send_fcm_push_notification(
                    target_user.fcm_token,
                    "You got a new like!",
                    "Someone just liked you on CampusConnect. Open the app to see more!"
                )
            
            # Check if target user has already liked this user
            mutual_like = SwipeHistory.objects.filter(swiper=target_user, target=user, action='like').exists()
            if mutual_like:
                # Ensure only one match per user pair (regardless of order)
                user_ids = sorted([user.id, target_user.id])
                match, created = Match.objects.get_or_create(
                    user1_id=user_ids[0], user2_id=user_ids[1],
                    defaults={'is_unlocked': True}
                )
                match_created = created
                if not created and not match.is_unlocked:
                    match.is_unlocked = True
                    match.save()
                if created or not match.is_unlocked:
                    # Send match notifications to both users
                    send_notification(user, f"🎉 You matched with {target_user.username}!")
                    if getattr(user, 'fcm_token', None):
                        from matching.utils.notifications import send_fcm_push_notification
                        send_fcm_push_notification(
                            user.fcm_token,
                            "It's a Match!",
                            f"You matched with {target_user.username} on CampusConnect!"
                        )
                    send_notification(target_user, f"🎉 You matched with {user.username}!")
                    if getattr(target_user, 'fcm_token', None):
                        from matching.utils.notifications import send_fcm_push_notification
                        send_fcm_push_notification(
                            target_user.fcm_token,
                            "It's a Match!",
                            f"You matched with {user.username} on CampusConnect!"
                        )
                    # Notify match
                    from matching.utils.notifications import notify_match
                    notify_match(user, target_user, match)
                    notify_match(target_user, user, match)
        return Response({
            'success': True,
            'match_created': match_created,
            'swipes_today': swipes_today,
            'remaining_swipes': remaining_swipes
        }, status=status.HTTP_201_CREATED)


class MatchesListView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        # Find all matches where user is user1 or user2
        matches = Match.objects.filter(models.Q(user1=user) | models.Q(user2=user))
        logger.debug(f'Number of matches: {matches.count()}')
        matched_users = []
        for match in matches:
            # Get the other user in the match
            matched_user = match.user2 if match.user1 == user else match.user1
            # Reveal logic
            full_reveal = user.paid_full_reveal or user.full_profile_unlocked
            # If user has spent XP to reveal this matched user, check xp_data
            if not full_reveal:
                xp_data = user.get_xp_data() if hasattr(user, 'get_xp_data') else {}
                revealed_users = xp_data.get('revealed_users', [])
                if matched_user.id in revealed_users:
                    full_reveal = True
            # If the match is unlocked (mutual like), always show real name and profile photo in chat
            if match.is_unlocked or full_reveal:
                photo_url = None
                if matched_user.profile_photo:
                    photo_url = matched_user.profile_photo.url
                elif matched_user.college_id_photo:
                    photo_url = matched_user.college_id_photo.url
                logger.debug(f'Match found: ID={matched_user.id}, photo_url provided: {bool(photo_url)}')
                info = {
                    'user_id': matched_user.id,
                    'name': matched_user.username,
                    'photo': photo_url,
                    'full_reveal': True,
                    'match_id': match.id,
                }
            else:
                info = {
                    'user_id': matched_user.id,
                    'name_hint': f"Name starts with {matched_user.username[0].upper()}",
                    'photo': None,  # Could add a blurred photo if available
                    'full_reveal': False,
                    'match_id': match.id,
                }
            # --- Add WhatsApp-like fields ---
            last_msg = ChatMessage.objects.filter(match_id=match.id).order_by('-timestamp').first()
            if last_msg:
                info['last_message'] = last_msg.message
                info['last_message_time'] = last_msg.timestamp.isoformat()
                info['last_message_sender_id'] = last_msg.sender_id
                info['last_message_status'] = last_msg.status
                # Add media and media_type for chat preview (if any)
                from .serializers import ChatMessageSerializer
                serializer = ChatMessageSerializer(last_msg, context={'request': request})
                info['media'] = serializer.data.get('media')
                info['media_type'] = serializer.data.get('media_type')
            else:
                info['last_message'] = ''
                info['last_message_time'] = ''
                info['last_message_sender_id'] = None
                info['last_message_status'] = None
            info['unread_count'] = ChatMessage.objects.filter(
                match_id=match.id,
                receiver=user,
                is_read=False
            ).count()
            matched_users.append(info)
        # Exclude blocked users and users who have blocked the current user from matches
        blocked_ids = Block.objects.filter(blocker=user).values_list("blocked_id", flat=True)
        blocked_by_others = Block.objects.filter(blocked=user).values_list("blocker_id", flat=True)
        matches = matches.exclude(user1__in=blocked_ids).exclude(user2__in=blocked_ids)
        matches = matches.exclude(user1__in=blocked_by_others).exclude(user2__in=blocked_by_others)
        logger.debug(f'Final matches response: {len(matched_users)} matches')
        # Sort by last_message_time descending (most recent first)
        matched_users.sort(key=lambda x: x['last_message_time'] or '', reverse=True)
        return Response({'matches': matched_users}, status=status.HTTP_200_OK)

def can_chat(user1, user2):
    """
    Returns True if user1 and user2 can chat.
    Requirements:
    - There is a match between user1 and user2 (mutual like)
    - user1 has unlocked user2 (via XP, gamify, or payment)
    """
    from .models import Match
    # Check if a match exists (regardless of order)
    user_ids = sorted([user1.id, user2.id])
    match_exists = Match.objects.filter(user1_id=user_ids[0], user2_id=user_ids[1]).exists()
    if not match_exists:
        return False
    # Check if user1 has unlocked user2
    if hasattr(user1, 'has_unlocked') and user1.has_unlocked(user2):
        return True
    return False

class UnlockHintView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        target_user_id = request.data.get('target_user_id')
        if not target_user_id:
            return Response({'error': 'target_user_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            target_user = CustomUser.objects.get(id=target_user_id)
        except ObjectDoesNotExist:
            return Response({'error': 'Target user does not exist.'}, status=status.HTTP_404_NOT_FOUND)
        if user.id == target_user.id:
            return Response({'error': 'You cannot unlock yourself.'}, status=status.HTTP_400_BAD_REQUEST)
        # Check if already unlocked
        if UnlockHint.objects.filter(unlocker=user, unlocked=target_user).exists():
            # Already unlocked: just return the hint info for unlock (NO blurred photo logic here)
            return Response({
                'year': target_user.year,
                'branch': target_user.branch,
            }, status=status.HTTP_200_OK)
        # Configurable XP deduction for hint reveal
        from users.utils.xp_config import get_xp_value
        xp_cost = get_xp_value('xp_hint_reveal', 5)
        if user.xp < xp_cost:
            return Response({'error': f'Insufficient XP to unlock. Required: {xp_cost}, Available: {user.xp}'}, status=status.HTTP_400_BAD_REQUEST)
        # Deduct XP and create UnlockHint
        user.xp -= xp_cost
        user.save()
        from users.models import XPHistory
        XPHistory.objects.create(user=user, change_type='spend', amount=xp_cost, reason='Unlock hint')
        UnlockHint.objects.create(unlocker=user, unlocked=target_user)
        # Set hint_revealed=True for the relevant WhoLikedYou entry
        from matching.models import WhoLikedYou
        try:
            who_liked = WhoLikedYou.objects.get(liked_user=user, liker=target_user)
            who_liked.hint_revealed = True
            who_liked.save()
        except WhoLikedYou.DoesNotExist:
            pass
        # Notify unlock
        from matching.utils.notifications import notify_hint_reveal
        notify_hint_reveal(target_user, user)  # liker gets notification that user revealed their like
        return Response({
            'message': f'Unlocked hint for {target_user.username}. {xp_cost} XP deducted.',
            'remaining_xp': user.xp,
            'year': target_user.year,
            'branch': target_user.branch,
        }, status=status.HTTP_200_OK)

class BoostSuggestionsView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        # 1. Reset quota if needed
        reset_suggestion_quota_if_needed(user)
        quota, _ = BoostQuota.objects.get_or_create(user=user)
        # 2. Determine if free or paid boost
        free_limit = 4
        boost_count = 4
        suggestions_added = 0
        # Exclude already boosted, already swiped, already matched, blocked, and self
        from users.models import CustomUser
        from matching.models import SwipeHistory, Match
        from users.models import Block
        # Get users already boosted
        already_boosted_ids = BoostedSuggestion.objects.filter(user=user).values_list('suggested_user_id', flat=True)
        # Get users already swiped on
        swiped_ids = SwipeHistory.objects.filter(swiper=user).values_list('target_id', flat=True)
        # Get users already matched
        matched_ids = set()
        matches = Match.objects.filter(models.Q(user1=user) | models.Q(user2=user))
        for match in matches:
            matched_ids.add(match.user1_id)
            matched_ids.add(match.user2_id)
        # Block logic
        blocked_ids = Block.objects.filter(blocker=user).values_list('blocked_id', flat=True)
        blocked_by_others = Block.objects.filter(blocked=user).values_list('blocker_id', flat=True)
        # Filter candidates
        candidates = CustomUser.objects.exclude(id=user.id)
        candidates = candidates.filter(is_verified=True)
        candidates = candidates.exclude(id__in=already_boosted_ids)
        candidates = candidates.exclude(id__in=swiped_ids)
        candidates = candidates.exclude(id__in=matched_ids)
        candidates = candidates.exclude(id__in=blocked_ids)
        candidates = candidates.exclude(id__in=blocked_by_others)
        # Gender and intent filter (optional: use request params or user prefs)
        gender = request.data.get('gender')
        intent = request.data.get('intent')
        if gender:
            candidates = candidates.filter(gender=gender)
        if intent:
            candidates = candidates.filter(intent=intent)
        # Keyword matching in bio (optional)
        keywords = request.data.get('keywords')
        if keywords:
            keyword_list = [k.strip().lower() for k in keywords.split(',') if k.strip()]
            if keyword_list:
                candidates = candidates.filter(
                    models.Q(bio__icontains=keyword_list[0])
                )
                for kw in keyword_list[1:]:
                    candidates = candidates | CustomUser.objects.filter(bio__icontains=kw)
        # Get up to 4 candidates
        candidates = candidates.distinct()[:boost_count]
        if not candidates:
            return Response({'error': 'No suitable users to boost.'}, status=404)
        # 3. Free or paid logic
        if quota.free_suggestions_used < free_limit:
            # Free boost
            for candidate in candidates:
                BoostedSuggestion.objects.get_or_create(user=user, suggested_user=candidate)
                suggestions_added += 1
            quota.free_suggestions_used += suggestions_added
            quota.save()
            return Response({'message': f'{suggestions_added} suggestions boosted (free).'}, status=200)
        else:
            # Paid boost
            if user.xp < 20:
                return Response({'error': 'Not enough XP to boost suggestions.'}, status=400)
            for candidate in candidates:
                BoostedSuggestion.objects.get_or_create(user=user, suggested_user=candidate)
                suggestions_added += 1
            user.xp -= 20
            user.save()
            return Response({'message': f'{suggestions_added} suggestions boosted (paid).'}, status=200)

class SwipeRefreshView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        
        # User must be verified
        if not user.is_verified:
            return Response({'error': 'Only verified users can refresh profiles.'}, status=status.HTTP_403_FORBIDDEN)
        
        # Check daily swipe limit to prevent bypassing
        today = timezone.now().date()
        swipes_today = SwipeHistory.objects.filter(
            swiper=user,
            timestamp__date=today
        ).count()
        
        xp_data = user.get_xp_data() if hasattr(user, 'get_xp_data') else {}
        ad_bonus = xp_data.get('ad_swipe_bonus') or 0
        xp_bonus = xp_data.get('xp_swipe_bonus') or 0
        total_limit = 15 + ad_bonus + xp_bonus
        
        if swipes_today >= total_limit:
            return Response({
                'error': 'Cannot refresh: daily swipe limit reached.',
                'swipes_today': swipes_today,
                'remaining_swipes': 0
            }, status=429)
        
        # Clear only boosted suggestions (swipe queue) - NOT swipe history
        # This allows users to see new suggestions without bypassing the swipe cap
        BoostedSuggestion.objects.filter(user=user).delete()
        
        # Log refresh timestamp for analytics (bonus feature)
        refresh_log = {
            'timestamp': timezone.now().isoformat(),
            'swipes_today': swipes_today,
            'remaining_swipes': total_limit - swipes_today
        }
        
        # Store refresh log in user's XP data
        if 'refresh_logs' not in xp_data:
            xp_data['refresh_logs'] = []
        xp_data['refresh_logs'].append(refresh_log)
        
        # Keep only last 10 refresh logs to prevent data bloat
        if len(xp_data['refresh_logs']) > 10:
            xp_data['refresh_logs'] = xp_data['refresh_logs'][-10:]
        
        user.set_xp_data(xp_data)
        user.save()
        
        return Response({
            'success': True,
            'message': 'Profile queue refreshed successfully.',
            'swipes_today': swipes_today,
            'remaining_swipes': total_limit - swipes_today
        }, status=status.HTTP_200_OK)

class WhoLikedYouListView(APIView):
    """
    Get list of who liked the current user (with counts and unlock options)
    """
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        
        # Get counts
        total_likes = WhoLikedYou.objects.filter(liked_user=user).count()
        revealed_count = WhoLikedYou.objects.filter(liked_user=user, is_revealed=True).count()
        hidden_count = WhoLikedYou.objects.filter(liked_user=user, is_revealed=False).count()
        
        # Get XP cost for revealing (configurable)
        from users.utils.xp_config import get_xp_value
        xp_cost = get_xp_value('xp_who_liked_reveal', 50)  # Default 50 XP
        
        return Response({
            'total_likes': total_likes,
            'revealed_count': revealed_count,
            'hidden_count': hidden_count,
            'xp_cost': xp_cost,
            'payment_cost': 2.99,  # Fixed payment cost
            'has_hidden_likes': hidden_count > 0
        }, status=status.HTTP_200_OK)

class WhoLikedYouDetailView(APIView):
    """
    Get detailed list of who liked you (with reveal status)
    """
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        
        # Get all likes for this user
        likes = WhoLikedYou.objects.filter(liked_user=user).order_by('-created_at')
        serializer = WhoLikedYouSerializer(likes, many=True, context={'request': request})
        
        return Response({
            'likes': serializer.data
        }, status=status.HTTP_200_OK)

class RevealWhoLikedYouView(APIView):
    """
    Reveal who liked you using XP or payment
    """
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        like_id = request.data.get('like_id')
        unlock_method = request.data.get('unlock_method')  # 'xp' or 'payment'
        
        if not like_id or not unlock_method:
            return Response({
                'error': 'like_id and unlock_method are required.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        if unlock_method not in ['xp', 'payment']:
            return Response({
                'error': 'unlock_method must be either "xp" or "payment".'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            who_liked = WhoLikedYou.objects.get(id=like_id, liked_user=user)
        except WhoLikedYou.DoesNotExist:
            return Response({
                'error': 'Like not found or not yours to reveal.'
            }, status=status.HTTP_404_NOT_FOUND)
        
        if who_liked.is_revealed:
            return Response({
                'error': 'This like has already been revealed.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Handle XP unlock
        if unlock_method == 'xp':
            from users.utils.xp_config import get_xp_value
            xp_cost = get_xp_value('xp_who_liked_reveal', 50)
            
            if user.xp < xp_cost:
                return Response({
                    'error': f'Insufficient XP. Required: {xp_cost}, Available: {user.xp}'
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # Deduct XP and reveal
            user.xp -= xp_cost
            user.save()
            
            # Log XP transaction
            from users.models import XPHistory
            XPHistory.objects.create(
                user=user,
                change_type='spend',
                amount=xp_cost,
                reason='Reveal who liked you'
            )
            
            who_liked.is_revealed = True
            who_liked.revealed_at = timezone.now()
            who_liked.unlock_method = 'xp'
            who_liked.save()
            
            # Send notification to the liker
            send_notification(
                who_liked.liker,
                f"👀 {user.username} just revealed your like!"
            )
            
            # After who_liked.save(), ensure match is unlocked if it exists
            user_ids = sorted([user.id, who_liked.liker.id])
            try:
                match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
                if not match.is_unlocked:
                    match.is_unlocked = True
                    match.save()
                
                # Update revealed_users XP data for both users (for full reveal logic)
                for u, other in [(user, who_liked.liker), (who_liked.liker, user)]:
                    xp_data = u.get_xp_data() if hasattr(u, 'get_xp_data') else {}
                    revealed_users = xp_data.get('revealed_users', [])
                    if other.id not in revealed_users:
                        revealed_users.append(other.id)
                        xp_data['revealed_users'] = revealed_users
                        u.set_xp_data(xp_data)
                        u.save()
            except Match.DoesNotExist:
                pass
            
            # Notify unlock
            from matching.utils.notifications import notify_unlock
            notify_unlock(who_liked.liker, user)
            
            return Response({
                'message': f'Revealed! {xp_cost} XP deducted.',
                'remaining_xp': user.xp,
                'revealed_user': WhoLikedYouSerializer(who_liked, context={'request': request}).data
            }, status=status.HTTP_200_OK)
        
        # Handle payment unlock (simulated)
        elif unlock_method == 'payment':
            # In a real implementation, you would verify payment here
            # For now, we'll simulate successful payment
            
            who_liked.is_revealed = True
            who_liked.revealed_at = timezone.now()
            who_liked.unlock_method = 'payment'
            who_liked.save()
            
            # Send notification to the liker
            send_notification(
                who_liked.liker,
                f"👀 {user.username} just revealed your like!"
            )
            
            # After who_liked.save(), ensure match is unlocked if it exists
            user_ids = sorted([user.id, who_liked.liker.id])
            try:
                match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
                if not match.is_unlocked:
                    match.is_unlocked = True
                    match.save()
                
                # Update revealed_users XP data for both users (for full reveal logic)
                for u, other in [(user, who_liked.liker), (who_liked.liker, user)]:
                    xp_data = u.get_xp_data() if hasattr(u, 'get_xp_data') else {}
                    revealed_users = xp_data.get('revealed_users', [])
                    if other.id not in revealed_users:
                        revealed_users.append(other.id)
                        xp_data['revealed_users'] = revealed_users
                        u.set_xp_data(xp_data)
                        u.save()
            except Match.DoesNotExist:
                pass
            
            # Notify unlock
            from matching.utils.notifications import notify_unlock
            notify_unlock(who_liked.liker, user)
            
            return Response({
                'message': 'Payment successful! Identity revealed.',
                'revealed_user': WhoLikedYouSerializer(who_liked, context={'request': request}).data
            }, status=status.HTTP_200_OK)

class RevealAllWhoLikedYouView(APIView):
    """
    Reveal all hidden likes at once (bulk operation)
    """
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        unlock_method = request.data.get('unlock_method')  # 'xp' or 'payment'
        
        if not unlock_method:
            return Response({
                'error': 'unlock_method is required.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        if unlock_method not in ['xp', 'payment']:
            return Response({
                'error': 'unlock_method must be either "xp" or "payment".'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Get all hidden likes
        hidden_likes = WhoLikedYou.objects.filter(liked_user=user, is_revealed=False)
        
        if not hidden_likes.exists():
            return Response({
                'error': 'No hidden likes to reveal.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Handle XP unlock for all
        if unlock_method == 'xp':
            from users.utils.xp_config import get_xp_value
            xp_cost_per_like = get_xp_value('xp_who_liked_reveal', 50)
            total_xp_cost = xp_cost_per_like * hidden_likes.count()
            
            if user.xp < total_xp_cost:
                return Response({
                    'error': f'Insufficient XP. Required: {total_xp_cost}, Available: {user.xp}'
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # Deduct XP and reveal all
            user.xp -= total_xp_cost
            user.save()
            
            # Log XP transaction
            from users.models import XPHistory
            XPHistory.objects.create(
                user=user,
                change_type='spend',
                amount=total_xp_cost,
                reason=f'Reveal {hidden_likes.count()} hidden likes'
            )
            
            # Reveal all likes
            now = timezone.now()
            for like in hidden_likes:
                like.is_revealed = True
                like.revealed_at = now
                like.unlock_method = 'xp'
                like.save()
                
                # Send notification to each liker
                send_notification(
                    like.liker,
                    f"👀 {user.username} just revealed your like!"
                )
                
                # Check if there's a match and update revealed_users for both users
                user_ids = sorted([user.id, like.liker.id])
                try:
                    match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
                    if not match.is_unlocked:
                        match.is_unlocked = True
                        match.save()
                    
                    # Update revealed_users XP data for both users
                    for u, other in [(user, like.liker), (like.liker, user)]:
                        xp_data = u.get_xp_data() if hasattr(u, 'get_xp_data') else {}
                        revealed_users = xp_data.get('revealed_users', [])
                        if other.id not in revealed_users:
                            revealed_users.append(other.id)
                            xp_data['revealed_users'] = revealed_users
                            u.set_xp_data(xp_data)
                            u.save()
                except Match.DoesNotExist:
                    pass
            
            # Notify unlock
            from matching.utils.notifications import notify_unlock
            for like in hidden_likes:
                notify_unlock(like.liker, user)
            
            return Response({
                'message': f'Revealed {hidden_likes.count()} likes! {total_xp_cost} XP deducted.',
                'remaining_xp': user.xp,
                'revealed_count': hidden_likes.count()
            }, status=status.HTTP_200_OK)
        
        # Handle payment unlock for all (simulated)
        elif unlock_method == 'payment':
            # In a real implementation, you would verify payment here
            # For now, we'll simulate successful payment
            
            # Reveal all likes
            now = timezone.now()
            for like in hidden_likes:
                like.is_revealed = True
                like.revealed_at = now
                like.unlock_method = 'payment'
                like.save()
                
                # Send notification to each liker
                send_notification(
                    like.liker,
                    f"👀 {user.username} just revealed your like!"
                )
            
            # Notify unlock
            from matching.utils.notifications import notify_unlock
            for like in hidden_likes:
                notify_unlock(like.liker, user)
            
            return Response({
                'message': f'Payment successful! Revealed {hidden_likes.count()} likes.',
                'revealed_count': hidden_likes.count()
            }, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def accept_like(request):
    user = request.user
    liker_id = request.data.get('user_id')
    if not liker_id:
        return Response({'error': 'user_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        liker = CustomUser.objects.get(id=liker_id)
    except CustomUser.DoesNotExist:
        return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

    # Ensure WhoLikedYou entry exists and is revealed
    who_liked, created = WhoLikedYou.objects.get_or_create(liked_user=user, liker=liker)
    if not who_liked.is_revealed:
        return Response({'error': 'This user has not been revealed yet. Please reveal before accepting.'}, status=status.HTTP_400_BAD_REQUEST)

    # Create or update Match (mutual connection)
    user_ids = sorted([user.id, liker.id])
    match, match_created = Match.objects.get_or_create(user1_id=user_ids[0], user2_id=user_ids[1])

    # Always unlock the match on accept
    if not match.is_unlocked:
        match.is_unlocked = True
        match.save()

    # Optionally, update revealed_users XP data for both users (for full reveal logic)
    for u, other in [(user, liker), (liker, user)]:
        xp_data = u.get_xp_data() if hasattr(u, 'get_xp_data') else {}
        revealed_users = xp_data.get('revealed_users', [])
        if other.id not in revealed_users:
            revealed_users.append(other.id)
            xp_data['revealed_users'] = revealed_users
            u.set_xp_data(xp_data)
            u.save()

    # Optionally, update revealed_users XP data for both users (for full reveal logic)
    for u, other in [(user, liker), (liker, user)]:
        xp_data = u.get_xp_data() if hasattr(u, 'get_xp_data') else {}
        revealed_users = xp_data.get('revealed_users', [])
        if other.id not in revealed_users:
            revealed_users.append(other.id)
            xp_data['revealed_users'] = revealed_users
            u.set_xp_data(xp_data)
            u.save()

    logger.debug(f'accept_like - Match id={match.id} is_unlocked={match.is_unlocked}')
    # Notify match
    from matching.utils.notifications import notify_match
    notify_match(user, liker, match)
    notify_match(liker, user, match)
    return Response({'success': True, 'match_created': match_created}, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def decline_like(request):
    user = request.user
    like_id = request.data.get('like_id')
    user_id = request.data.get('user_id')
    try:
        if like_id:
            like = WhoLikedYou.objects.get(id=like_id, liked_user=user)
        elif user_id:
            like = WhoLikedYou.objects.get(liked_user=user, liker_id=user_id)
        else:
            return Response({'error': 'like_id or user_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        like.delete()
        return Response({'success': True, 'message': 'Like declined and removed.'}, status=status.HTTP_200_OK)
    except WhoLikedYou.DoesNotExist:
        return Response({'error': 'Like not found.'}, status=status.HTTP_404_NOT_FOUND)


class HalfRevealHintView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from django.conf import settings
        import logging
        logger = logging.getLogger(__name__)
        user = request.user
        target_user_id = request.data.get('target_user_id')

        if not target_user_id:
            return Response({'error': 'target_user_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            target_user = CustomUser.objects.get(id=target_user_id)
        except CustomUser.DoesNotExist:
            return Response({'error': 'Target user does not exist.'}, status=status.HTTP_404_NOT_FOUND)

        from matching.models import WhoLikedYou
        if not WhoLikedYou.objects.filter(liked_user=user, liker=target_user).exists():
            return Response({'error': 'This user has not liked you.'}, status=status.HTTP_400_BAD_REQUEST)

        # Mark WhoLikedYou.half_revealed = True for this pair, but only deduct XP if not already half revealed
        who_liked = WhoLikedYou.objects.get(liked_user=user, liker=target_user)
        blurred_url = self._get_valid_blurred_photo_url(target_user)
        if who_liked.half_revealed:
            # Already half revealed: do not deduct XP, just return info
            return Response({
                'initial': target_user.username[0].upper() if target_user.username else '?',
                'blurred_profile_photo': blurred_url,
                'year': target_user.year or 'Not specified',
                'branch': target_user.branch or 'Not specified',
                'college_name': target_user.college_name,
                'intent': target_user.intent,
                'remaining_xp': user.xp,
                'xp_deducted': 0,
            }, status=status.HTTP_200_OK)
        # Not yet half revealed: deduct XP, mark as half revealed, return info
        from users.utils.xp_config import get_xp_value
        xp_cost = get_xp_value('xp_half_reveal', 20)
        if user.xp < xp_cost:
            return Response({'error': f'Insufficient XP to half reveal. Required: {xp_cost}, Available: {user.xp}'}, status=status.HTTP_400_BAD_REQUEST)
        user.xp -= xp_cost
        user.save()
        from users.models import XPHistory
        XPHistory.objects.create(user=user, change_type='spend', amount=xp_cost, reason='Half reveal hint')
        who_liked.half_revealed = True
        who_liked.save()
        # Send half reveal notification (push) to target_user
        from matching.utils.notifications import notify_half_reveal
        notify_half_reveal(who_liked.liker, user)
        return Response({
            'initial': target_user.username[0].upper() if target_user.username else '?',
            'blurred_profile_photo': blurred_url,
            'year': target_user.year or 'Not specified',
            'branch': target_user.branch or 'Not specified',
            'college_name': target_user.college_name,
            'intent': target_user.intent,
            'remaining_xp': user.xp,
            'xp_deducted': xp_cost,
        }, status=status.HTTP_200_OK)

    def _get_valid_blurred_photo_url(self, target_user):
        from django.conf import settings
        import requests
        import logging
        logger = logging.getLogger(__name__)
        try:
            # Generate blurred photo if user has profile photo but no blurred version
            if target_user.profile_photo and not target_user.blurred_profile_photo:
                target_user.save()  # triggers blurred photo generation
            # Check if blurred photo exists and is accessible
            if target_user.blurred_profile_photo and hasattr(target_user.blurred_profile_photo, 'url'):
                url = target_user.blurred_profile_photo.url
                if self._is_url_accessible(url):
                    return url
                else:
                    logger.warning(f"Blurred photo URL not accessible for user {target_user.id}: {url}")
            # Check if we have a valid fallback URL configured
            fallback_url = getattr(settings, 'DEFAULT_BLURRED_PHOTO_URL', None)
            if fallback_url and self._is_url_accessible(fallback_url):
                return fallback_url
            # No valid URL found - return None instead of broken URL
            return None
        except Exception as e:
            logger.error(f"Error getting blurred photo URL for user {target_user.id}: {str(e)}")
            return None

    def _is_url_accessible(self, url):
        import requests
        import logging
        logger = logging.getLogger(__name__)
        try:
            response = requests.head(url, timeout=3)
            return response.status_code == 200
        except Exception as e:
            logger.warning(f"URL accessibility check failed for {url}: {str(e)}")
            return False


class GenerateFakeProfilesView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]
    
    def post(self, request):
        """Generate fake profiles for testing (admin only)"""
        user = request.user
        
        # Check if user is admin or has special permissions
        if not user.is_staff and not user.is_superuser:
            return Response({
                'error': 'Only administrators can generate fake profiles.'
            }, status=status.HTTP_403_FORBIDDEN)
        
        try:
            # Import the management command logic
            from users.management.commands.populate_fake_users import generate_fake_users
            
            # Generate fake users
            count = generate_fake_users()
            
            return Response({
                'message': f'Successfully generated {count} fake profiles!',
                'profiles_created': count
            }, status=status.HTTP_200_OK)
            
        except Exception as e:
            return Response({
                'error': f'Failed to generate fake profiles: {str(e)}'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


