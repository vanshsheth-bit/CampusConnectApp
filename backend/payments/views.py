import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from rest_framework.decorators import api_view, permission_classes
from django.conf import settings
from .utils import create_razorpay_order, create_cashfree_order, verify_cashfree_payment
from matching.models import Match
from users.utils.xp_config import get_xp_value
from users.models import XPTransaction
from .models import PaymentUnlock, Payment
import requests


class RazorpayOrderAPIView(APIView):
    authentication_classes = [TokenAuthentication]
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


class CashfreeOrderAPIView(APIView):
    authentication_classes = [TokenAuthentication]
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
        
        # Debug: Check if settings are loaded
        logging.info(f"CASHFREE_APP_ID: {getattr(settings, 'CASHFREE_APP_ID', 'NOT_FOUND')}")
        
        order = create_cashfree_order(user, amount)
        if not order:
            return Response({'error': 'Failed to create Cashfree order.'}, status=500)
        
        try:
            response_data = {
                'order_id': order['order_id'],
                'amount': amount,
                'currency': order['currency'],
                'status': order['status'],
                'payment_session_id': order['payment_session_id'],
                'cashfree_app_id': settings.CASHFREE_APP_ID,
                'user': {
                    'id': user.id,
                    'username': user.username,
                },
                'payments_url': order.get('payments_url'),
                'checkout_url': order.get('checkout_url'),
            }
            logging.info(f"Returning Cashfree order response: {response_data}")
            return Response(response_data, status=200)
        except Exception as e:
            logging.error(f"Error creating response: {e}")
            return Response({'error': f'Error creating response: {str(e)}'}, status=500)


class PaymentSuccessView(APIView):
    authentication_classes = [TokenAuthentication]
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
        from users.models import CustomUser
        try:
            target_user = CustomUser.objects.get(id=target_user_id)
            send_realtime_notification(target_user, f"💰 {user.username} unlocked your chat with payment!")
        except CustomUser.DoesNotExist:
            pass  # Invalid target, silently ignore

        return Response({'message': 'Full access unlocked.'}, status=200)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def cashfree_payment_callback(request):
    """Handle Cashfree payment callback"""
    try:
        order_id = request.data.get('order_id')
        payment_status = request.data.get('payment_status')
        
        if not order_id:
            return Response({'error': 'Order ID is required.'}, status=400)
        
        # Get payment record
        try:
            payment = Payment.objects.get(cashfree_order_id=order_id)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment not found.'}, status=404)
        
        # Verify payment with Cashfree
        if verify_cashfree_payment(order_id):
            payment.status = 'completed'
            payment.cashfree_payment_id = request.data.get('payment_id', '')
            payment.save()
            
            return Response({
                'success': True,
                'message': 'Payment verified successfully.',
                'order_id': order_id
            }, status=200)
        else:
            payment.status = 'failed'
            payment.save()
            
            return Response({
                'success': False,
                'message': 'Payment verification failed.',
                'order_id': order_id
            }, status=400)
            
    except Exception as e:
        return Response({'error': str(e)}, status=500)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def cashfree_redirect(request):
    """Redirect to Cashfree payment page"""
    try:
        order_id = request.GET.get('order_id')
        if not order_id:
            return Response({'error': 'Order ID is required.'}, status=400)
        
        # Get payment record
        try:
            payment = Payment.objects.get(cashfree_order_id=order_id, user=request.user)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment not found.'}, status=404)
        
        # Get payment session ID from Cashfree
        headers = {
            'x-client-id': settings.CASHFREE_APP_ID,
            'x-client-secret': settings.CASHFREE_SECRET_KEY,
            'x-api-version': '2022-09-01'
        }
        
        response = requests.get(
            f"{settings.CASHFREE_API_URL}/orders/{order_id}",
            headers=headers
        )
        
        if response.status_code == 200:
            data = response.json()
            payment_session_id = data.get('payment_session_id')
            
            if payment_session_id:
                # Redirect to Cashfree payment page
                redirect_url = f"https://sandbox.cashfree.com/pg/view/{payment_session_id}"
                return Response({'redirect_url': redirect_url}, status=200)
            else:
                return Response({'error': 'Payment session not found.'}, status=404)
        else:
            return Response({'error': 'Failed to get payment session.'}, status=500)
            
    except Exception as e:
        logging.error(f"Cashfree redirect error: {e}")
        return Response({'error': str(e)}, status=500)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def cashfree_payment_redirect(request):
    """Get a proper Cashfree payment URL with authentication"""
    try:
        order_id = request.GET.get('order_id')
        if not order_id:
            return Response({'error': 'Order ID is required.'}, status=400)
        
        # Get payment record
        try:
            payment = Payment.objects.get(cashfree_order_id=order_id, user=request.user)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment not found.'}, status=404)
        
        # Get fresh payment session from Cashfree
        headers = {
            'x-client-id': settings.CASHFREE_APP_ID,
            'x-client-secret': settings.CASHFREE_SECRET_KEY,
            'x-api-version': '2022-09-01'
        }
        
        response = requests.get(
            f"{settings.CASHFREE_API_URL}/orders/{order_id}",
            headers=headers
        )
        
        if response.status_code == 200:
            data = response.json()
            payment_session_id = data.get('payment_session_id')
            
            if payment_session_id:
                # Create a proper payment URL with session token
                payment_url = f"https://sandbox.cashfree.com/pg/view/{payment_session_id}"
                return Response({
                    'success': True,
                    'payment_url': payment_url,
                    'order_id': order_id
                }, status=200)
            else:
                return Response({'error': 'Payment session not found.'}, status=404)
        else:
            logging.error(f"Failed to get payment session: {response.text}")
            return Response({'error': 'Failed to get payment session.'}, status=500)
            
    except Exception as e:
        logging.error(f"Payment redirect error: {e}")
        return Response({'error': str(e)}, status=500)


class BuyXPView(APIView):
    authentication_classes = [TokenAuthentication]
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