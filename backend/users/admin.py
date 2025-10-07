from django.contrib import admin
from .models import (
    CustomUser, Block, Report, XPConfig, College, CollegeDomain, 
    XPHistory, XPTransaction, Photo, EmailOTP, PendingCollegeRequest, 
    CustomCollegeSubmission
)
from django.contrib.auth.admin import UserAdmin
from django.core.files.base import ContentFile
import random, requests
from django.core.cache import cache






class CustomUserAdminWithAction(UserAdmin):
    model = CustomUser
    # Show human Name (first_name) instead of internal username
    list_display = ['name', 'email', 'college', 'is_verified', 'gender_conflict_flag', 'domain_not_verified', 'id_missing', 'xp']
    list_filter = ['is_verified', 'gender_conflict_flag', 'domain_not_verified', 'id_missing', 'intent']
    search_fields = ['email', 'first_name', 'username', 'college_name']
    ordering = ['-date_joined']

    def name(self, obj):
        return obj.first_name or ''
    name.short_description = 'Name'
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

    actions = ['promote_selected_to_college']

    def promote_selected_to_college(self, request, queryset):
        """Promote selected submissions into College and approve them."""
        # Group submissions by canonicalized name (Title Case)
        from collections import defaultdict
        groups = defaultdict(list)
        for sub in queryset:
            if not sub.college_name:
                continue
            canonical = sub.college_name.strip().title()
            groups[canonical].append(sub.id)

        created_count = 0
        approved_count = 0
        updated_users_count = 0
        
        for canonical_name, ids in groups.items():
            # Create College if it doesn't exist
            college, created = College.objects.get_or_create(name__iexact=canonical_name, defaults={'name': canonical_name})
            if created:
                created_count += 1
            
            # Get the submissions for this college name
            submissions = CustomCollegeSubmission.objects.filter(id__in=ids)
            
            # Update users' college field to point to the new college
            user_ids = list(submissions.values_list('submitted_by_id', flat=True))
            users_updated = CustomUser.objects.filter(id__in=user_ids).update(college=college)
            updated_users_count += users_updated
            
            # Approve selected submissions for this name
            updated = submissions.update(is_approved=True)
            approved_count += updated

        # Clear cache so clients see the new colleges
        cache.delete('college_list')

        self.message_user(request, f"Promoted: {created_count} college(s). Approved submissions: {approved_count}. Updated {updated_users_count} user(s) college field.")
    promote_selected_to_college.short_description = "Promote selected to College and approve"

# Register all models
admin.site.register(XPHistory, XPHistoryAdmin)
admin.site.register(XPTransaction, XPTransactionAdmin)
admin.site.register(Photo, PhotoAdmin)
admin.site.register(EmailOTP, EmailOTPAdmin)
admin.site.register(PendingCollegeRequest, PendingCollegeRequestAdmin)
admin.site.register(CustomCollegeSubmission, CustomCollegeSubmissionAdmin)
