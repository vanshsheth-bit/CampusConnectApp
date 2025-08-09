from django.contrib import admin
from .models_unlock_config import UnlockConfig
from .models import Payment

@admin.register(UnlockConfig)
class UnlockConfigAdmin(admin.ModelAdmin):
    list_display = ("name", "value")
    search_fields = ("name",)

@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "amount", "status", "payment_session_id", "description", "created_at")
    search_fields = ("payment_session_id", "description", "user__username")
    list_filter = ("status",)
