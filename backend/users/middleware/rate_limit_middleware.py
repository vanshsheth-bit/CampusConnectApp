"""
Simple rate limiting middleware for Django
This provides basic protection against abuse
"""
import time
from django.core.cache import cache
from django.http import JsonResponse
from django.conf import settings

class RateLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # Skip rate limiting for admin and static files
        if request.path.startswith('/admin/') or request.path.startswith('/static/'):
            return self.get_response(request)

        # Get client IP
        client_ip = self.get_client_ip(request)
        
        # Rate limit settings
        rate_limit_key = f"rate_limit:{client_ip}"
        max_requests = 100  # requests per minute
        window = 60  # seconds

        # Check rate limit
        current_requests = cache.get(rate_limit_key, 0)
        
        if current_requests >= max_requests:
            return JsonResponse({
                'error': 'Rate limit exceeded. Please try again later.'
            }, status=429)
        
        # Increment request count
        cache.set(rate_limit_key, current_requests + 1, window)
        
        return self.get_response(request)

    def get_client_ip(self, request):
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            ip = x_forwarded_for.split(',')[0]
        else:
            ip = request.META.get('REMOTE_ADDR')
        return ip 