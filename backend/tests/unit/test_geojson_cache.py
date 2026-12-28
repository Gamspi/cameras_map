import json
import uuid
from datetime import UTC, datetime

import pytest

from api.v1.schemas.cameras import CameraListItem
from core.cache.cache_keys import (
    CAMERAS_GEOJSON_HASH,
    CAMERAS_GEOJSON_READY,
    CAMERAS_GEOJSON_WARMUP_LOCK,
)
from data.models.camera import Camera
from domain.exceptions.camera_exceptions import InvalidBBoxException
from domain.mappers.camera_mapper import CameraMapper, build_camera_feature
from domain.services.geojson_cache_service import GeoJSONCacheService, parse_bbox


def _make_camera(
    *,
    camera_id: str = "001-002/003",
    camera_name: str = "Тестовая камера Тверская",
    camera_place_cd: int = 100,
    camera_place: str = "ул. Тверская, д. 1",
    camera_type_cd: int = 1,
    camera_type: str = "Стационарная",
    camera_class_cd: int = 1,
    camera_class: str = "Обзорная",
    model: str = "CamModel-X",
    latitude: float = 55.7558,
    longitude: float = 37.6173,
    azimuth: int = 90,
    is_archived: bool = False,
) -> Camera:
    return Camera(
        id=uuid.uuid4(),
        camera_id=camera_id,
        camera_name=camera_name,
        camera_class_cd=camera_class_cd,
        camera_class=camera_class,
        camera_type_cd=camera_type_cd,
        camera_type=camera_type,
        model=model,
        serial_number="SN-001",
        camera_place_cd=camera_place_cd,
        camera_place=camera_place,
        latitude=latitude,
        longitude=longitude,
        azimuth=azimuth,
        is_archived=is_archived,
        process_dttm=datetime.now(UTC),
    )


class FakeCameraRepository:
    def __init__(self, cameras: dict[uuid.UUID, tuple[Camera, int]]) -> None:
        self._cameras = cameras

    async def get_non_archived_with_counts(self) -> list[tuple[Camera, int]]:
        return [
            (cam, count)
            for cam, count in self._cameras.values()
            if not cam.is_archived
        ]

    async def get_camera_with_count(
        self,
        camera_uuid: uuid.UUID,
        include_archived: bool = False,
    ) -> tuple[Camera, int] | None:
        entry = self._cameras.get(camera_uuid)
        if entry is None:
            return None
        cam, count = entry
        if not include_archived and cam.is_archived:
            return None
        return (cam, count)


class FakeRedisCache:
    def __init__(self) -> None:
        self.strings: dict[str, str] = {}
        self.hashes: dict[str, dict[str, str]] = {}
        self.hset_calls: list[dict] = []
        self.hdel_calls: list[tuple[str, tuple[str, ...]]] = []

    async def set_nx_ex(self, key: str, value: str, ttl: int) -> bool:
        if key in self.strings:
            return False
        self.strings[key] = value
        return True

    async def release_lock(self, key: str, token: str) -> bool:
        if self.strings.get(key) == token:
            del self.strings[key]
            return True
        return False

    async def exists(self, key: str) -> bool:
        return key in self.strings

    async def set_raw(self, key: str, value: str, ttl: int | None = None) -> None:
        self.strings[key] = value

    async def delete(self, key: str) -> None:
        self.strings.pop(key, None)
        self.hashes.pop(key, None)

    async def hset(
        self,
        name: str,
        key: str | None = None,
        value: str | None = None,
        mapping: dict[str, str] | None = None,
    ) -> int:
        self.hset_calls.append(
            {"name": name, "key": key, "value": value, "mapping": mapping}
        )
        bucket = self.hashes.setdefault(name, {})
        added = 0
        if key is not None and value is not None:
            if key not in bucket:
                added += 1
            bucket[key] = value
        if mapping:
            for k, v in mapping.items():
                if k not in bucket:
                    added += 1
                bucket[k] = v
        return added

    async def hvals(self, name: str) -> list[str]:
        return list(self.hashes.get(name, {}).values())

    async def hdel(self, name: str, *keys: str) -> int:
        self.hdel_calls.append((name, keys))
        bucket = self.hashes.get(name, {})
        removed = 0
        for key in keys:
            if key in bucket:
                del bucket[key]
                removed += 1
        return removed


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("37.3,55.5,37.8,55.9", (37.3, 55.5, 37.8, 55.9)),
        (" -180, -90, 180, 90 ", (-180.0, -90.0, 180.0, 90.0)),
        ("37.5,55.7,37.5,55.7", (37.5, 55.7, 37.5, 55.7)),
    ],
)
def test_parse_bbox_valid(
    raw: str,
    expected: tuple[float, float, float, float],
) -> None:
    assert parse_bbox(raw) == expected


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "37.3,55.5,37.8",
        "37.3,55.5,37.8,55.9,10",
        "a,b,c,d",
        "nan,55.5,37.8,55.9",
        "inf,55.5,37.8,55.9",
        "37.8,55.5,37.3,55.9",  # minLon > maxLon
        "37.3,55.9,37.8,55.5",  # minLat > maxLat
        "-181,55.5,37.8,55.9",
        "37.3,-91,37.8,55.9",
        "37.3,55.5,181,55.9",
        "37.3,55.5,37.8,91",
    ],
)
def test_parse_bbox_invalid(raw: str) -> None:
    with pytest.raises(InvalidBBoxException) as exc_info:
        parse_bbox(raw)
    assert exc_info.value.status_code == 400
    assert exc_info.value.code == "INVALID_BBOX"


def test_build_camera_feature_uses_lon_lat_order() -> None:
    cam = _make_camera(latitude=55.751244, longitude=37.618423)
    feature = build_camera_feature(cam, videos_count=3)

    assert feature["type"] == "Feature"
    assert feature["geometry"]["type"] == "Point"
    # Strictly [longitude, latitude]
    assert feature["geometry"]["coordinates"] == [37.618423, 55.751244]
    assert feature["properties"] == {
        "id": str(cam.id),
        "camera_id": cam.camera_id,
        "camera_name": cam.camera_name,
        "camera_place_cd": cam.camera_place_cd,
        "camera_place": cam.camera_place,
        "camera_type": cam.camera_type,
        "has_video": True,
        "videos_count": 3,
    }


async def test_warmup_populates_hash_and_excludes_archived() -> None:
    cam1 = _make_camera(camera_id="CAM-1", latitude=55.70, longitude=37.50)
    cam2 = _make_camera(camera_id="CAM-2", latitude=55.80, longitude=37.70)
    archived = _make_camera(camera_id="CAM-ARCH", is_archived=True)

    repo = FakeCameraRepository({cam1.id: (cam1, 0), cam2.id: (cam2, 2), archived.id: (archived, 5)})
    cache = FakeRedisCache()
    service = GeoJSONCacheService(repo, cache)  # type: ignore[arg-type]

    count = await service.warmup()
    assert count == 2
    assert cache.strings[CAMERAS_GEOJSON_READY] == "1"
    assert CAMERAS_GEOJSON_WARMUP_LOCK not in cache.strings

    stored = cache.hashes[CAMERAS_GEOJSON_HASH]
    assert set(stored.keys()) == {str(cam1.id), str(cam2.id)}
    assert str(archived.id) not in stored

    # Second warmup without force is a no-op
    assert await service.warmup(force=False) == 0


async def test_update_camera_feature_updates_only_single_field() -> None:
    cam1 = _make_camera(camera_id="CAM-1")
    cam2 = _make_camera(camera_id="CAM-2")
    repo = FakeCameraRepository({cam1.id: (cam1, 0), cam2.id: (cam2, 1)})
    cache = FakeRedisCache()
    service = GeoJSONCacheService(repo, cache)  # type: ignore[arg-type]

    await service.warmup()
    original_cam2_raw = cache.hashes[CAMERAS_GEOJSON_HASH][str(cam2.id)]
    cache.hset_calls.clear()

    # Update cam1 video count
    repo._cameras[cam1.id] = (cam1, 4)
    updated = await service.update_camera_feature(cam1.id)

    assert updated is not None
    assert updated["properties"]["videos_count"] == 4
    assert updated["properties"]["has_video"] is True

    # Must call hset ONCE with single key, no full mapping rebuild
    assert len(cache.hset_calls) == 1
    call = cache.hset_calls[0]
    assert call["name"] == CAMERAS_GEOJSON_HASH
    assert call["key"] == str(cam1.id)
    assert call["mapping"] is None

    # Other camera entry remains untouched
    assert cache.hashes[CAMERAS_GEOJSON_HASH][str(cam2.id)] == original_cam2_raw
    cam1_stored = json.loads(cache.hashes[CAMERAS_GEOJSON_HASH][str(cam1.id)])
    assert cam1_stored["properties"]["videos_count"] == 4


async def test_update_camera_feature_removes_archived_camera() -> None:
    cam = _make_camera(camera_id="CAM-1", is_archived=False)
    repo = FakeCameraRepository({cam.id: (cam, 1)})
    cache = FakeRedisCache()
    service = GeoJSONCacheService(repo, cache)  # type: ignore[arg-type]

    await service.warmup()
    assert str(cam.id) in cache.hashes[CAMERAS_GEOJSON_HASH]

    cam.is_archived = True
    result = await service.update_camera_feature(cam.id)
    assert result is None
    assert str(cam.id) not in cache.hashes[CAMERAS_GEOJSON_HASH]
    assert cache.hdel_calls == [(CAMERAS_GEOJSON_HASH, (str(cam.id),))]


async def test_get_feature_collection_filters_by_bbox() -> None:
    inside = _make_camera(camera_id="IN", longitude=37.60, latitude=55.75)
    outside = _make_camera(camera_id="OUT", longitude=38.10, latitude=56.10)
    repo = FakeCameraRepository({inside.id: (inside, 1), outside.id: (outside, 0)})
    cache = FakeRedisCache()
    service = GeoJSONCacheService(repo, cache)  # type: ignore[arg-type]

    fc_all = await service.get_feature_collection()
    assert fc_all["type"] == "FeatureCollection"
    assert len(fc_all["features"]) == 2

    fc_bbox = await service.get_feature_collection(bbox=(37.50, 55.70, 37.70, 55.80))
    assert len(fc_bbox["features"]) == 1
    assert fc_bbox["features"][0]["properties"]["camera_id"] == "IN"


def test_camera_mapper_to_groups_aggregates_counts() -> None:
    cam1 = CameraMapper.to_list_item(
        _make_camera(
            camera_id="A-1",
            camera_place_cd=10,
            camera_place="Ленинский проспект, 1",
            latitude=55.71,
            longitude=37.58,
        ),
        videos_count=2,
    )
    cam2 = CameraMapper.to_list_item(
        _make_camera(
            camera_id="A-2",
            camera_place_cd=10,
            camera_place="Ленинский проспект, 1",
            latitude=55.72,
            longitude=37.59,
        ),
        videos_count=3,
    )
    cam3 = CameraMapper.to_list_item(
        _make_camera(
            camera_id="B-1",
            camera_place_cd=20,
            camera_place="Садовое кольцо, 5",
            latitude=55.77,
            longitude=37.62,
        ),
        videos_count=0,
    )

    groups = CameraMapper.to_groups([cam1, cam2, cam3])
    assert len(groups) == 2

    g1, g2 = groups
    assert g1.camera_place_cd == 10
    assert g1.cameras_count == 2
    assert g1.videos_count == 5
    assert g1.has_video is True
    assert (g1.latitude, g1.longitude) == (55.71, 37.58)
    assert [c.camera_id for c in g1.cameras] == ["A-1", "A-2"]

    assert g2.camera_place_cd == 20
    assert g2.cameras_count == 1
    assert g2.videos_count == 0
    assert g2.has_video is False
    assert isinstance(g2.cameras[0], CameraListItem)
