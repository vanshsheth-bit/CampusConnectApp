from django.contrib import admin
from .models import XPPack

@admin.register(XPPack)
class XPPackAdmin(admin.ModelAdmin):
    list_display = ('xp_amount', 'price', 'is_active', 'display_order', 'created_at', 'updated_at')
    list_filter = ('is_active',)
    ordering = ('display_order', 'xp_amount')
    search_fields = ('xp_amount', 'price')
