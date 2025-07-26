from urllib.parse import parse_qs
from rest_framework.authtoken.models import Token
from django.contrib.auth.models import AnonymousUser
from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware

class TokenAuthMiddleware(BaseMiddleware):
    """
    Token authorization middleware for Django Channels WebSocket connections.
    Compatible with modern Django Channels versions.
    """
    
    async def __call__(self, scope, receive, send):
        # Parse query string to get token
        query_string = scope.get('query_string', b'').decode()
        query_params = parse_qs(query_string)
        token_key = query_params.get('token')

        if token_key and len(token_key) > 0:
            # Get user from token
            user = await self.get_user(token_key[0])
            scope['user'] = user
        else:
            # No token provided, use anonymous user
            scope['user'] = AnonymousUser()

        return await super().__call__(scope, receive, send)

    @database_sync_to_async
    def get_user(self, token_key):
        """
        Get user from token key.
        Returns AnonymousUser if token doesn't exist or is invalid.
        """
        try:
            token = Token.objects.select_related('user').get(key=token_key)
            return token.user
        except Token.DoesNotExist:
            return AnonymousUser()
        except Exception:
            # Handle any other exceptions gracefully
            return AnonymousUser()