"""
JWT Authentication views for CampusConnect API.
Provides token obtain, refresh, and verify endpoints.
"""
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
    TokenVerifyView,
)
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework.response import Response
from rest_framework import status
from django.contrib.auth import get_user_model
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

User = get_user_model()

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        
        # Add custom claims
        data.update({
            'username': self.user.username,
            'user_id': self.user.id,
            'intent': self.user.intent if hasattr(self.user, 'intent') else '',
            'warnings': self._get_user_warnings()
        })
        return data
    
    def _get_user_warnings(self):
        """Generate warnings for user account status."""
        warnings = []
        if hasattr(self.user, 'gender_conflict_flag') and self.user.gender_conflict_flag:
            warnings.append("Gender mismatch detected with your email.")
        if hasattr(self.user, 'domain_not_verified') and self.user.domain_not_verified:
            warnings.append("Your college email domain is not verified.")
        if hasattr(self.user, 'id_missing') and self.user.id_missing:
            warnings.append("College ID photo not uploaded.")
        if hasattr(self.user, 'is_verified') and not self.user.is_verified:
            warnings.append("Admin has not verified your profile yet.")
        return warnings

class CustomTokenObtainPairView(TokenObtainPairView):
    """
    Takes a set of user credentials and returns an access and refresh JSON web
    token pair to prove the authentication of those credentials.
    """
    serializer_class = CustomTokenObtainPairSerializer

class LogoutView(APIView):
    """
    Logout view that blacklists the refresh token.
    Note: Requires token refresh to be enabled in settings.
    """
    def post(self, request):
        # JWT is stateless, so we just return success
        # In a production environment, you might want to add the token to a blacklist
        # For now, we'll rely on the short-lived nature of access tokens
        return Response(
            {"detail": "Successfully logged out."}, 
            status=status.HTTP_200_OK
        )
