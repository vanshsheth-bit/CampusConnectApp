from django.core.management.base import BaseCommand
from django.utils import timezone
from users.models import CustomUser
from matching.models import SwipeHistory, Match
from users.models import Block
from matching.views import SwipeProfileView
from rest_framework.test import APIRequestFactory
from rest_framework.authentication import TokenAuthentication
import random
from django.db import models

class Command(BaseCommand):
    help = 'Test swiping filters with different scenarios'

    def add_arguments(self, parser):
        parser.add_argument('--user-id', type=int, help='User ID to test with')
        parser.add_argument('--scenario', type=str, choices=['default', 'friend', 'dating', 'all_colleges', 'same_college'], 
                          default='default', help='Test scenario')

    def handle(self, *args, **options):
        user_id = options['user_id']
        scenario = options['scenario']
        
        if not user_id:
            self.stdout.write("❌ Please provide a user ID with --user-id")
            return
        
        try:
            user = CustomUser.objects.get(id=user_id)
        except CustomUser.DoesNotExist:
            self.stdout.write(f"❌ User with ID {user_id} not found")
            return
        
        self.stdout.write(f"🔍 Testing swiping filters for user: {user.username}")
        self.stdout.write(f"   Gender: {user.gender}, Intent: {user.intent}, College: {user.college_name}")
        self.stdout.write("=" * 60)
        
        # Create a mock request
        factory = APIRequestFactory()
        
        # Set up query parameters based on scenario
        params = {}
        if scenario == 'friend':
            params['intent'] = 'FRIEND'
        elif scenario == 'dating':
            params['intent'] = 'DATING'
        elif scenario == 'all_colleges':
            params['same_college'] = 'false'
        elif scenario == 'same_college':
            params['same_college'] = 'true'
        
        # Create the request
        request = factory.get('/api/matching/swipe/profile/', params)
        request.user = user
        
        # Test the filtering logic directly
        self.test_filtering_logic(user, params)
    
    def test_filtering_logic(self, user, params):
        """Test the filtering logic step by step"""
        
        # 1. Start with all users except self and only verified
        queryset = CustomUser.objects.exclude(id=user.id).filter(is_verified=True)
        self.stdout.write(f"🔍 After verified filter: {queryset.count()} users")
        
        # 2. Gender filter (opposite gender)
        gender = 'F' if user.gender == 'M' else 'M'
        queryset = queryset.filter(gender=gender)
        self.stdout.write(f"🔍 After gender filter ({gender}): {queryset.count()} users")
        
        # 3. Intent filter
        intent = params.get('intent')
        if intent:
            queryset = queryset.filter(intent=intent)
            self.stdout.write(f"🔍 After intent filter ({intent}): {queryset.count()} users")
        else:
            queryset = queryset.filter(intent=user.intent)
            self.stdout.write(f"🔍 After intent filter (user's intent: {user.intent}): {queryset.count()} users")
        
        # 4. College filter
        same_college = params.get('same_college')
        if same_college and same_college.lower() == 'true':
            queryset = queryset.filter(college_name=user.college_name)
            self.stdout.write(f"🔍 After same college filter ({user.college_name}): {queryset.count()} users")
        else:
            self.stdout.write(f"🔍 No college filter applied, showing all colleges")
        
        # 5. Block filter
        blocked_ids = Block.objects.filter(blocker=user).values_list("blocked_id", flat=True)
        blocked_by_others = Block.objects.filter(blocked=user).values_list("blocker_id", flat=True)
        queryset = queryset.exclude(id__in=blocked_ids).exclude(id__in=blocked_by_others)
        self.stdout.write(f"🔍 After block filter: {queryset.count()} users")
        
        # 6. Today swipe filter
        today = timezone.now().date()
        today_swiped_ids = SwipeHistory.objects.filter(
            swiper=user,
            timestamp__date=today
        ).values_list("target_id", flat=True)
        queryset = queryset.exclude(id__in=today_swiped_ids)
        self.stdout.write(f"🔍 After today swipe filter: {queryset.count()} users")
        
        # 7. Match filter
        matched_ids = set()
        matches = Match.objects.filter(models.Q(user1=user) | models.Q(user2=user))
        for match in matches:
            matched_ids.add(match.user1_id)
            matched_ids.add(match.user2_id)
        queryset = queryset.exclude(id__in=matched_ids)
        self.stdout.write(f"🔍 After match filter: {queryset.count()} users")
        
        # Show available users
        self.stdout.write(f"\n📋 Available users ({queryset.count()}):")
        for i, u in enumerate(queryset[:10], 1):  # Show first 10
            self.stdout.write(f"  {i}. {u.username} ({u.college_name}) - Intent: {u.intent}, Gender: {u.gender}")
        
        if queryset.count() > 10:
            self.stdout.write(f"  ... and {queryset.count() - 10} more users")
        
        if queryset.count() == 0:
            self.stdout.write("❌ No users available with current filters")
        else:
            # Pick a random user
            selected_user = random.choice(queryset)
            self.stdout.write(f"\n🎯 Selected user: {selected_user.username} ({selected_user.college_name}) - Intent: {selected_user.intent}")
        
        self.stdout.write("=" * 60) 