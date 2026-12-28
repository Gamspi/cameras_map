from scripts.seed_cameras import (
    ARCHIVED_CAMERAS_COUNT,
    LAT_MAX,
    LAT_MIN,
    LON_MAX,
    LON_MIN,
    TOTAL_CAMERAS,
    generate_cameras,
)


def _strip_timestamp(records: list[dict]) -> list[dict]:
    return [
        {k: v for k, v in rec.items() if k != "process_dttm"}
        for rec in records
    ]


def test_generate_cameras_counts_and_uniqueness() -> None:
    cameras = generate_cameras(seed=42)

    assert len(cameras) == TOTAL_CAMERAS == 500
    archived = [c for c in cameras if c["is_archived"]]
    active = [c for c in cameras if not c["is_archived"]]
    assert len(archived) == ARCHIVED_CAMERAS_COUNT == 10
    assert len(active) == 490

    camera_ids = [c["camera_id"] for c in cameras]
    assert len(set(camera_ids)) == 500


def test_generate_cameras_moscow_coordinates() -> None:
    cameras = generate_cameras(seed=42)

    for cam in cameras:
        assert LAT_MIN <= cam["latitude"] <= LAT_MAX
        assert LON_MIN <= cam["longitude"] <= LON_MAX


def test_generate_cameras_is_deterministic() -> None:
    first = _strip_timestamp(generate_cameras(seed=123))
    second = _strip_timestamp(generate_cameras(seed=123))
    assert first == second
