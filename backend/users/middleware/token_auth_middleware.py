from urllib.parse import parse_qs
import logging
from django.contrib.auth.models import AnonymousUser
from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from rest_framework.authtoken.models import Token
from rest_framework_simplejwt.authentication import JWTAuthentication


class TokenAuthMiddleware(BaseMiddleware):
    """
    Dual auth (JWT access or DRF token) for Django Channels WebSocket connections.
    Accepts either of the following query params:
      - access=<JWT access token>
      - token=<DRF token>
    Preference order: access (JWT) first, then token (legacy).
    """

    async def __call__(self, scope, receive, send):
        # Parse query string to get credentials
        query_string = scope.get('query_string', b'').decode()
        query_params = parse_qs(query_string)

        access_list = query_params.get('access')
        token_list = query_params.get('token')

        user = None
        # Try JWT access token first
        if access_list and len(access_list) > 0:
            raw_token = access_list[0]
            user = await self.get_user_from_jwt(raw_token)
            logging.getLogger(__name__).debug('[WSAuth] Tried JWT access token; authenticated=%s', not getattr(user, 'is_anonymous', True))

        # Fallback to legacy DRF token
        if (user is None or getattr(user, 'is_anonymous', True)) and token_list and len(token_list) > 0:
            token_key = token_list[0]
            user = await self.get_user_from_token(token_key)
            logging.getLogger(__name__).debug('[WSAuth] Tried DRF token fallback; authenticated=%s', not getattr(user, 'is_anonymous', True))

        scope['user'] = user if user is not None else AnonymousUser()
        if not getattr(scope['user'], 'is_anonymous', True):
            logging.getLogger(__name__).debug('[WSAuth] Scope user set: id=%s', getattr(scope['user'], 'id', None))
        else:
            logging.getLogger(__name__).debug('[WSAuth] Anonymous user for WebSocket connection')
        return await super().__call__(scope, receive, send)

    @database_sync_to_async
    def get_user_from_token(self, token_key):
        try:
            token = Token.objects.select_related('user').get(key=token_key)
            return token.user
        except Token.DoesNotExist:
            return AnonymousUser()
        except Exception:
            return AnonymousUser()

    @database_sync_to_async
    def get_user_from_jwt(self, raw_token):
        try:
            authenticator = JWTAuthentication()
            validated = authenticator.get_validated_token(raw_token)
            user = authenticator.get_user(validated)
            return user
        except Exception:
            # Invalid/expired token or user not found
            return AnonymousUser()