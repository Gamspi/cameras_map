import logging
from functools import lru_cache
from uuid import UUID

import redis
from redis.exceptions import RedisError

from core.cache.cache_keys import user_video_lock_key
from core.config import settings

logger = logging.getLogger("tasks.resources")

RELEASE_LOCK_SCRIPT = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""

EXTEND_LOCK_SCRIPT = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("expire", KEYS[1], ARGV[2])
else
    return 0
end
"""


@lru_cache(maxsize=1)
def get_sync_redis() -> redis.Redis:
    """Return a cached synchronous Redis client for Celery tasks."""
    return redis.from_url(settings.REDIS_URL, decode_responses=True)


def acquire_user_video_lock(
    redis_client: redis.Redis,
    author_id: str | UUID,
    token: str,
    ttl_sec: int = 600,
) -> bool:
    """Atomically acquire the per-author FIFO video processing lock."""
    key = user_video_lock_key(author_id)
    try:
        return bool(redis_client.set(key, token, ex=ttl_sec, nx=True))
    except RedisError as exc:
        logger.warning("Failed to acquire lock %s: %s", key, exc)
        return False


def release_user_video_lock(
    redis_client: redis.Redis,
    author_id: str | UUID,
    token: str,
) -> bool:
    """Compare-and-delete release so only the lock owner can unlock."""
    key = user_video_lock_key(author_id)
    try:
        return bool(redis_client.eval(RELEASE_LOCK_SCRIPT, 1, key, token))
    except RedisError as exc:
        logger.warning("Failed to release lock %s: %s", key, exc)
        return False


def extend_user_video_lock(
    redis_client: redis.Redis,
    author_id: str | UUID,
    token: str,
    ttl_sec: int = 600,
) -> bool:
    """Compare-and-expire renewal so only the lock owner can extend TTL."""
    key = user_video_lock_key(author_id)
    try:
        return bool(redis_client.eval(EXTEND_LOCK_SCRIPT, 1, key, token, ttl_sec))
    except RedisError as exc:
        logger.warning("Failed to extend lock %s: %s", key, exc)
        return False
