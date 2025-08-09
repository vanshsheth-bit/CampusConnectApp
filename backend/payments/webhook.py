from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from users.models import CustomUser, XPTransaction
from .models import Payment
import logging

@method_decorator(csrf_exempt, name='dispatch')
class DodoPaymentsWebhookView(APIView):
    authentication_classes = []  # Webhooks are usually unauthenticated
    permission_classes = []

    def post(self, request):
        data = request.data
        # Log the webhook payload for debugging
        logging.info(f"[DODO WEBHOOK] Received: {data}")
        # Extract required fields from nested 'data' dict
        event_data = data.get('data', {})
        payment_status = event_data.get('status')  # Should be 'succeeded' for a successful payment
        user_email = event_data.get('customer', {}).get('email')
        xp_pack = event_data.get('product_cart', [{}])[0]
        amount_paid = event_data.get('total_amount')
        # Only process successful payments
        if payment_status == 'succeeded' and user_email:
            try:
                user = CustomUser.objects.get(email=user_email)
                # Credit XP (map amount to XP, or use product_cart info)
                # Map all valid product_ids to XP values
                xp_amount = 0
                PRODUCT_ID_TO_XP = {
                    'pdt_31lZsWIWZYrYaOPHI1Ub4': 100,   # 100 XP pack
                    'pdt_31lZsWIWZYrYaOPHI1Ub5': 500,   # 500 XP pack (example)
                    'pdt_31lZsWIWZYrYaOPHI1Ub6': 1000,  # 1000 XP pack (example)
                }
                if xp_pack and 'product_id' in xp_pack:
                    xp_amount = PRODUCT_ID_TO_XP.get(xp_pack['product_id'], 0)
                if xp_amount > 0:
                    user.xp += xp_amount
                    user.save()
                    XPTransaction.objects.create(user=user, xp_amount=xp_amount, reason='XP purchased via Dodo Payments')
                    # Optionally log payment in Payment model
                    Payment.objects.create(user=user, amount=amount_paid, currency='INR', status='paid', description='XP purchase via Dodo')
                    # Send FCM push notification for XP credit
                    if getattr(user, 'fcm_token', None):
                        from matching.utils.notifications import send_fcm_push_notification
                        send_fcm_push_notification(
                            user.fcm_token,
                            "XP Purchase Successful!",
                            f"Your XP purchase was successful. {xp_amount} XP has been credited to your account.",
                            data={"type": "xp_purchase", "xp_amount": xp_amount}
                        )
                    return Response({'message': f'XP credited: {xp_amount}'}, status=200)
            except CustomUser.DoesNotExist:
                return Response({'error': 'User not found'}, status=404)
        return Response({'message': 'No action taken'}, status=200)
