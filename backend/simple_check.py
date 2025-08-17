import os
import django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings')
django.setup()

from users.models import CustomUser, College, CustomCollegeSubmission

# Check specific users
for username in ['tp', 'shantanu', 'Denil_Shah', 'Vansh']:
    try:
        user = CustomUser.objects.get(username=username)
        print(f"{username}: college={user.college}")
        subs = user.college_submissions.all()
        for sub in subs:
            print(f"  submission: {sub.college_name} (approved: {sub.is_approved})")
    except:
        print(f"{username}: not found")

print("\nAll colleges:")
for c in College.objects.all():
    print(f"  {c.name}")
