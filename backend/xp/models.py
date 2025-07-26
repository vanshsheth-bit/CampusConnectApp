# xp/models.py

from django.db import models
from django.contrib.auth import get_user_model

User = get_user_model()

class XPUnlock(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='xp_unlocks')
    target_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='xp_unlocked_by')
    unlocked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'target_user')

    def __str__(self):
        return f"{self.user.username} used XP to unlock {self.target_user.username}"
