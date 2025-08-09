from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from django.db import transaction
from users.models import CustomUser, XPTransaction, XPHistory
from .models import Payment
from xp.models import XPPack
from matching.utils.notifications import send_fcm_push_notification, send_notification
from notifications.models import Notification
import logging
import json

logger = logging.getLogger(__name__)

@method_decorator(csrf_exempt, name='dispatch')
class DodoPaymentsWebhookView(APIView):
    """
    Webhook handler for Dodo Payments.
    
    Processes payment webhooks for XP purchases with the following guarantees:
    - Idempotency: Will not double-credit XP for the same payment
    - Reliability: Uses database transactions to ensure all records are created atomically
    - Error Handling: Logs all errors and returns appropriate responses
    - Notifications: Sends both FCM push and in-app notifications
    """
    authentication_classes = []  # Webhooks are usually unauthenticated
    permission_classes = []

    def post(self, request):
        try:
            # Extract and validate webhook data
            data = request.data
            logger.info(f"[DODO WEBHOOK] Received webhook: {json.dumps(data)}")
            
            # Extract required fields from nested 'data' dict
            event_data = data.get('data', {})
            payment_status = event_data.get('status')  # Should be 'succeeded' for a successful payment
            payment_id = event_data.get('payment_id')  # FIX: use 'payment_id' from payload
            user_email = event_data.get('customer', {}).get('email')
            product_cart = event_data.get('product_cart', [])
            amount_paid = event_data.get('total_amount')

            # Extract XP pack product_id from product_cart
            xp_pack_product_id = None
            for item in product_cart:
                if 'product_id' in item:
                    xp_pack_product_id = item['product_id']
                    break
            if not xp_pack_product_id:
                logger.error("[DODO WEBHOOK] No XP pack product_id found in product cart")
                return Response({'error': 'No XP pack product_id found'}, status=status.HTTP_400_BAD_REQUEST)
            # Extra debug logging for mapping
            logger.info(f"[DODO WEBHOOK][DEBUG] Attempting XP pack lookup for dodo_product_id={xp_pack_product_id} (type={type(xp_pack_product_id)})")
            for pack in XPPack.objects.filter(is_active=True):
                logger.info(f"[DODO WEBHOOK][DEBUG] XP pack: id={pack.id}, dodo_product_id={pack.dodo_product_id} (type={type(pack.dodo_product_id)})")
            # Try to find XPPack by a new field 'dodo_product_id' (string, stores Dodo's product_id)
            try:
                xp_pack = XPPack.objects.get(dodo_product_id=xp_pack_product_id, is_active=True)
            except Exception:
                # Fallback: try to match by xp_amount and price
                logger.warning(f"[DODO WEBHOOK] No XPPack with dodo_product_id={xp_pack_product_id}. Trying fallback match by amount/price.")
                # Try to extract xp_amount and price from the product_cart if present
                xp_pack = None
                for pack in XPPack.objects.filter(is_active=True):
                    # You may want to add more sophisticated matching here if Dodo product_cart includes price/amount
                    if str(pack.id) == xp_pack_product_id:
                        xp_pack = pack
                        break
                if not xp_pack:
                    logger.error(f"[DODO WEBHOOK] XP pack not found for dodo_product_id or fallback: {xp_pack_product_id}")
                    return Response({'error': 'XP pack not found'}, status=status.HTTP_404_NOT_FOUND)
            
            # Validate required fields
            if not payment_id:
                logger.error("[DODO WEBHOOK] Missing payment_id in webhook data")
                return Response({'error': 'Missing payment_id'}, status=status.HTTP_400_BAD_REQUEST)
                
            if not user_email:
                logger.error("[DODO WEBHOOK] Missing user_email in webhook data")
                return Response({'error': 'Missing user_email'}, status=status.HTTP_400_BAD_REQUEST)
                
            if not product_cart or len(product_cart) == 0:
                logger.error("[DODO WEBHOOK] Missing product_cart in webhook data")
                return Response({'error': 'Missing product information'}, status=status.HTTP_400_BAD_REQUEST)
                
            # Check if payment is already processed (idempotency check)
            existing_payment = Payment.objects.filter(
                payment_gateway='dodo',
                dodo_payment_id=payment_id,
                status='completed'
            ).first()
            
            if existing_payment:
                logger.info(f"[DODO WEBHOOK] Payment already processed: {payment_id}")
                return Response({'message': 'Payment already processed'}, status=status.HTTP_200_OK)
                
            # Only process successful payments
            if payment_status != 'succeeded':
                logger.info(f"[DODO WEBHOOK] Payment not successful: {payment_status}")
                return Response({'message': 'Payment not successful'}, status=status.HTTP_200_OK)
                
            # Get XP pack product_id from product_cart (Dodo always sends 'product_id')
            xp_pack_product_id = None
            for item in product_cart:
                if 'product_id' in item:
                    xp_pack_product_id = item['product_id']
                    break

            if not xp_pack_product_id:
                logger.error("[DODO WEBHOOK] No XP pack product_id found in product cart")
                return Response({'error': 'No XP pack product_id found'}, status=status.HTTP_400_BAD_REQUEST)

            # Find user
            try:
                user = CustomUser.objects.get(email=user_email)
            except CustomUser.DoesNotExist:
                logger.error(f"[DODO WEBHOOK] User not found with email: {user_email}")
                return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
                
            # Find XP pack (by dodo_product_id, fallback by DB id only if needed)
            try:
                xp_pack = XPPack.objects.get(dodo_product_id=xp_pack_product_id, is_active=True)
            except XPPack.DoesNotExist:
                logger.warning(f"[DODO WEBHOOK] No XPPack with dodo_product_id={xp_pack_product_id}. Trying fallback match by DB id.")
                xp_pack = None
                for pack in XPPack.objects.filter(is_active=True):
                    if str(pack.id) == xp_pack_product_id:
                        xp_pack = pack
                        break
                if not xp_pack:
                    logger.error(f"[DODO WEBHOOK] XP pack not found for dodo_product_id or fallback: {xp_pack_product_id}")
                    return Response({'error': 'XP pack not found'}, status=status.HTTP_404_NOT_FOUND)
                
            # Process payment within a transaction to ensure atomicity
            with transaction.atomic():
                # Create payment record first (for idempotency)
                payment = Payment.objects.create(
                    user=user,
                    amount=amount_paid,
                    payment_gateway='dodo',
                    dodo_payment_id=payment_id,  # Store Dodo payment ID for idempotency
                    status='completed',
                    payment_session_id=event_data.get('payment_session_id')
                )
                
                # Credit XP to user
                xp_amount = xp_pack.xp_amount
                user.xp += xp_amount
                user.save()
                
                # Create XP transaction record
                xp_transaction = XPTransaction.objects.create(
                    user=user,
                    xp_amount=xp_amount,
                    reason=f'XP purchased via Dodo Payments (Pack: {xp_pack.xp_amount} XP)'
                )
                
                # Create XP history record
                xp_history = XPHistory.objects.create(
                    user=user,
                    change_type=XPHistory.EARN,
                    amount=xp_amount,
                    reason=f'XP purchased via Dodo Payments (Pack: {xp_pack.xp_amount} XP)'
                )
                
                logger.info(f"[DODO WEBHOOK] Successfully processed payment {payment_id} for user {user.email}, credited {xp_amount} XP")
            
            # Send notifications (outside transaction to prevent blocking)
            try:
                # Prepare notification message
                notification_message = f"XP Purchase Successful! {xp_amount} XP has been credited to your account."
                
                # Send in-app notification
                send_notification(user, notification_message)
                
                # Send FCM push notification if token exists
                fcm_tokens = []
                if user.fcm_token:
                    try:
                        # FCM token might be stored as JSON string or plain string
                        token_data = json.loads(user.fcm_token) if user.fcm_token.startswith('[') else user.fcm_token
                        if isinstance(token_data, list):
                            fcm_tokens = token_data
                        else:
                            fcm_tokens = [token_data]
                    except json.JSONDecodeError:
                        fcm_tokens = [user.fcm_token]
                        
                if fcm_tokens:
                    for token in fcm_tokens:
                        send_fcm_push_notification(
                            token,
                            "XP Purchase Successful!",
                            notification_message,
                            data={
                                "type": "xp_purchase",
                                "xp_amount": xp_amount,
                                "payment_id": payment_id
                            }
                        )
                else:
                    logger.warning(f"[DODO WEBHOOK] No FCM token for user {user.email}, push notification not sent")
            except Exception as e:
                # Log notification error but don't fail the webhook
                logger.error(f"[DODO WEBHOOK] Error sending notifications: {str(e)}")
                
            return Response({
                'message': 'Payment processed successfully',
                'details': {
                    'user_email': user.email,
                    'xp_credited': xp_amount,
                    'payment_id': payment_id
                }
            }, status=status.HTTP_200_OK)
                
        except Exception as e:
            logger.error(f"[DODO WEBHOOK] Unexpected error: {str(e)}", exc_info=True)
            return Response({'error': 'Internal server error'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
