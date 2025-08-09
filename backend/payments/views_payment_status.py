from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from .models import Payment

class PaymentStatusView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        payment_session_id = request.query_params.get('payment_session_id')
        if payment_session_id:
            latest_paid = Payment.objects.filter(user=user, status='completed', payment_session_id=payment_session_id).order_by('-created_at').first()
        else:
            latest_paid = Payment.objects.filter(user=user, status='completed').order_by('-created_at').first()
        if latest_paid:
            return Response({
                'latest_paid_xp_purchase': {
                    'amount': float(latest_paid.amount),
                    'created_at': latest_paid.created_at,
                    'id': latest_paid.id,
                }
            })
        return Response({'latest_paid_xp_purchase': None})
