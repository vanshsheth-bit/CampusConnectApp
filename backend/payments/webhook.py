from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from users.models import CustomUser, XPTransaction, XPHistory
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
                # Credit XP using dynamic XP amount from XPPack
                xp_amount = 0
                from xp.models import XPPack
                if xp_pack and 'id' in xp_pack:
                    try:
                        pack = XPPack.objects.get(id=xp_pack['id'], is_active=True)
                        xp_amount = pack.xp_amount
                        if xp_amount > 0:
                            user.xp += xp_amount
                            user.save()
                            XPTransaction.objects.create(user=user, xp_amount=xp_amount, reason='XP purchased via Dodo Payments')
                            # Log to XPHistory for XP history API
                            XPHistory.objects.create(
                                user=user,
                                change_type=XPHistory.EARN,
                                amount=xp_amount,
                                reason='XP purchased via Dodo Payments'
                            )
                            # Log payment in Payment model (only allowed fields)
                            Payment.objects.create(user=user, amount=amount_paid, payment_gateway='dodo', status='completed')
                            # Send FCM push notification for XP credit
                            if getattr(user, 'fcm_token', None):
                                from matching.utils.notifications import send_fcm_push_notification
                                send_fcm_push_notification(
                                    user.fcm_token,
                                    "XP Purchase Successful!",
                                    f"Your XP purchase was successful. {xp_amount} XP has been credited to your account.",
                                    data={"type": "xp_purchase", "xp_amount": xp_amount}
                                )
                            # Save notification to Notification table for in-app notification center
                            from matching.utils.notifications import send_notification
                            send_notification(
                                user,
                                f"XP Purchase Successful! Your XP purchase was successful. {xp_amount} XP has been credited to your account."
                            )
                            return Response({'message': f'XP credited: {xp_amount}'}, status=200)
                    except XPPack.DoesNotExist:
                        xp_amount = 0
            except CustomUser.DoesNotExist:
                return Response({'error': 'User not found'}, status=404)
        return Response({'message': 'No action taken'}, status=200)
