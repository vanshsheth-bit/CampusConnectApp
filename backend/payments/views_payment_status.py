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
        # Get latest paid XP purchase (Dodo)
        # Filter for latest paid XP purchase (Dodo or any XP payment)
latest_paid = Payment.objects.filter(user=user, status='paid').order_by('-created_at').first()
        if latest_paid:
            return Response({
                'latest_paid_xp_purchase': {
                    'amount': float(latest_paid.amount),
                    'created_at': latest_paid.created_at,
                    'id': latest_paid.id,
                }
            })
        return Response({'latest_paid_xp_purchase': None})
