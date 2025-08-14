from django.urls import path
from .views import RewardedAdXPView, RequestDeleteAccountOTPView
from .views import RegisterView, LoginView
from .views import DashboardView, XPStatusView, XPEarnView, XPSpendView, XPUnlockView, PaymentRevealView, XPHistoryView, UpdateIntentView, CollegeFilterToggleView, WatchAdRefillView, XPRefillSwipeView, BlockUserView, UnblockUserView, ReportUserView, BlockedUsersListView, college_search, CollegeListAPIView, CollegeSearchAPIView, GoogleLoginView, UserProfileView, ChoicesAPIView, RequestOTPView, VerifyOTPView, public_profile_by_id, ChangePasswordView, DeleteAccountView, AppConfigView, PopulateCollegesView, HealthCheckView, run_matching_migration, FCMTokenView, ExportUserDataView, LogoutView

urlpatterns = [
    path('fcm-token/', FCMTokenView.as_view(), name='fcm_token'),
    path('health/', HealthCheckView.as_view(), name='health_check'),
    path('register/', RegisterView.as_view(), name='register'),
    path('login/', LoginView.as_view(), name='login'),
    path('logout/', LogoutView.as_view(), name='logout'),
    path('dashboard/', DashboardView.as_view(), name='dashboard'),  # ✅ this line is critical
    path('xp/status/', XPStatusView.as_view(), name='xp_status'),
    path('xp/spend/', XPSpendView.as_view(), name='xp_spend'),
    path('xp/earn/', XPEarnView.as_view(), name='xp_earn'),
    path('xp/rewarded_ad/', RewardedAdXPView.as_view(), name='xp_rewarded_ad'),
    path('xp/unlock/', XPUnlockView.as_view(), name='xp_unlock'),
    path('payment/reveal/', PaymentRevealView.as_view(), name='payment_reveal'),
    path('xp/history/', XPHistoryView.as_view(), name='xp_history'),
    path('intent/', UpdateIntentView.as_view(), name='update_intent'),
    path('toggle-college-filter/', CollegeFilterToggleView.as_view(), name='college_filter_toggle'),
    path('refill-swipes/ad/', WatchAdRefillView.as_view(), name='watch_ad_refill'),
    path('refill-swipes/xp/', XPRefillSwipeView.as_view(), name='xp_refill_swipe'),
    path('colleges/', CollegeListAPIView.as_view(), name='college-list'),
    path('api/colleges/search/', college_search, name='college-search'),
    path('profile/', UserProfileView.as_view(), name='user_profile'),
    path('choices/', ChoicesAPIView.as_view(), name='choices'),
    path('request-otp/', RequestOTPView.as_view(), name='request-otp'),
    path('verify-otp/', VerifyOTPView.as_view(), name='verify-otp'),
    path('block/', BlockUserView.as_view(), name='block_user'),
    path('unblock/', UnblockUserView.as_view(), name='unblock_user'),
    path('report/', ReportUserView.as_view(), name='report_user'),
    path('blocked-users/', BlockedUsersListView.as_view(), name='blocked_users'),
    path('change-password/', ChangePasswordView.as_view(), name='change_password'),
    path('request-delete-account-otp/', RequestDeleteAccountOTPView.as_view(), name='request_delete_account_otp'),
    path('delete-account/', DeleteAccountView.as_view(), name='delete_account'),
    path('config/app/', AppConfigView.as_view(), name='app_config'),
    path('populate-colleges/', PopulateCollegesView.as_view(), name='populate_colleges'),
    path('export-data/', ExportUserDataView.as_view(), name='export_user_data'),

    #path('update-intent/', UpdateIntentView.as_view(), name='update_intent_update'),
]

urlpatterns += [
    path('colleges/search/', CollegeSearchAPIView.as_view(), name='college-search-api'),
    path('google-login/', GoogleLoginView.as_view(), name='google-login'),
    path('profile/<int:user_id>/', public_profile_by_id, name='public_profile_by_id'),
]

urlpatterns += [
    path('run-matching-migration/', run_matching_migration, name='run_matching_migration'),
]

# urlpatterns += [
#     path('run-blur-generation/', run_blur_generation, name='run_blur_generation'),
# ]


