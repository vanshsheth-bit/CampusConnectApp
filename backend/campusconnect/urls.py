from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from rest_framework.authtoken.views import obtain_auth_token

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('users.urls')),
    path('api/matching/', include('matching.urls')),
    path('api/notifications/', include('notifications.urls')),
    path('api/chat/', include('chat.urls')),
    path('api/payments/', include('payments.urls')),
    path('api/token/', obtain_auth_token, name='api_token_auth'),
    path('api/users/', include('users.urls')),
]

# This serves media files (like college ID photos) in dev
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
