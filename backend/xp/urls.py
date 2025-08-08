from django.urls import path
from .views import XPPackListView

urlpatterns = [
    path('packs/', XPPackListView.as_view(), name='xp-pack-list'),
]
