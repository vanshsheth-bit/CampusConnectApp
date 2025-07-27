from django.contrib import admin
from .models import CustomUser, Block, Report, XPConfig, College, CollegeDomain
from django.contrib.auth.admin import UserAdmin
from django.core.files.base import ContentFile
import random, requests

# Import faker only when needed to avoid build issues
try:
    from faker import Faker
    fake = Faker()
    FAKER_AVAILABLE = True
except ImportError:
    FAKER_AVAILABLE = False
    fake = None

@admin.action(description='Generate 10 Fake Users')
def generate_fake_users(modeladmin, request, queryset):
    if not FAKER_AVAILABLE:
        modeladmin.message_user(request, "❌ Faker is not available. Please install it first.")
        return
        
    intent_choices = ['FRIEND', 'DATING', 'STUDY']
    fixed_college = 'A.P.C. Mahalaxmi College for Women'

    for _ in range(10):
        username = fake.user_name() + str(random.randint(1000, 9999))
        email = fake.email()
        gender = 'F'  # Always female so they appear for male user
        intent = random.choice(intent_choices)

        user = CustomUser.objects.create_user(
            username=username,
            email=email,
            password="testpass123",
            is_active=True,
            gender=gender,
            intent=intent,
            college_name=fixed_college,
            bio=fake.sentence(nb_words=12),
            hobbies=", ".join(fake.words(nb=4)),
            is_verified=True,  # ensure they pass verification filters
        )

        # Assign a profile picture
        image_url = f"https://randomuser.me/api/portraits/women/{random.randint(10, 90)}.jpg"
        response = requests.get(image_url)
        if response.status_code == 200:
            user.profile_photo.save(
                f"{username}.jpg",
                ContentFile(response.content),
                save=True
            )

    modeladmin.message_user(request, "✅ 10 fake female users created in your college!")


class CustomUserAdminWithAction(UserAdmin):
    model = CustomUser
    actions = [generate_fake_users]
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
