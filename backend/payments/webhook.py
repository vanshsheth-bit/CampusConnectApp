from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from django.db import transaction
from users.models import CustomUser, XPTransaction, XPHistory
from .models import Payment, PaymentUnlock
from matching.models import WhoLikedYou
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

            # DEBUG: Log all Payments and their session IDs
            all_payments = Payment.objects.all()
            for p in all_payments:
                logger.info(f"[WEBHOOK DEBUG] Payment id={p.id}, session={p.payment_session_id!r} (type={type(p.payment_session_id)}), status={p.status}, desc={p.description}")

            # Detect if this is a likedby unlock payment
            unlock_product_id = None
            like_id = None
            for item in product_cart:
                # Accept unlock if product_id matches UnlockConfig, even if custom_fields missing
                from .models_unlock_config import UnlockConfig
                try:
                    unlock_config = UnlockConfig.objects.get(name='likedby_unlock_dodo_product_id')
                except UnlockConfig.DoesNotExist:
                    unlock_config = None
                if unlock_config and item.get('product_id') == unlock_config.value:
                    unlock_product_id = item['product_id']
                    like_id = item.get('custom_fields', {}).get('like_id')
                    break
            if unlock_product_id:
                # If like_id is missing, try to recover it from pending Payment record
                if not like_id:
                    try:
                        user = CustomUser.objects.get(email=user_email)
                    except CustomUser.DoesNotExist:
                        logger.error(f"[DODO WEBHOOK] User not found with email: {user_email}")
                        return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
                    from django.utils import timezone
                    from datetime import timedelta
                    now = timezone.now()
                    tolerance = 2  # rupees
                    fallback_payments = Payment.objects.filter(
                        payment_gateway='dodo',
                        user=user,
                        status='pending',
                        description__icontains='WhoLikedYou unlock',
                        created_at__gte=now - timedelta(minutes=15),
                        amount__gte=(amount_paid / 100.0) - tolerance,
                        amount__lte=(amount_paid / 100.0) + tolerance,
                    ).order_by('-created_at')
                    payments = list(fallback_payments)
                    logger.info(f"[DODO WEBHOOK][FALLBACK] Fallback payments found: count={len(payments)}")
                    for p in payments:
                        logger.info(f"[DODO WEBHOOK][FALLBACK] Candidate: id={p.id}, created_at={p.created_at}, session_id={p.payment_session_id}, desc={p.description}")
                    # If a payment is matched, save dodo payment_id for idempotency
                    if payments:
                        payment = payments[0]
                        if payment.dodo_payment_id != payment_id:
                            payment.dodo_payment_id = payment_id
                            payment.save(update_fields=["dodo_payment_id"])
                    else:
                        logger.error(f"[DODO WEBHOOK] No matching payment found for unlock")
                        return Response({'error': 'No matching payment found'}, status=status.HTTP_404_NOT_FOUND)

                for p in payments:
                    logger.info(f"[DODO WEBHOOK][DEBUG] Payment: id={p.id}, user={p.user_id}, amount={p.amount}, status={p.status}, description={p.description}, created_at={p.created_at}, updated_at={p.updated_at}")
                payment = payments[0] if payments else None
                if payment and payment.description and 'like_id=' in payment.description:
                    try:
                        like_id = int(payment.description.split('like_id=')[1].split(',')[0])
                    except Exception:
                        like_id = None
                if not like_id:
                    # As last resort, skip unlock logic if like_id is not found
                    logger.error(f"[DODO WEBHOOK] like_id missing for unlock payment with product_id={unlock_product_id}")
                    # Do NOT break XP logic, just skip unlock
                    pass
                else:
                    # Handle likedby unlock payment
                    try:
                        user = CustomUser.objects.get(email=user_email)
                    except CustomUser.DoesNotExist:
                        logger.error(f"[DODO WEBHOOK] User not found with email: {user_email}")
                        return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
                    # Idempotency: check if already unlocked
                    if PaymentUnlock.objects.filter(payment__dodo_payment_id=payment_id).exists():
                        logger.info(f"[DODO WEBHOOK] Unlock payment already processed: {payment_id}")
                        return Response({'message': 'Unlock payment already processed'}, status=status.HTTP_200_OK)
                    # Find the WhoLikedYou row
                    try:
                        who_like = WhoLikedYou.objects.get(id=like_id, liked_user=user)
                    except WhoLikedYou.DoesNotExist:
                        logger.error(f"[DODO WEBHOOK] WhoLikedYou not found for like_id={like_id} and user={user}")
                        return Response({'error': 'Like not found'}, status=status.HTTP_404_NOT_FOUND)
                    target_user = who_like.liker
                    # Mark payment as completed and create unlock
                    with transaction.atomic():
                        payment = None
                        session_id = event_data.get('payment_session_id')
                        if session_id:
                            payments = list(Payment.objects.filter(payment_gateway='dodo', payment_session_id=session_id))
                            if len(payments) > 1:
                                logger.error(f"[DODO WEBHOOK] Multiple Payments found for session_id={session_id}: {[p.id for p in payments]}")
                            payment = payments[0] if payments else None
                        else:
                            # Fallback: match by user, amount (tolerance), status, description, recent window
                            from django.utils import timezone
                            from datetime import timedelta
                            now = timezone.now()
                            tolerance = 2
                            fallback_payments = Payment.objects.filter(
                                payment_gateway='dodo',
                                user=user,
                                status='pending',
                                description__icontains='WhoLikedYou unlock',
                                created_at__gte=now - timedelta(minutes=15),
                                amount__gte=(amount_paid / 100.0) - tolerance,
                                amount__lte=(amount_paid / 100.0) + tolerance,
                            ).order_by('-created_at')
                            logger.info(f"[DODO WEBHOOK][FALLBACK] Fallback payments found (no session_id): count={fallback_payments.count()}")
                            for fp in fallback_payments:
                                logger.info(f"[DODO WEBHOOK][FALLBACK] Candidate: id={fp.id}, created_at={fp.created_at}, session_id={fp.payment_session_id}, desc={fp.description}")
                            payment = fallback_payments.first() if fallback_payments else None
                        if payment:
                            payment.status = 'completed'
                            payment.dodo_payment_id = payment_id
                            # Check if description needs updating with like_id
                            needs_description_update = False
                            if payment.description is None:
                                needs_description_update = True
                            elif like_id and f'like_id={like_id}' not in payment.description:
                                needs_description_update = True
                            if needs_description_update and like_id:
                                payment.description = f'WhoLikedYou unlock,like_id={like_id}'
                            elif needs_description_update and not like_id:
                                payment.description = 'WhoLikedYou unlock'
                            payment.save()
                        else:
                            # Final fallback: never create duplicate dodo_payment_id
                            if Payment.objects.filter(dodo_payment_id=payment_id).exists():
                                logger.error(f"[DODO WEBHOOK] Payment with dodo_payment_id={payment_id} already exists. Skipping creation.")
                                return Response({'error': 'Duplicate payment_id'}, status=status.HTTP_409_CONFLICT)
                            logger.warning(f"[DODO WEBHOOK] No Payment found for session_id={session_id}, creating new Payment!")
                            payment = Payment.objects.create(
                                user=user,
                                # Dodo sends total_amount in paise; store amount in rupees
                                amount=(amount_paid / 100.0) if isinstance(amount_paid, (int, float)) else amount_paid,
                                payment_gateway='dodo',
                                dodo_payment_id=payment_id,
                                status='completed',
                                payment_session_id=session_id,
                                description=f'WhoLikedYou unlock,like_id={like_id}' if like_id else 'WhoLikedYou unlock',
                                currency='INR',
                            )
                        PaymentUnlock.objects.create(user=user, target_user=target_user, payment=payment)
                        who_like.is_revealed = True
                        who_like.revealed_at = who_like.revealed_at or payment.created_at
                        who_like.unlock_method = 'payment'
                        who_like.save()
                        Notification.objects.create(
                            user=user,
                            message=f"You unlocked a like! {target_user.get_full_name() or target_user.username} has been revealed."
                        )
                    # Send FCM push
                    try:
                        if user.fcm_token:
                            send_fcm_push_notification(
                                user.fcm_token,
                                "Like Unlocked!",
                                f"You unlocked a like! {target_user.get_full_name() or target_user.username} has been revealed.",
                                data={"type": "likedby_unlock", "like_id": like_id, "target_user": target_user.id}
                            )
                    except Exception as e:
                        logger.error(f"[DODO WEBHOOK] FCM send error: {e}")
                    return Response({'message': 'Unlock payment processed successfully'}, status=status.HTTP_200_OK)

            # --- XP pack logic below remains unchanged ---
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
                    # Dodo sends total_amount in paise; store amount in rupees
                    amount=(amount_paid / 100.0) if isinstance(amount_paid, (int, float)) else amount_paid,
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
