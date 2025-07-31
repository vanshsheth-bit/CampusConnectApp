from django.contrib.admin.views.decorators import staff_member_required
from django.http import HttpResponse
from users.models import CustomUser

@staff_member_required
def regenerate_blurred_photos_view(request):
    users = CustomUser.objects.filter(profile_photo__isnull=False)
    updated = 0
    for user in users:
        user.blurred_profile_photo = None
        user.save()
        updated += 1
    return HttpResponse(f"Regenerated blurred photos for {updated} users.")
