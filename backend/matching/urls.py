from django.urls import path
from .views import (
    SwipeProfileView, SwipeActionView, MatchesListView, UnlockHintView, SwipeRefreshView,
    WhoLikedYouListView, WhoLikedYouDetailView, RevealWhoLikedYouView, RevealAllWhoLikedYouView,
    accept_like, decline_like, HalfRevealHintView, GenerateFakeProfilesView, debug_urls, DeleteMessageView
)

urlpatterns = [
    path('debug-urls/', debug_urls, name='debug_urls'),
    path('swipe/profile/', SwipeProfileView.as_view(), name='swipe_profile'),
    path('swipe/action/', SwipeActionView.as_view(), name='swipe_action'),
    path('swipe/refresh/', SwipeRefreshView.as_view(), name='swipe_refresh'),
    path('matches/', MatchesListView.as_view(), name='matches_list'),
    path('unlock/', UnlockHintView.as_view(), name='unlock_hint'),
    
    # New WhoLikedYou endpoints
    path('who-liked-you/', WhoLikedYouListView.as_view(), name='who_liked_you_list'),
    path('who-liked-you/detail/', WhoLikedYouDetailView.as_view(), name='who_liked_you_detail'),
    path('who-liked-you/reveal/', RevealWhoLikedYouView.as_view(), name='reveal_who_liked_you'),
    path('who-liked-you/reveal-all/', RevealAllWhoLikedYouView.as_view(), name='reveal_all_who_liked_you'),
    path('accept-like/', accept_like, name='accept-like'),
    path('decline-like/', decline_like, name='decline-like'),
    path('generate-fake-profiles/', GenerateFakeProfilesView.as_view(), name='generate_fake_profiles'),
    path('chat/delete-message/', DeleteMessageView.as_view(), name='delete_message'),
]

urlpatterns += [
    path('half-reveal-hint/', HalfRevealHintView.as_view(), name='half-reveal-hint'),
] 