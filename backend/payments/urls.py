from django.urls import path
from .views import RazorpayOrderAPIView, PaymentSuccessView, BuyXPView, PaymentHistoryView

urlpatterns = [
    path('razorpay/order/', RazorpayOrderAPIView.as_view(), name='razorpay_order'),
    path('confirm-payment/', PaymentSuccessView.as_view(), name='payment_success'),
    path('buy-xp/', BuyXPView.as_view(), name='buy_xp'),
    path('history/', PaymentHistoryView.as_view(), name='payment_history'),
] 