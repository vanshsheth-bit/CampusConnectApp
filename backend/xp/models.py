# xp/models.py

from django.db import models
from django.contrib.auth import get_user_model

User = get_user_model()

class XPPack(models.Model):
    xp_amount = models.PositiveIntegerField()
    price = models.DecimalField(max_digits=10, decimal_places=2)
    is_active = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    dodo_product_id = models.CharField(max_length=64, blank=True, null=True, unique=True)  # <-- ADD THIS LINE
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.xp_amount} XP for ₹{self.price}" 

class XPUnlock(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='xp_unlocks')
    target_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='xp_unlocked_by')
    unlocked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'target_user')

    def __str__(self):
        return f"{self.user.username} used XP to unlock {self.target_user.username}"
