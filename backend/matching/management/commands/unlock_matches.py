from django.core.management.base import BaseCommand
from matching.models import Match, WhoLikedYou

class Command(BaseCommand):
    help = 'Unlock all matches where both users have revealed each other or have a mutual like and reveal.'

    def handle(self, *args, **options):
        unlocked_count = 0
        for match in Match.objects.all():
            user1 = match.user1
            user2 = match.user2
            # Check if both users have revealed each other (or mutual like and reveal)
            u1_revealed = WhoLikedYou.objects.filter(liked_user=user1, liker=user2, is_revealed=True).exists()
            u2_revealed = WhoLikedYou.objects.filter(liked_user=user2, liker=user1, is_revealed=True).exists()
            if u1_revealed and u2_revealed and not match.is_unlocked:
                match.is_unlocked = True
                match.save()
                unlocked_count += 1
                self.stdout.write(self.style.SUCCESS(f'Unlocked match {match.id} ({user1.username} & {user2.username})'))
        self.stdout.write(self.style.SUCCESS(f'Unlocked {unlocked_count} matches.')) 