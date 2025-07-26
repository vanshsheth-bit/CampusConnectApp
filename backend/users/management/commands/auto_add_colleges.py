from django.core.management.base import BaseCommand
from users.models import PendingCollegeRequest, College, CollegeDomain, CustomUser
import re

def normalize_college_name(name):
    return re.sub(r'[^a-z0-9]', '', name.lower().strip())

class Command(BaseCommand):
    help = "Auto-create colleges from pending requests"

    def handle(self, *args, **kwargs):
        requests = PendingCollegeRequest.objects.filter(verified=False)
        grouped = {}

        for req in requests:
            key = (req.email_domain, normalize_college_name(req.submitted_college_name))
            grouped.setdefault(key, []).append(req)

        for (domain, norm_name), reqs in grouped.items():
            if len(reqs) >= 3:
                chosen_name = reqs[0].submitted_college_name
                college, _ = College.objects.get_or_create(name=chosen_name)
                CollegeDomain.objects.get_or_create(domain=domain, college=college)

                for req in reqs:
                    user = req.user
                    user.college = college
                    user.college_name = college.name
                    user.save()

                    req.verified = True
                    req.save()

        self.stdout.write(self.style.SUCCESS("✅ College auto-creation process complete."))
