from django.contrib import admin
from .models import CustomUser, Block, Report, XPConfig, College, CollegeDomain
from django.contrib.auth.admin import UserAdmin
from django.core.files.base import ContentFile
import random, requests






class CustomUserAdminWithAction(UserAdmin):
    model = CustomUser
    list_display = ['username', 'email', 'is_verified', 'gender_conflict_flag', 'domain_not_verified', 'id_missing', 'xp']
    list_filter = ['is_verified', 'gender_conflict_flag', 'domain_not_verified', 'id_missing', 'intent']
    search_fields = ['email', 'username', 'college_name']
    ordering = ['-date_joined']
    fieldsets = UserAdmin.fieldsets + (
        (None, {
            'fields': (
                'college_name',
                'college_id_photo',
                'profile_photo',
                'gender',
                'intent',
                'year',
                'branch',
                'is_verified',
                'gender_conflict_flag',
                'domain_not_verified',
                'id_missing',
                'xp',
            ),
        }),
    )

# Remove any duplicate @admin.register(CustomUser)
admin.site.register(CustomUser, CustomUserAdminWithAction)

# Register remaining models
class BlockAdmin(admin.ModelAdmin):
    list_display = ('blocker', 'blocked', 'created_at')
    search_fields = ('blocker__username', 'blocked__username')
    list_filter = ('created_at',)

class ReportAdmin(admin.ModelAdmin):
    list_display = ('reporter', 'reported', 'reason', 'created_at')
    search_fields = ('reporter__username', 'reported__username', 'reason')
    list_filter = ('reason', 'created_at')

class XPConfigAdmin(admin.ModelAdmin):
    list_display = ('key', 'value')
    list_editable = ('value',)
    list_display_links = ('key',)

admin.site.register(XPConfig, XPConfigAdmin)
admin.site.register(College)
admin.site.register(CollegeDomain)
admin.site.register(Block, BlockAdmin)
admin.site.register(Report, ReportAdmin)
