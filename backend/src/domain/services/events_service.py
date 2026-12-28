import asyncio
import json
import logging
from contextlib import suppress
from typing import Any, AsyncGenerator

from redis.exceptions import RedisError

from core.cache.cache import RedisCache
from core.cache.cache_keys import EVENTS_CHANNEL

logger = logging.getLogger("services.events")


def format_event_payload(event_type: str, data: dict[str, Any]) -> str:
    """Serialize an event envelope for Redis Pub/Sub broadcast."""
    return json.dumps({"event": event_type, "data": data}, ensure_ascii=False, default=str)


def publish_event_sync(event_type: str, data: dict[str, Any]) -> None:
    """Publish a broadcast event from synchronous code (e.g. Celery tasks)."""
    from tasks.async_resources import get_sync_redis

    payload = format_event_payload(event_type, data)
    try:
        get_sync_redis().publish(EVENTS_CHANNEL, payload)
    except RedisError as exc:
        logger.warning("Failed to publish sync event '%s': %s", event_type, exc)


class EventsService:
    """Async Redis Pub/Sub event publisher and SSE subscriber."""

    def __init__(self, cache: RedisCache) -> None:
        self._cache = cache

    @property
    def cache(self) -> RedisCache:
        return self._cache

    async def publish(self, event_type: str, data: dict[str, Any]) -> None:
        """Publish a broadcast event asynchronously."""
        payload = format_event_payload(event_type, data)
        await self._cache.publish(EVENTS_CHANNEL, payload)

    async def subscribe(
        self,
        heartbeat_sec: float = 15.0,
    ) -> AsyncGenerator[tuple[str, str] | None, None]:
        """Yield (event_type, json_data_str) tuples, or None on heartbeat timeout."""
        pubsub = self._cache.pubsub()
        await pubsub.subscribe(EVENTS_CHANNEL)
        try:
            while True:
                message = await pubsub.get_message(
                    ignore_subscribe_messages=True,
                    timeout=heartbeat_sec,
                )
                if message is None:
                    yield None
                    continue

                raw_data = message.get("data")
                if not isinstance(raw_data, (str, bytes)):
                    await asyncio.sleep(0)
                    continue
                if isinstance(raw_data, bytes):
                    raw_data = raw_data.decode("utf-8", errors="replace")

                try:
                    parsed = json.loads(raw_data)
                except json.JSONDecodeError:
                    logger.warning("Skipping malformed event payload: %s", raw_data)
                    continue

                if not isinstance(parsed, dict):
                    logger.warning("Skipping non-object event payload: %s", raw_data)
                    continue

                event_type = parsed.get("event")
                if not isinstance(event_type, str):
                    logger.warning("Skipping event without valid 'event' field")
                    continue

                event_data = parsed.get("data", {})
                yield (
                    event_type,
                    json.dumps(event_data, ensure_ascii=False, default=str),
                )
        finally:
            with suppress(Exception):
                await pubsub.unsubscribe(EVENTS_CHANNEL)
            with suppress(Exception):
                await pubsub.aclose()
