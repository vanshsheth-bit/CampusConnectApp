import os
from django.conf import settings
from django.http import HttpResponse, Http404
from django.views.static import serve

class MediaFilesMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # Check if the request is for a media file
        if request.path.startswith('/media/'):
            # Remove the /media/ prefix to get the relative path
            relative_path = request.path[7:]  # Remove '/media/'
            
            # Construct the full path to the media file
            media_path = os.path.join(settings.MEDIA_ROOT, relative_path)
            
            # Check if the file exists
            if os.path.exists(media_path) and os.path.isfile(media_path):
                # Serve the file
                return serve(request, relative_path, document_root=settings.MEDIA_ROOT)
            else:
                # File not found
                raise Http404("Media file not found")
        
        # For non-media requests, continue with the normal request processing
        return self.get_response(request) 