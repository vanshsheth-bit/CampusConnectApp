from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from rest_framework.authtoken.views import obtain_auth_token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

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

urlpatterns = [
    path('', api_root, name='api_root'),
    path('admin/', admin.site.urls),
    path('api/users/', include('users.urls')),
    path('api/matching/', include('matching.urls')),
    path('api/notifications/', include('notifications.urls')),
    path('api/chat/', include('chat.urls')),
    path('api/payments/', include('payments.urls')),
    path('api/token/', obtain_auth_token, name='api_token_auth'),
    path('api-auth/', include('rest_framework.urls')),  # DRF browsable API
]

# This serves media files (like college ID photos) in dev
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
else:
    # Serve media files in production too
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
