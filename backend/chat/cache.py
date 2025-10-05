import json
import logging
from typing import List, Optional
from django.conf import settings
from asgiref.sync import sync_to_async

logger = logging.getLogger(__name__)

try:
    import redis  # type: ignore
except Exception:  # pragma: no cover
    redis = None

_redis_client = None


def _get_client():
    global _redis_client
    if _redis_client is not None:
        return _redis_client
    url = getattr(settings, 'REDIS_URL', None)
    if not url or not redis:
        logger.warning('[chat.cache] Redis not configured; cache disabled')
        return None
    try:
        _redis_client = redis.from_url(url, decode_responses=True)  # store strings
        # quick ping to validate
        _redis_client.ping()
        return _redis_client
    except Exception as e:  # pragma: no cover
        logger.warning('[chat.cache] Failed to init Redis client: %s', e)
        return None


def cache_key_for_chat(match_id: int) -> str:
    return f'chat_cache:{match_id}'


def push_message_to_cache(match_id: int, message: dict, max_items: int = 100):
    """Synchronous push (legacy). Uses a pipeline to minimize round-trips."""
    client = _get_client()
    if not client:
        return
    try:
        key = cache_key_for_chat(match_id)
        pipe = client.pipeline()
        pipe.lpush(key, json.dumps(message))
        pipe.ltrim(key, 0, max_items - 1)
        pipe.execute()
    except Exception as e:
        logger.warning('[chat.cache] push_message_to_cache failed: %s', e)


# --- Async wrappers to avoid blocking event loop ---
@sync_to_async
def _push_message_to_cache_sync(match_id: int, message: dict, max_items: int = 100):
    push_message_to_cache(match_id, message, max_items)


async def push_message_to_cache_async(match_id: int, message: dict, max_items: int = 100):
    """Async, non-blocking cache push using thread offloading."""
    try:
        await _push_message_to_cache_sync(match_id, message, max_items)
    except Exception as e:  # pragma: no cover
        logger.warning('[chat.cache] push_message_to_cache_async failed: %s', e)


def get_last_messages(match_id: int, limit: int = 100) -> Optional[List[dict]]:
    client = _get_client()
    if not client:
        return None
    try:
        key = cache_key_for_chat(match_id)
        raw = client.lrange(key, 0, limit - 1)
        if not raw:
            return []
        # reverse to chronological (oldest first)
        items = [json.loads(s) for s in reversed(raw)]
        return items
    except Exception as e:
        logger.warning('[chat.cache] get_last_messages failed: %s', e)
        return None


def prime_cache(match_id: int, messages: List[dict], max_items: int = 100):
    client = _get_client()
    if not client:
        return
    try:
        key = cache_key_for_chat(match_id)
        pipe = client.pipeline()
        pipe.delete(key)
        # store newest first for fast lrange
        for m in reversed(messages[-max_items:]):
            pipe.lpush(key, json.dumps(m))
        pipe.ltrim(key, 0, max_items - 1)
        pipe.execute()
    except Exception as e:
        logger.warning('[chat.cache] prime_cache failed: %s', e)


def invalidate_cache(match_id: int):
    client = _get_client()
    if not client:
        return
    try:
        client.delete(cache_key_for_chat(match_id))
    except Exception as e:
        logger.warning('[chat.cache] invalidate_cache failed: %s', e)


# --- Unread counters ---
# We store unread counts per user in a Redis hash: unread:{user_id}
# Field is match_id, value is integer count.

def _unread_key(user_id: int) -> str:
    return f'unread:{user_id}'

def increment_unread(user_id: int, match_id: int, amount: int = 1):
    client = _get_client()
    if not client:
        return
    try:
        client.hincrby(_unread_key(user_id), str(match_id), amount)
    except Exception as e:
        logger.warning('[chat.cache] increment_unread failed: %s', e)

def clear_unread(user_id: int, match_id: int):
    client = _get_client()
    if not client:
        return
    try:
        client.hdel(_unread_key(user_id), str(match_id))
    except Exception as e:
        logger.warning('[chat.cache] clear_unread failed: %s', e)

def get_unread(user_id: int, match_id: int) -> int:
    client = _get_client()
    if not client:
        return 0
    try:
        val = client.hget(_unread_key(user_id), str(match_id))
        return int(val or 0)
    except Exception:
        return 0

def get_all_unread(user_id: int) -> dict:
    client = _get_client()
    if not client:
        return {}
    try:
        data = client.hgetall(_unread_key(user_id)) or {}
        # convert values to int
        return {int(k): int(v) for k, v in data.items() if k is not None and v is not None}
    except Exception:
        return {}
