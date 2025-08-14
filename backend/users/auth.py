from typing import Optional, Tuple

from django.contrib.auth.models import AbstractBaseUser
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.request import Request

from rest_framework.authentication import TokenAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication


class DualAuthentication(BaseAuthentication):
    """
    Try JWT (Bearer) first, then DRF TokenAuthentication.
    This lets existing clients using `Authorization: Token <key>` keep working,
    while new clients can use `Authorization: Bearer <access>`.
    """

    www_authenticate_realm = 'api'

    def __init__(self):
        self.jwt_auth = JWTAuthentication()
        self.token_auth = TokenAuthentication()

    def authenticate(self, request: Request) -> Optional[Tuple[AbstractBaseUser, None]]:
        auth = get_authorization_header(request).split()
        if not auth:
            return None

        scheme = auth[0].lower()

        # Prefer JWT when header starts with Bearer
        if scheme == b"bearer":
            try:
                return self.jwt_auth.authenticate(request)
            except AuthenticationFailed:
                # fall through to Token auth if JWT fails
                pass

        # Support classic DRF Token scheme
        if scheme == b"token":
            return self.token_auth.authenticate(request)

        # If unknown scheme, try JWT first then Token as a best effort
        try:
            user_token = self.jwt_auth.authenticate(request)
            if user_token is not None:
                return user_token
        except AuthenticationFailed:
            pass

        return self.token_auth.authenticate(request)

    def authenticate_header(self, request: Request) -> str:
        # Advertise both options
        return 'Bearer realm="%s", Token realm="%s"' % (self.www_authenticate_realm, self.www_authenticate_realm)
