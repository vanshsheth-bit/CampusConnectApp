from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from .models import Payment
import logging

logger = logging.getLogger(__name__)

class PaymentStatusView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        payment_session_id = request.query_params.get('payment_session_id')
        
        # Log the request for debugging
        logger.info(f"[PaymentStatusView] Checking payment status for user={user.id}, payment_session_id={payment_session_id}")
        
        # IMPORTANT: Only return a payment if it matches the specific payment_session_id
        # This prevents showing success for any previous completed payment
        if payment_session_id:
            latest_paid = Payment.objects.filter(
                user=user, 
                status='completed', 
                payment_session_id=payment_session_id
            ).order_by('-created_at').first()
            
            if latest_paid:
                logger.info(f"[PaymentStatusView] Found completed payment for session {payment_session_id}: payment_id={latest_paid.id}")
                return Response({
                    'latest_paid_xp_purchase': {
                        'amount': float(latest_paid.amount),
                        'created_at': latest_paid.created_at,
                        'id': latest_paid.id,
                        'xp_amount': int(latest_paid.description.split('XP')[0].strip()) if latest_paid.description and 'XP' in latest_paid.description else 0
                    }
                })
            else:
                logger.info(f"[PaymentStatusView] No completed payment found for session {payment_session_id}")
        else:
            logger.warning(f"[PaymentStatusView] No payment_session_id provided, skipping payment check")
            
        return Response({'latest_paid_xp_purchase': None})
