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

        # Per-endpoint rate limit settings
        endpoint_limits = {
            '/api/users/login/': 5,       # 5 requests/min for login
            '/api/users/register/': 2,    # 2 requests/min for register
            '/api/users/profile/': 20,    # 20 requests/min for profile (example, can adjust)
        }
        # Default limit
        max_requests = 100
        window = 60
        # Check if this request matches a stricter endpoint
        for endpoint, limit in endpoint_limits.items():
            if request.path.startswith(endpoint):
                max_requests = limit
                break
        # Per-user rate limit if authenticated, else fallback to IP
        if hasattr(request, 'user') and getattr(request.user, 'is_authenticated', False):
            user_id = getattr(request.user, 'id', None)
            if user_id is not None:
                rate_limit_key = f"rate_limit:user:{user_id}:{request.path.split('?')[0]}"
            else:
                rate_limit_key = f"rate_limit:ip:{client_ip}:{request.path.split('?')[0]}"
        else:
            rate_limit_key = f"rate_limit:ip:{client_ip}:{request.path.split('?')[0]}"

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