from django.urls import path
from .views import RazorpayOrderAPIView, CashfreeOrderAPIView, PaymentSuccessView, BuyXPView, cashfree_payment_callback, cashfree_redirect, cashfree_payment_redirect

urlpatterns = [
    path('razorpay/order/', RazorpayOrderAPIView.as_view(), name='razorpay_order'),
    path('cashfree/order/', CashfreeOrderAPIView.as_view(), name='cashfree_order'),
    path('cashfree/callback/', cashfree_payment_callback, name='cashfree_callback'),
    path('cashfree/redirect/', cashfree_redirect, name='cashfree_redirect'),
    path('cashfree/payment-redirect/', cashfree_payment_redirect, name='cashfree_payment_redirect'),
    path('confirm-payment/', PaymentSuccessView.as_view(), name='payment_success'),
    path('buy-xp/', BuyXPView.as_view(), name='buy_xp'),
] 