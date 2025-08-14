from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import TokenAuthentication
from users.auth import DualAuthentication
from .models import PaymentUnlock, Payment
from .models_unlock_config import UnlockConfig
from users.models import CustomUser
import requests
import uuid
from django.conf import settings

class LikedByUnlockPaymentView(APIView):
    authentication_classes = [DualAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        like_id = request.data.get('like_id')
        if not like_id:
            return Response({'error': 'like_id is required.'}, status=400)

        # Get Dodo product id from UnlockConfig
        try:
            config = UnlockConfig.objects.get(name='likedby_unlock_dodo_product_id')
            dodo_product_id = config.value
        except UnlockConfig.DoesNotExist:
            return Response({'error': 'Unlock product ID not configured.'}, status=500)

        unlock_amount = config.amount
        payment_session_id = str(uuid.uuid4())
        payload = {
            "payment_link": True,
            "customer": {
                "email": user.email or f'user{user.id}@example.com',
                "name": user.get_full_name() or user.username,
            },
            "product_cart": [
                {
                    "product_id": dodo_product_id,
                    "quantity": 1,
                    "custom_fields": {
                        "like_id": like_id,
                        "payment_session_id": payment_session_id
                    },
                    "price": float(unlock_amount)
                }
            ],
            "billing": {
                "city": "TestCity",
                "country": "IN",
                "state": "TestState",
                "street": "123 Test Street",
                "zipcode": "123456"
            },
                    }
        headers = {
            "Authorization": f"Bearer {settings.DODO_API_KEY}",
            "Content-Type": "application/json",
        }
        try:
            # 1. Create Payment FIRST, then call Dodo API
            payment = Payment.objects.create(
                user=user,
                amount=unlock_amount,  # Will be updated after Dodo API call
                currency='INR',
                payment_gateway='dodo',
                payment_session_id=payment_session_id,
                description=f'WhoLikedYou unlock,like_id={like_id}',
                status='pending',
            )
            import logging
            logger = logging.getLogger("payments")
            logger.info(f"[UNLOCK INITIATE] Created Payment: id={payment.id}, user={user.id}, session_id={payment_session_id}, like_id={like_id}")
            logger.info(f"[UNLOCK INITIATE] Payment count for session: {Payment.objects.filter(payment_session_id=payment_session_id).count()}")
            # 2. Then call Dodo API to get payment_url
            dodo_resp = requests.post("https://test.dodopayments.com/payments", json=payload, headers=headers, timeout=15)
            dodo_data = dodo_resp.json()
            # Patch: update Payment.amount to match actual Dodo charged amount
            actual_amount = None
            if 'settlement_amount' in dodo_data:
                actual_amount = float(dodo_data['settlement_amount']) / 100.0
            elif 'total_amount' in dodo_data:
                actual_amount = float(dodo_data['total_amount']) / 100.0
            if actual_amount:
                payment.amount = actual_amount
                payment.save(update_fields=["amount"])
                logger.info(f"[UNLOCK INITIATE] Updated Payment.id={payment.id} amount: config={unlock_amount} dodo_actual={actual_amount}")
            payment_url = dodo_data.get("payment_url") or dodo_data.get("payment_link") or dodo_data.get("payment_link_url")
            if not payment_url:
                return Response({'error': 'Failed to get payment link from Dodo.'}, status=500)
            return Response({'payment_url': payment_url, 'payment_session_id': payment_session_id, 'amount': float(actual_amount) if actual_amount else float(unlock_amount)})
        except Exception as e:
            return Response({'error': str(e)}, status=500)
