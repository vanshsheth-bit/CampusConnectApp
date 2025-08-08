from rest_framework.views import APIView
from rest_framework.response import Response
from .models import XPPack

class XPPackListView(APIView):
    """
    Returns all active XP packs ordered by display_order, then xp_amount.
    """
    def get(self, request):
        packs = XPPack.objects.filter(is_active=True).order_by('display_order', 'xp_amount')
        data = [
            {
                'id': pack.id,
                'xp_amount': pack.xp_amount,
                'price': float(pack.price),
                'display_order': pack.display_order,
            }
            for pack in packs
        ]
        return Response({'xp_packs': data})
