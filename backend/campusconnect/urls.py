from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.http import FileResponse, Http404
from django.views.static import serve
from rest_framework.authtoken.views import obtain_auth_token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
import os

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
    print(f"📁 Media file request: {path}")
    print(f"🔍 Request headers: {dict(request.headers)}")
    
    try:
        # Clean the path - remove any file:// prefixes that might come from mobile
        clean_path = path.replace('file://', '').replace('/data/user/0/com.campusconnect/cache/ImagePicker/', '')
        
        file_path = os.path.join(settings.MEDIA_ROOT, clean_path)
        print(f"📂 Full file path: {file_path}")
        print(f"📂 File exists: {os.path.exists(file_path)}")
        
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
            
            print(f"✅ Serving media file: {clean_path}")
            return response
        else:
            print(f"⚠️ Media file not found: {file_path}")
            raise Http404("File not found")
    except Exception as e:
        print(f"❌ Error serving media file {path}: {e}")
        raise Http404("File not found")

# Test URL includes with error handling
def safe_include(url_module):
    """Safely include URL patterns with error handling"""
    try:
        return include(url_module)
    except Exception as e:
        print(f"❌ Error including {url_module}: {e}")
        return None

urlpatterns = [
    path('', api_root, name='api_root'),
    path('admin/', admin.site.urls),
    path('api/users/', safe_include('users.urls')),
    path('api/matching/', safe_include('matching.urls')),
    path('api/notifications/', safe_include('notifications.urls')),
    path('api/chat/', safe_include('chat.urls')),
    path('api/payments/', safe_include('payments.urls')),
    path('api/token/', obtain_auth_token, name='api_token_auth'),
    path('api-auth/', safe_include('rest_framework.urls')),  # DRF browsable API
]

# Debug: Print URL patterns for troubleshooting
print(f"🔍 URL Debug - Total patterns: {len(urlpatterns)}")
for i, pattern in enumerate(urlpatterns):
    print(f"  {i+1}. {pattern.pattern} -> {pattern.callback}")
    
# Test individual URL imports
print(f"\n🔍 Testing individual URL imports:")
try:
    from users.urls import urlpatterns as users_urls
    print(f"✅ users.urls imported successfully - {len(users_urls)} patterns")
except Exception as e:
    print(f"❌ users.urls import failed: {e}")

try:
    from matching.urls import urlpatterns as matching_urls
    print(f"✅ matching.urls imported successfully - {len(matching_urls)} patterns")
except Exception as e:
    print(f"❌ matching.urls import failed: {e}")

try:
    from notifications.urls import urlpatterns as notifications_urls
    print(f"✅ notifications.urls imported successfully - {len(notifications_urls)} patterns")
except Exception as e:
    print(f"❌ notifications.urls import failed: {e}")

try:
    from chat.urls import urlpatterns as chat_urls
    print(f"✅ chat.urls imported successfully - {len(chat_urls)} patterns")
except Exception as e:
    print(f"❌ chat.urls import failed: {e}")

try:
    from payments.urls import urlpatterns as payments_urls
    print(f"✅ payments.urls imported successfully - {len(payments_urls)} patterns")
except Exception as e:
    print(f"❌ payments.urls import failed: {e}")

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
        print("✅ Cloudinary configured - media files will be served from Cloudinary")
