import asyncio
import json
import logging
import math
import time
import uuid

from core.cache.cache import RedisCache
from core.cache.cache_keys import (
    CAMERAS_GEOJSON_HASH,
    CAMERAS_GEOJSON_READY,
    CAMERAS_GEOJSON_WARMUP_LOCK,
)
from data.repositories.camera_repository import CameraRepository
from domain.exceptions.camera_exceptions import InvalidBBoxException
from domain.mappers.camera_mapper import build_camera_feature

logger = logging.getLogger(__name__)

_WARMUP_LOCK_TTL_SEC = 30
_WARMUP_WAIT_MAX_SEC = 3.0
_WARMUP_POLL_INTERVAL_SEC = 0.1


def parse_bbox(bbox: str) -> tuple[float, float, float, float]:
    """Parse and validate bbox string 'minLon,minLat,maxLon,maxLat'."""
    parts = bbox.split(",")
    if len(parts) != 4:
        raise InvalidBBoxException()

    try:
        min_lon, min_lat, max_lon, max_lat = (float(p.strip()) for p in parts)
    except ValueError as exc:
        raise InvalidBBoxException() from exc

    if not all(math.isfinite(val) for val in (min_lon, min_lat, max_lon, max_lat)):
        raise InvalidBBoxException("Координаты bbox должны быть конечными числами")

    if not (-180.0 <= min_lon <= max_lon <= 180.0):
        raise InvalidBBoxException(
            "Долгота в bbox должна удовлетворять -180 <= minLon <= maxLon <= 180"
        )
    if not (-90.0 <= min_lat <= max_lat <= 90.0):
        raise InvalidBBoxException(
            "Широта в bbox должна удовлетворять -90 <= minLat <= maxLat <= 90"
        )

    return min_lon, min_lat, max_lon, max_lat


class GeoJSONCacheService:
    """Manages the Redis Hash cache for camera GeoJSON features."""

    def __init__(self, camera_repository: CameraRepository, cache: RedisCache):
        self.camera_repository = camera_repository
        self.cache = cache

    async def warmup(self, force: bool = False) -> int:
        """Populate cameras GeoJSON hash in Redis with single-flight lock."""
        token = uuid.uuid4().hex
        acquired = await self.cache.set_nx_ex(
            CAMERAS_GEOJSON_WARMUP_LOCK,
            token,
            _WARMUP_LOCK_TTL_SEC,
        )
        if not acquired:
            deadline = time.monotonic() + _WARMUP_WAIT_MAX_SEC
            while time.monotonic() < deadline:
                if await self.cache.exists(CAMERAS_GEOJSON_READY):
                    return 0
                await asyncio.sleep(_WARMUP_POLL_INTERVAL_SEC)
            return 0

        try:
            if not force and await self.cache.exists(CAMERAS_GEOJSON_READY):
                return 0

            rows = await self.camera_repository.get_non_archived_with_counts()
            mapping = {
                str(camera.id): json.dumps(
                    build_camera_feature(camera, videos_count),
                    ensure_ascii=False,
                )
                for camera, videos_count in rows
            }

            if force:
                await self.cache.delete(CAMERAS_GEOJSON_HASH)

            if mapping:
                await self.cache.hset(CAMERAS_GEOJSON_HASH, mapping=mapping)

            await self.cache.set_raw(CAMERAS_GEOJSON_READY, "1")
            logger.info("GeoJSON cache warmed up with %d cameras", len(mapping))
            return len(mapping)
        finally:
            await self.cache.release_lock(CAMERAS_GEOJSON_WARMUP_LOCK, token)

    async def ensure_ready(self) -> None:
        if not await self.cache.exists(CAMERAS_GEOJSON_READY):
            await self.warmup()

    async def get_feature_collection(
        self,
        bbox: tuple[float, float, float, float] | None = None,
    ) -> dict:
        await self.ensure_ready()

        raw_values = await self.cache.hvals(CAMERAS_GEOJSON_HASH)
        features: list[dict] = []
        for raw in raw_values:
            try:
                features.append(json.loads(raw))
            except json.JSONDecodeError:
                logger.warning("Skipping invalid JSON entry in %s", CAMERAS_GEOJSON_HASH)

        # Graceful DB fallback if Redis is unavailable or empty while DB has cameras
        if not features:
            rows = await self.camera_repository.get_non_archived_with_counts()
            if rows:
                features = [
                    build_camera_feature(camera, videos_count)
                    for camera, videos_count in rows
                ]

        if bbox is not None:
            min_lon, min_lat, max_lon, max_lat = bbox
            features = [
                feature
                for feature in features
                if min_lon <= feature["geometry"]["coordinates"][0] <= max_lon
                and min_lat <= feature["geometry"]["coordinates"][1] <= max_lat
            ]

        return {
            "type": "FeatureCollection",
            "features": features,
        }

    async def update_camera_feature(self, camera_uuid: uuid.UUID) -> dict | None:
        """Update or remove a single camera feature in Redis Hash without full rebuild."""
        row = await self.camera_repository.get_camera_with_count(
            camera_uuid,
            include_archived=True,
        )
        if row is None or row[0].is_archived:
            await self.cache.hdel(CAMERAS_GEOJSON_HASH, str(camera_uuid))
            return None

        camera, videos_count = row
        feature = build_camera_feature(camera, videos_count)
        await self.cache.hset(
            CAMERAS_GEOJSON_HASH,
            key=str(camera.id),
            value=json.dumps(feature, ensure_ascii=False),
        )
        return feature
