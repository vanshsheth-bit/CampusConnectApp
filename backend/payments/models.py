# payments/models.py

from django.db import models
from django.contrib.auth import get_user_model

User = get_user_model()

class Payment(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_gateway = models.CharField(max_length=20, choices=[
        ('razorpay', 'Razorpay'),
        ('cashfree', 'Cashfree'),
        ('dodo', 'Dodo Payments'),
    ], default='razorpay')
    razorpay_order_id = models.CharField(max_length=100, unique=True, blank=True, null=True)
    razorpay_payment_id = models.CharField(max_length=100, blank=True, null=True)
    cashfree_order_id = models.CharField(max_length=100, unique=True, blank=True, null=True)
    cashfree_payment_id = models.CharField(max_length=100, blank=True, null=True)
    dodo_payment_id = models.CharField(max_length=100, unique=True, blank=True, null=True)
    status = models.CharField(max_length=20, choices=[
        ('pending', 'Pending'),
        ('completed', 'Completed'),
        ('failed', 'Failed'),
    ], default='pending')
    currency = models.CharField(max_length=10, default='INR')
    description = models.CharField(max_length=255, blank=True, null=True)
    payment_session_id = models.CharField(max_length=100, blank=True, null=True, db_index=True, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.username} - Rs.{self.amount} - {self.status}"

class PaymentUnlock(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='paid_unlocks')
    target_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='unlockers')
    payment = models.ForeignKey('Payment', on_delete=models.SET_NULL, null=True, blank=True, related_name='unlocks')
    unlocked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'target_user')  # Prevent duplicate unlocks

    def __str__(self):
        return f"{self.user.username} unlocked {self.target_user.username} (payment={self.payment_id})"

from .models_unlock_config import UnlockConfig