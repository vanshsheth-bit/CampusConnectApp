import os
from django.conf import settings
from django.http import HttpResponse, Http404, HttpResponseRedirect
from django.views.static import serve

class MediaFilesMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # Check if the request is for a media file
        if request.path.startswith('/media/'):
            # Remove the /media/ prefix to get the relative path
            relative_path = request.path[7:]  # Remove '/media/'
            
            # Check if this looks like a Cloudinary URL pattern
            if 'image/upload/v' in relative_path and ('profile_photos' in relative_path or 'college_id_photos' in relative_path):
                # This is a Cloudinary URL being requested through /media/
                # Extract the public_id and redirect to proper Cloudinary URL
                try:
                    # Parse the Cloudinary path: image/upload/v{version}/{folder}/{public_id}.{ext}
                    parts = relative_path.split('/')
                    if len(parts) >= 4 and parts[0] == 'image' and parts[1] == 'upload':
                        # Find the folder and public_id
                        version_part = parts[2]  # v1755360370
                        folder = parts[3]  # profile_photos or college_id_photos
                        public_id_with_ext = parts[4]  # filename.jpg
                        public_id = public_id_with_ext.split('.')[0]  # remove extension
                        
                        # Construct proper Cloudinary URL
                        cloudinary_storage = getattr(settings, 'CLOUDINARY_STORAGE', None)
                        cloud_name = None
                        
                        if cloudinary_storage and cloudinary_storage.get('CLOUD_NAME'):
                            cloud_name = cloudinary_storage['CLOUD_NAME']
                        else:
                            # Fallback: try to get cloud name from environment or use a default
                            cloud_name = os.environ.get('CLOUDINARY_CLOUD_NAME')
                            if not cloud_name:
                                # If we can't determine the cloud name, try a common pattern
                                # You may need to replace 'your-cloud-name' with your actual cloud name
                                cloud_name = 'dqrv0kqzm'  # Replace with your actual Cloudinary cloud name
                        
                        if cloud_name:
                            cloudinary_url = f"https://res.cloudinary.com/{cloud_name}/image/upload/{folder}/{public_id}"
                            
                            # Redirect to the proper Cloudinary URL
                            return HttpResponseRedirect(cloudinary_url)
                except Exception as e:
                    # If parsing fails, continue with normal file serving
                    pass
            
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