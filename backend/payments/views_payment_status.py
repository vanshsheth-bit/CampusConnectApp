from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from users.auth import DualAuthentication
from .models import Payment, PaymentUnlock
import logging

logger = logging.getLogger(__name__)

class PaymentStatusView(APIView):
    authentication_classes = [DualAuthentication]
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
                
                # Determine if this is an XP purchase or a WhoLikedYou unlock
                is_who_liked_you_unlock = 'WhoLikedYou unlock' in latest_paid.description if latest_paid.description else False
                
                # Extract like_id if this is a WhoLikedYou unlock
                like_id = None
                if is_who_liked_you_unlock and latest_paid.description and 'like_id=' in latest_paid.description:
                    try:
                        like_id = int(latest_paid.description.split('like_id=')[1].split(',')[0])
                    except Exception:
                        pass
                
                # Prepare response based on payment type
                if is_who_liked_you_unlock:
                    return Response({
                        'status': 'completed',
                        'payment_type': 'who_liked_you_unlock',
                        'payment_details': {
                            'amount': float(latest_paid.amount),
                            'created_at': latest_paid.created_at,
                            'id': latest_paid.id,
                            'like_id': like_id
                        }
                    })
                else:
                    # Handle XP purchase as before
                    return Response({
                        'status': 'completed',
                        'payment_type': 'xp_purchase',
                        'latest_paid_xp_purchase': {
                            'amount': float(latest_paid.amount),
                            'created_at': latest_paid.created_at,
                            'id': latest_paid.id,
                            'xp_amount': int(latest_paid.description.split('XP')[0].strip()) if latest_paid.description and 'XP' in latest_paid.description else 0
                        }
                    })
            else:
                logger.info(f"[PaymentStatusView] No completed payment found for session {payment_session_id}")
                return Response({'status': 'pending'})
        else:
            logger.warning(f"[PaymentStatusView] No payment_session_id provided, skipping payment check")
            
        return Response({'status': 'unknown'})
