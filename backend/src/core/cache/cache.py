import hashlib
import json
import logging
from functools import lru_cache
from typing import Any

import redis.asyncio as aioredis
from redis.asyncio.client import PubSub
from redis.exceptions import RedisError, ResponseError

from core.config import settings

logger = logging.getLogger("cache.redis")

_RELEASE_LOCK_SCRIPT = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""

_EXTEND_LOCK_SCRIPT = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("expire", KEYS[1], ARGV[2])
else
    return 0
end
"""


class RedisCache:
    """Async Redis wrapper providing key/value, hash, lock, and pub/sub helpers."""

    def __init__(self, url: str):
        self._redis = aioredis.from_url(url, decode_responses=True)

    @property
    def client(self) -> aioredis.Redis:
        return self._redis

    async def ping(self) -> bool:
        return bool(await self._redis.ping())

    async def get[T](self, key: str) -> T | None:
        try:
            raw = await self._redis.get(key)
            if raw is None:
                return None
            return json.loads(raw)
        except (RedisError, json.JSONDecodeError) as exc:
            logger.warning("cache get failed for %s: %s", key, exc)
            return None

    async def get_del[T](self, key: str) -> T | None:
        """Atomically fetch and delete a JSON-serialized key, with fallback for older Redis."""
        try:
            try:
                raw = await self._redis.getdel(key)
            except (AttributeError, ResponseError):
                raw = await self._redis.get(key)
                if raw is not None:
                    await self._redis.delete(key)
            if raw is None:
                return None
            return json.loads(raw)
        except (RedisError, json.JSONDecodeError) as exc:
            logger.warning("cache get_del failed for %s: %s", key, exc)
            return None

    async def get_raw(self, key: str) -> str | None:
        try:
            return await self._redis.get(key)
        except RedisError as exc:
            logger.warning("cache get_raw failed for %s: %s", key, exc)
            return None

    async def set[T](self, key: str, value: T, ttl: int | None = None) -> None:
        try:
            payload = (
                value.model_dump(mode="json") if hasattr(value, "model_dump") else value
            )
            serialized = json.dumps(payload, default=str)
            if ttl is not None:
                await self._redis.setex(key, ttl, serialized)
            else:
                await self._redis.set(key, serialized)
        except (RedisError, TypeError) as exc:
            logger.warning("cache set failed for %s: %s", key, exc)

    async def set_raw(self, key: str, value: str, ttl: int | None = None) -> None:
        try:
            if ttl is not None:
                await self._redis.setex(key, ttl, value)
            else:
                await self._redis.set(key, value)
        except RedisError as exc:
            logger.warning("cache set_raw failed for %s: %s", key, exc)

    async def set_nx_ex(self, key: str, value: str, ttl: int) -> bool:
        """Atomically set key to value with expiration only if it does not exist."""
        try:
            return bool(await self._redis.set(key, value, ex=ttl, nx=True))
        except RedisError as exc:
            logger.warning("cache set_nx_ex failed for %s: %s", key, exc)
            return False

    async def release_lock(self, key: str, token: str) -> bool:
        """Compare-and-delete lock release so only the lock owner can unlock."""
        try:
            result = await self._redis.eval(_RELEASE_LOCK_SCRIPT, 1, key, token)
            return bool(result)
        except RedisError as exc:
            logger.warning("cache release_lock failed for %s: %s", key, exc)
            return False

    async def extend_lock(self, key: str, token: str, ttl: int) -> bool:
        """Compare-and-expire lock extension so only the lock owner can renew TTL."""
        try:
            result = await self._redis.eval(_EXTEND_LOCK_SCRIPT, 1, key, token, ttl)
            return bool(result)
        except RedisError as exc:
            logger.warning("cache extend_lock failed for %s: %s", key, exc)
            return False

    async def exists(self, key: str) -> bool:
        try:
            return bool(await self._redis.exists(key))
        except RedisError as exc:
            logger.warning("cache exists failed for %s: %s", key, exc)
            return False

    async def delete(self, key: str) -> None:
        try:
            await self._redis.delete(key)
        except RedisError as exc:
            logger.warning("cache delete failed for %s: %s", key, exc)

    async def delete_many(self, *keys: str) -> None:
        try:
            if keys:
                await self._redis.delete(*keys)
        except RedisError as exc:
            logger.warning("cache delete_many failed for %s: %s", keys, exc)

    async def delete_pattern(self, pattern: str) -> None:
        try:
            keys = [key async for key in self._redis.scan_iter(pattern)]
            if keys:
                await self._redis.delete(*keys)
        except RedisError as exc:
            logger.warning("cache delete_pattern failed for %s: %s", pattern, exc)

    async def hget(self, name: str, key: str) -> str | None:
        try:
            return await self._redis.hget(name, key)
        except RedisError as exc:
            logger.warning("cache hget failed for %s[%s]: %s", name, key, exc)
            return None

    async def hset(
        self,
        name: str,
        key: str | None = None,
        value: str | None = None,
        mapping: dict[str, str] | None = None,
    ) -> int:
        try:
            return await self._redis.hset(name, key=key, value=value, mapping=mapping)
        except RedisError as exc:
            logger.warning("cache hset failed for %s: %s", name, exc)
            return 0

    async def hvals(self, name: str) -> list[str]:
        try:
            return list(await self._redis.hvals(name))
        except RedisError as exc:
            logger.warning("cache hvals failed for %s: %s", name, exc)
            return []

    async def hdel(self, name: str, *keys: str) -> int:
        try:
            if not keys:
                return 0
            return await self._redis.hdel(name, *keys)
        except RedisError as exc:
            logger.warning("cache hdel failed for %s: %s", name, exc)
            return 0

    async def publish(self, channel: str, message: str) -> int:
        try:
            return await self._redis.publish(channel, message)
        except RedisError as exc:
            logger.warning("cache publish failed for %s: %s", channel, exc)
            return 0

    def pubsub(self) -> PubSub:
        return self._redis.pubsub()

    async def close(self) -> None:
        try:
            await self._redis.aclose()
        except RedisError as exc:
            logger.warning("cache close failed: %s", exc)

    @staticmethod
    def cache_key(prefix: str, *args: Any, **kwargs: Any) -> str:
        payload = json.dumps(
            {"args": args, "kwargs": kwargs}, sort_keys=True, default=str
        )
        digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()
        return f"{prefix}:{digest}"


@lru_cache(maxsize=1)
def get_cache() -> RedisCache:
    return RedisCache(settings.REDIS_URL)
