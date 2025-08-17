from django.core.management.base import BaseCommand
from users.models import CustomUser, College, CustomCollegeSubmission
from fuzzywuzzy import fuzz

class Command(BaseCommand):
    help = 'Fix college assignments for users with approved submissions'

    def handle(self, *args, **options):
        # Check specific users mentioned
        usernames = ['tp', 'shantanu', 'Denil_Shah', 'Vansh']
        
        self.stdout.write("Checking specific users:")
        self.stdout.write("-" * 50)
        
        for username in usernames:
            try:
                user = CustomUser.objects.get(username=username)
                self.stdout.write(f"\nUser: {user.username} ({user.email})")
                self.stdout.write(f"Current college: {user.college}")
                
                # Check their submissions
                submissions = user.college_submissions.all()
                self.stdout.write(f"Submissions ({submissions.count()}):")
                
                for sub in submissions:
                    self.stdout.write(f"  - '{sub.college_name}' (approved: {sub.is_approved})")
                    
                    if sub.is_approved and not user.college:
                        # Try to find matching college
                        college = College.objects.filter(name__iexact=sub.college_name.strip()).first()
                        
                        if not college:
                            # Try fuzzy matching
                            colleges = College.objects.all()
                            best_match = None
                            best_score = 0
                            
                            for c in colleges:
                                score = fuzz.token_set_ratio(
                                    sub.college_name.strip().title(),
                                    c.name.strip().title()
                                )
                                if score > best_score and score >= 85:
                                    best_score = score
                                    best_match = c
                            
                            college = best_match
                        
                        if college:
                            self.stdout.write(f"    -> Assigning college: {college.name}")
                            user.college = college
                            user.save()
                        else:
                            self.stdout.write(f"    -> No matching college found for '{sub.college_name}'")
                            
            except CustomUser.DoesNotExist:
                self.stdout.write(f"User '{username}' not found")
        
        self.stdout.write("\n" + "=" * 50)
        self.stdout.write("All colleges in database:")
        colleges = College.objects.all()
        for college in colleges:
            self.stdout.write(f"  - {college.name}")
            
        self.stdout.write(f"\nTotal colleges: {colleges.count()}")
