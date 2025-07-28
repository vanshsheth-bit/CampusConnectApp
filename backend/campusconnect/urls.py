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

# Import URL patterns directly to ensure they work
try:
    from users.urls import urlpatterns as users_urlpatterns
    print(f"✅ users.urls imported successfully - {len(users_urlpatterns)} patterns")
except Exception as e:
    print(f"❌ users.urls import failed: {e}")
    users_urlpatterns = []

try:
    from matching.urls import urlpatterns as matching_urlpatterns
    print(f"✅ matching.urls imported successfully - {len(matching_urlpatterns)} patterns")
except Exception as e:
    print(f"❌ matching.urls import failed: {e}")
    matching_urlpatterns = []

try:
    from notifications.urls import urlpatterns as notifications_urlpatterns
    print(f"✅ notifications.urls imported successfully - {len(notifications_urlpatterns)} patterns")
except Exception as e:
    print(f"❌ notifications.urls import failed: {e}")
    notifications_urlpatterns = []

try:
    from chat.urls import urlpatterns as chat_urlpatterns
    print(f"✅ chat.urls imported successfully - {len(chat_urlpatterns)} patterns")
except Exception as e:
    print(f"❌ chat.urls import failed: {e}")
    chat_urlpatterns = []

try:
    from payments.urls import urlpatterns as payments_urlpatterns
    print(f"✅ payments.urls imported successfully - {len(payments_urlpatterns)} patterns")
except Exception as e:
    print(f"❌ payments.urls import failed: {e}")
    payments_urlpatterns = []

# Build URL patterns directly without include()
urlpatterns = [
    path('', api_root, name='api_root'),
    path('admin/', admin.site.urls),
    path('api/token/', obtain_auth_token, name='api_token_auth'),
    path('api-auth/', include('rest_framework.urls')),  # DRF browsable API
]

# Add user URLs directly
for pattern in users_urlpatterns:
    urlpatterns.append(path(f'api/users/{pattern.pattern}', pattern.callback, name=f'users_{pattern.name}' if hasattr(pattern, 'name') else None))

# Add matching URLs directly
for pattern in matching_urlpatterns:
    urlpatterns.append(path(f'api/matching/{pattern.pattern}', pattern.callback, name=f'matching_{pattern.name}' if hasattr(pattern, 'name') else None))

# Add notification URLs directly
for pattern in notifications_urlpatterns:
    urlpatterns.append(path(f'api/notifications/{pattern.pattern}', pattern.callback, name=f'notifications_{pattern.name}' if hasattr(pattern, 'name') else None))

# Add chat URLs directly
for pattern in chat_urlpatterns:
    urlpatterns.append(path(f'api/chat/{pattern.pattern}', pattern.callback, name=f'chat_{pattern.name}' if hasattr(pattern, 'name') else None))

# Add payment URLs directly
for pattern in payments_urlpatterns:
    urlpatterns.append(path(f'api/payments/{pattern.pattern}', pattern.callback, name=f'payments_{pattern.name}' if hasattr(pattern, 'name') else None))

# Debug: Print URL patterns for troubleshooting
print(f"🔍 URL Debug - Total patterns: {len(urlpatterns)}")
for i, pattern in enumerate(urlpatterns):
    print(f"  {i+1}. {pattern.pattern} -> {pattern.callback}")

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
