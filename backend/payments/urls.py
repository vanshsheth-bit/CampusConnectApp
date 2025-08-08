from django.urls import path
from .views import RazorpayOrderAPIView, PaymentSuccessView, BuyXPView, PaymentHistoryView, DodoPaymentsInitiateView
from .views_payment_status import PaymentStatusView
from .webhook import DodoPaymentsWebhookView

urlpatterns = [
    path('razorpay/order/', RazorpayOrderAPIView.as_view(), name='razorpay_order'),
    path('confirm-payment/', PaymentSuccessView.as_view(), name='payment_success'),
    path('buy-xp/', BuyXPView.as_view(), name='buy_xp'),
    path('history/', PaymentHistoryView.as_view(), name='payment_history'),
    path('dodo/initiate/', DodoPaymentsInitiateView.as_view(), name='dodo_initiate'),
    path('dodo/webhook/', DodoPaymentsWebhookView.as_view(), name='dodo_webhook'),
    path('status/', PaymentStatusView.as_view(), name='payment_status'),
] 