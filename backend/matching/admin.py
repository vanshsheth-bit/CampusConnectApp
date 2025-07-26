from django.contrib import admin
from .models import UnlockHint, WhoLikedYou, Match

# Register your models here.
admin.site.register(UnlockHint)
admin.site.register(WhoLikedYou)

@admin.register(Match)
class MatchAdmin(admin.ModelAdmin):
    list_display = ('id', 'user1', 'user2', 'is_unlocked', 'created_at')
    list_filter = ('is_unlocked', 'created_at')
    search_fields = ('user1__username', 'user2__username', 'id')
    fields = ('user1', 'user2', 'is_unlocked', 'hint_revealed', 'half_revealed', 'full_reveal', 'created_at')
    readonly_fields = ('created_at',)
