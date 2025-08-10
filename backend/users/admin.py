from django.contrib import admin
from .models import (
    CustomUser, Block, Report, XPConfig, College, CollegeDomain, 
    XPHistory, XPTransaction, Photo, EmailOTP, PendingCollegeRequest, 
    CustomCollegeSubmission
)
from django.contrib.auth.admin import UserAdmin
from django.core.files.base import ContentFile
import random, requests






class CustomUserAdminWithAction(UserAdmin):
    model = CustomUser
    list_display = ['username', 'email', 'college', 'is_verified', 'gender_conflict_flag', 'domain_not_verified', 'id_missing', 'xp']
    list_filter = ['is_verified', 'gender_conflict_flag', 'domain_not_verified', 'id_missing', 'intent']
    search_fields = ['email', 'username', 'college_name']
    ordering = ['-date_joined']
    fieldsets = UserAdmin.fieldsets + (
        (None, {
            'fields': (
                'college',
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

# Register additional models
class XPHistoryAdmin(admin.ModelAdmin):
    list_display = ('user', 'change_type', 'amount', 'reason', 'timestamp')
    list_filter = ('change_type', 'timestamp')
    search_fields = ('user__username', 'user__email', 'reason')
    ordering = ['-timestamp']

class XPTransactionAdmin(admin.ModelAdmin):
    list_display = ('user', 'xp_amount', 'reason', 'timestamp')
    list_filter = ('timestamp',)
    search_fields = ('user__username', 'user__email', 'reason')
    ordering = ['-timestamp']

class PhotoAdmin(admin.ModelAdmin):
    list_display = ('user', 'image', 'uploaded_at', 'order')
    list_filter = ('uploaded_at',)
    search_fields = ('user__username', 'user__email')
    ordering = ['user', 'order', '-uploaded_at']

class EmailOTPAdmin(admin.ModelAdmin):
    list_display = ('email', 'code', 'created_at', 'is_verified')
    list_filter = ('is_verified', 'created_at')
    search_fields = ('email',)
    ordering = ['-created_at']

class PendingCollegeRequestAdmin(admin.ModelAdmin):
    list_display = ('email_domain', 'submitted_college_name', 'user', 'timestamp', 'verified')
    list_filter = ('verified', 'timestamp')
    search_fields = ('email_domain', 'submitted_college_name', 'user__username')
    ordering = ['-timestamp']

class CustomCollegeSubmissionAdmin(admin.ModelAdmin):
    list_display = ('college_name', 'submitted_by', 'submitted_at', 'is_approved')
    list_filter = ('is_approved', 'submitted_at')
    search_fields = ('college_name', 'submitted_by__username')
    ordering = ['-submitted_at']

# Register all models
admin.site.register(XPHistory, XPHistoryAdmin)
admin.site.register(XPTransaction, XPTransactionAdmin)
admin.site.register(Photo, PhotoAdmin)
admin.site.register(EmailOTP, EmailOTPAdmin)
admin.site.register(PendingCollegeRequest, PendingCollegeRequestAdmin)
admin.site.register(CustomCollegeSubmission, CustomCollegeSubmissionAdmin)
