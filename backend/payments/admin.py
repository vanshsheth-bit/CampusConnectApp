from django.contrib import admin
from .models_unlock_config import UnlockConfig

@admin.register(UnlockConfig)
class UnlockConfigAdmin(admin.ModelAdmin):
    list_display = ("name", "value")
    search_fields = ("name",)
