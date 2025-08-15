from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.http import FileResponse, Http404
from django.views.generic import TemplateView
from rest_framework.authtoken.views import obtain_auth_token
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
    TokenVerifyView,
)
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
import os
import logging

logger = logging.getLogger(__name__)

@api_view(['GET'])
@permission_classes([AllowAny])
def api_root(request):
    """API root endpoint showing available endpoints"""
    return Response({
        'message': 'CampusConnect API',
        'version': '1.0.0',
        'endpoints': {
            'users': '/api/users/',
            'matching': '/api/matching/',
            'notifications': '/api/notifications/',
            'chat': '/api/chat/',
            'payments': '/api/payments/',
            'health': '/api/users/health/',
            'choices': '/api/users/choices/',
        },
        'status': 'running'
    })

def serve_media_file(request, path):
    """Custom view to serve media files in production"""
    logger.info(f"Media file request: {path}")
    logger.debug("Request headers received (values redacted for privacy)")
    
    try:
        # Clean the path - remove any file:// prefixes that might come from mobile
        clean_path = path.replace('file://', '').replace('/data/user/0/com.campusconnect/cache/ImagePicker/', '')
        
        file_path = os.path.join(settings.MEDIA_ROOT, clean_path)
        logger.debug(f"Full file path: {file_path}")
        logger.debug(f"File exists: {os.path.exists(file_path)}")
        
        if os.path.exists(file_path):
            response = FileResponse(open(file_path, 'rb'))
            
            # Add CORS headers for frontend access
            response['Access-Control-Allow-Origin'] = '*'
            response['Access-Control-Allow-Methods'] = 'GET, OPTIONS'
            response['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
            response['Access-Control-Expose-Headers'] = 'Content-Length, Content-Range'
            
            # Set proper content type based on file extension
            if clean_path.lower().endswith(('.jpg', '.jpeg')):
                response['Content-Type'] = 'image/jpeg'
            elif clean_path.lower().endswith('.png'):
                response['Content-Type'] = 'image/png'
            elif clean_path.lower().endswith('.gif'):
                response['Content-Type'] = 'image/gif'
            elif clean_path.lower().endswith('.webp'):
                response['Content-Type'] = 'image/webp'
            
            # Add cache headers
            response['Cache-Control'] = 'public, max-age=31536000'
            
            logger.info(f"Serving media file: {clean_path}")
            return response
        else:
            logger.warning(f"Media file not found: {file_path}")
            raise Http404("File not found")
    except Exception as e:
        logger.warning(f"Error serving media file {path}: {e}")
        raise Http404("File not found")

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', api_root, name='api_root'),
    # Use proper module imports instead of variables
    path('api/users/', include('users.urls')),
    path('api/matching/', include('matching.urls')),
    path('api/notifications/', include('notifications.urls')),
    path('api/chat/', include('chat.urls')),
    path('api/payments/', include('payments.urls')),
    path('api/xp/', include('xp.urls')),
    path('api/token/', obtain_auth_token, name='api_token_auth'),
    # JWT endpoints (new)
    path('api/jwt/token/', TokenObtainPairView.as_view(), name='jwt_token_obtain_pair'),
    path('api/jwt/token/refresh/', TokenRefreshView.as_view(), name='jwt_token_refresh'),
    path('api/jwt/token/verify/', TokenVerifyView.as_view(), name='jwt_token_verify'),
    path('api-auth/', include('rest_framework.urls')),
    # Public legal pages (required for app store compliance)
    path('legal/privacy/', TemplateView.as_view(template_name='legal/privacy.html'), name='legal_privacy'),
    path('legal/terms/', TemplateView.as_view(template_name='legal/terms.html'), name='legal_terms'),
    path('legal/support/', TemplateView.as_view(template_name='legal/support.html'), name='legal_support'),
]

# Debug: Print URL patterns for troubleshooting
logger.info(f"URL Debug - Total patterns: {len(urlpatterns)}")
for i, pattern in enumerate(urlpatterns):
    logger.debug(f"Pattern {i+1}: {pattern.pattern} -> {pattern.callback}")

# Serve media files in both development and production
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
else:
    # Only serve local media files if Cloudinary is not configured
    if not hasattr(settings, 'CLOUDINARY_STORAGE') or not settings.CLOUDINARY_STORAGE:
        # Custom media serving for production (local storage only)
        urlpatterns += [
            path('media/<path:path>', serve_media_file, name='media_file'),
        ]
    else:
        logger.info("Cloudinary configured - media files will be served from Cloudinary")
