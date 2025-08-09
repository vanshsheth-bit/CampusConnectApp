from rest_framework.views import APIView
from rest_framework.response import Response
from .models_unlock_config import UnlockConfig

class UnlockPriceView(APIView):
    def get(self, request):
        try:
            config = UnlockConfig.objects.get(name='likedby_unlock_dodo_product_id')
            return Response({
                'amount': float(config.amount)
            })
        except UnlockConfig.DoesNotExist:
            return Response({'error': 'Unlock config not found'}, status=404)
