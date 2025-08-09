from django.db import models

class UnlockConfig(models.Model):
    """
    Stores configuration for paid unlocks (e.g. 'Who Liked You' unlock Dodo product ID).
    Editable from Django admin.
    """
    name = models.CharField(max_length=64, unique=True, help_text="Config name, e.g. 'likedby_unlock_dodo_product_id'")
    value = models.CharField(max_length=255, help_text="Config value, e.g. Dodo product ID")
    amount = models.DecimalField(max_digits=8, decimal_places=2, default=499.00, help_text="Unlock price in INR (editable)")

    def __str__(self):
        return f"{self.name}: {self.value}"
