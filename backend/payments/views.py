import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from users.auth import DualAuthentication
from rest_framework.decorators import api_view, permission_classes
from django.conf import settings
from .utils import create_razorpay_order
from matching.models import Match
from users.utils.xp_config import get_xp_value
from users.models import XPTransaction, CustomUser
from .models import PaymentUnlock, Payment
import requests

import uuid

class DodoPaymentsInitiateView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        import logging
        logger = logging.getLogger("payments")
        user = request.user
        xp_pack_id = request.data.get('xp_pack_id')
        payment_method = request.data.get('payment_method')  # 'upi', 'card', 'wallet', etc.
        upi_id = request.data.get('upi_id')
        logger.info(f"[DodoPaymentsInitiate] User={user.id} ({user.username}), xp_pack_id={xp_pack_id}, payment_method={payment_method}, upi_id={upi_id}")
        if not xp_pack_id or not payment_method:
            logger.error(f"[DodoPaymentsInitiate] Missing xp_pack_id or payment_method: xp_pack_id={xp_pack_id}, payment_method={payment_method}")
            return Response({'error': 'xp_pack_id and payment_method are required.'}, status=400)
        from xp.models import XPPack
        try:
            pack = XPPack.objects.get(pk=xp_pack_id, is_active=True)
        except XPPack.DoesNotExist:
            logger.error(f"[DodoPaymentsInitiate] Invalid or inactive XP pack: {xp_pack_id}")
            return Response({'error': 'Invalid or inactive XP pack.'}, status=400)
        xp = pack.xp_amount
        price = float(pack.price)
        payment_session_id = str(uuid.uuid4())
        payload = {
            "payment_link": True,
            "customer": {
                "email": user.email or f'user{user.id}@example.com',
                "name": user.get_full_name() or user.username,
            },
            "product_cart": [
                {
                    "product_id": pack.dodo_product_id or pack.id,
                    "quantity": 1,
                    "custom_fields": {
                        "xp_amount": xp,
                        "price": price
                    }
                }
            ],
            "billing": {
                "city": "TestCity",
                "country": "IN",
                "state": "TestState",
                "street": "123 Test Street",
                "zipcode": "123456"
            },
            "payment_session_id": payment_session_id
        }
        if payment_method == 'upi':
            if not upi_id:
                return Response({'error': 'upi_id required for UPI payments.'}, status=400)
            payload["upi_id"] = upi_id
        headers = {
            "Authorization": f"Bearer {settings.DODO_API_KEY}",
            "Content-Type": "application/json",
        }
        try:
            logger.info(f"[DodoPaymentsInitiate] Sending payload to Dodo: {payload}")
            dodo_resp = requests.post("https://test.dodopayments.com/payments", json=payload, headers=headers, timeout=15)
            dodo_data = dodo_resp.json()
        except Exception as e:
            logger.error(f"[DodoPaymentsInitiate] Dodo API request error: {e}")
            return Response({'error': 'Failed to connect to payment provider.'}, status=500)
        if dodo_resp.status_code not in (200, 201):
            logger.error(f"[DodoPaymentsInitiate] Dodo API error: status={dodo_resp.status_code}, response={dodo_data}")
            return Response({'error': dodo_data.get('message', 'Dodo API error')}, status=500)
        logger.info(f"[DodoPaymentsInitiate] Payment link generated: {dodo_data.get('payment_link_url') or dodo_data.get('payment_link')}")
        return Response({
            'payment_link': dodo_data.get('payment_link_url') or dodo_data.get('payment_link'),
            'dodo_response': dodo_data,
            'payment_session_id': payment_session_id
        }, status=200)
        import logging
        logger = logging.getLogger("payments")
        user = request.user
        xp_pack_id = request.data.get('xp_pack_id')
        payment_method = request.data.get('payment_method')  # 'upi', 'card', 'wallet', etc.
        upi_id = request.data.get('upi_id')
        logger.info(f"[DodoPaymentsInitiate] User={user.id} ({user.username}), xp_pack_id={xp_pack_id}, payment_method={payment_method}, upi_id={upi_id}")
        # Add more fields as needed for other methods
        if not xp_pack_id or not payment_method:
            logger.error(f"[DodoPaymentsInitiate] Missing xp_pack_id or payment_method: xp_pack_id={xp_pack_id}, payment_method={payment_method}")
            return Response({'error': 'xp_pack_id and payment_method are required.'}, status=400)
        # Fetch XP pack from DB
        from xp.models import XPPack
        try:
            pack = XPPack.objects.get(pk=xp_pack_id, is_active=True)
        except XPPack.DoesNotExist:
            logger.error(f"[DodoPaymentsInitiate] Invalid or inactive XP pack: {xp_pack_id}")
            return Response({'error': 'Invalid or inactive XP pack.'}, status=400)
        xp = pack.xp_amount
        price = float(pack.price)
        payload = {
            "payment_link": True,
            "customer": {
                "email": user.email or f'user{user.id}@example.com',
                "name": user.get_full_name() or user.username,
            },
            "product_cart": [
                {
                    "product_id": "pdt_31lZsWIWZYrYaOPHI1Ub4",  # TODO: Map XP pack to product_id if needed
                    "quantity": 1,
                    "custom_fields": {
                        "xp_amount": xp,
                        "price": price
                    }
                }
            ],
            "billing": {
                "city": "TestCity",
                "country": "IN",
                "state": "TestState",
                "street": "123 Test Street",
                "zipcode": "123456"
            }
        }
        # Add payment method specific fields
        if payment_method == 'upi':
            if not upi_id:
                return Response({'error': 'upi_id required for UPI payments.'}, status=400)
            payload["upi_id"] = upi_id
        # For cards/wallets, Dodo hosted checkout collects details, so no extra fields needed here
        # (Optionally add method-specific logic)
        headers = {
            "Authorization": f"Bearer {settings.DODO_API_KEY}",
            "Content-Type": "application/json",
        }
        try:
            logger.info(f"[DodoPaymentsInitiate] Sending payload to Dodo: {payload}")
            dodo_resp = requests.post("https://test.dodopayments.com/payments", json=payload, headers=headers, timeout=15)
            dodo_data = dodo_resp.json()
        except Exception as e:
            logger.exception(f"[DodoPaymentsInitiate] Exception during Dodo API call: {str(e)}")
            return Response({'error': f'Dodo API error: {str(e)}'}, status=500)
        if dodo_resp.status_code not in (200, 201):
            logger.error(f"[DodoPaymentsInitiate] Dodo API error: status={dodo_resp.status_code}, response={dodo_data}")
            return Response({'error': dodo_data.get('message', 'Dodo API error')}, status=500)
        logger.info(f"[DodoPaymentsInitiate] Payment link generated: {dodo_data.get('payment_link_url') or dodo_data.get('payment_link')}")
        # Return payment link or error
        return Response({
            'payment_link': dodo_data.get('payment_link_url') or dodo_data.get('payment_link'),
            'dodo_response': dodo_data
        }, status=200)


class RazorpayOrderAPIView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        amount = request.data.get('amount')
        if not amount:
            return Response({'error': 'Amount is required.'}, status=400)
        try:
            amount = float(amount)
        except ValueError:
            return Response({'error': 'Invalid amount.'}, status=400)
        order = create_razorpay_order(user, amount)
        if not order:
            return Response({'error': 'Failed to create Razorpay order.'}, status=500)
        return Response({
            'order_id': order['order_id'],
            'amount': amount,
            'currency': order['currency'],
            'status': order['status'],
            'user': {
                'id': user.id,
                'username': user.username,
            },
            'razorpay_key': settings.RAZORPAY_API_KEY
        }, status=200)





class PaymentSuccessView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        target_user_id = request.data.get('target_user_id')
        if not target_user_id:
            return Response({'error': 'target_user_id is required.'}, status=400)
        try:
            target_user_id = int(target_user_id)
        except ValueError:
            return Response({'error': 'Invalid target_user_id.'}, status=400)
        
        # Confirm a Match exists
        try:
            user_ids = sorted([user.id, target_user_id])
            match = Match.objects.get(user1_id=user_ids[0], user2_id=user_ids[1])
        except Match.DoesNotExist:
            return Response({'error': 'No match found between users.'}, status=404)

        # Unlock match
        match.is_unlocked = True
        match.save()

        # ✅ Log this unlock in PaymentUnlock table
        PaymentUnlock.objects.get_or_create(user=user, target_user_id=target_user_id)
        
        # Send real-time notification to target user about payment unlock
        from notifications.utils import send_realtime_notification
        try:
            target_user = CustomUser.objects.get(id=target_user_id)
            send_realtime_notification(target_user, f"💰 {user.username} unlocked your chat with payment!")
        except CustomUser.DoesNotExist:
            pass  # Invalid target, silently ignore

        return Response({'message': 'Full access unlocked.'}, status=200)











class BuyXPView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        amount = request.data.get('amount')
        if amount not in [50, 100, 199, '50', '100', '199']:
            return Response({'error': 'Amount must be 50, 100, or 199.'}, status=400)
        amount = str(amount)
        xp_key = f'price_{amount}rs'
        xp_received = get_xp_value(xp_key)
        if xp_received is None:
            return Response({'error': f'XP config for {xp_key} not found.'}, status=500)
        user.xp += int(xp_received)
        user.save()
        XPTransaction.objects.create(user=user, xp_amount=int(xp_received), reason=f'Bought XP for Rs. {amount}')
        return Response({'message': 'XP added', 'xp_received': int(xp_received)}, status=200) 


class PaymentHistoryView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        
        # Get payment history from Payment model
        payments = Payment.objects.filter(user=user).order_by('-created_at')
        
        # Get XP transaction history
        xp_transactions = XPTransaction.objects.filter(user=user).order_by('-timestamp')
        
        payment_history = []
        
        # Add regular payments
        for payment in payments:
            # Distinguish unlock payments
            if payment.description and 'WhoLikedYou unlock' in payment.description:
                unlock_info = payment.description
                like_id = None
                if 'like_id=' in unlock_info:
                    try:
                        like_id = unlock_info.split('like_id=')[1].split(',')[0]
                    except Exception:
                        like_id = None
                # Find PaymentUnlock for this payment
                unlocked_user_name = None
                unlocked_user_photo = None
                if like_id:
                    unlock_obj = PaymentUnlock.objects.filter(payment=payment).first()
                    if unlock_obj:
                        unlocked_user_name = unlock_obj.target_user.get_full_name() or unlock_obj.target_user.username
                        try:
                            unlocked_user_photo = unlock_obj.target_user.profile_photo.url if unlock_obj.target_user.profile_photo else None
                        except Exception:
                            unlocked_user_photo = None
                payment_history.append({
                    'id': payment.id,
                    'type': 'unlock_payment',
                    'amount': payment.amount,
                    'currency': payment.currency,
                    'status': payment.status,
                    'unlocked_user_name': unlocked_user_name,
                    'unlocked_user_photo': unlocked_user_photo,
                    'timestamp': payment.created_at.isoformat(),
                    'formatted_date': payment.created_at.strftime('%b %d, %Y'),
                    'formatted_time': payment.created_at.strftime('%I:%M %p'),
                })
            else:
                payment_history.append({
                    'id': payment.id,
                    'type': 'payment',
                    'amount': payment.amount,
                    'currency': payment.currency,
                    'status': payment.status,
                    'description': payment.description or 'Payment',
                    'timestamp': payment.created_at.isoformat(),
                    'formatted_date': payment.created_at.strftime('%b %d, %Y'),
                    'formatted_time': payment.created_at.strftime('%I:%M %p'),
                })
        
        # Add XP transactions
        for xp_tx in xp_transactions:
            payment_history.append({
                'id': f'xp_{xp_tx.id}',
                'type': 'xp_transaction',
                'amount': xp_tx.xp_amount,
                'currency': 'XP',
                'status': 'completed',
                'description': xp_tx.reason,
                'timestamp': xp_tx.timestamp.isoformat(),
                'formatted_date': xp_tx.timestamp.strftime('%b %d, %Y'),
                'formatted_time': xp_tx.timestamp.strftime('%I:%M %p'),
            })
        
        # Sort by timestamp (most recent first)
        payment_history.sort(key=lambda x: x['timestamp'], reverse=True)
        
        return Response({
            'history': payment_history,
            'total_payments': len([h for h in payment_history if h['type'] == 'payment']),
            'total_xp_transactions': len([h for h in payment_history if h['type'] == 'xp_transaction']),
        }, status=status.HTTP_200_OK) 