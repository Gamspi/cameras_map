import logging
import random
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT_DIR / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from sqlalchemy.dialects.postgresql import insert

from core.database import sync_session_maker
from core.logging_config import setup_logging
from data.models.camera import Camera

logger = logging.getLogger("scripts.seed_cameras")

TOTAL_CAMERAS = 500
CLUSTERED_CAMERAS_TARGET = 300
ARCHIVED_CAMERAS_COUNT = 10
RNG_SEED = 42

LAT_MIN, LAT_MAX = 55.50, 55.92
LON_MIN, LON_MAX = 37.35, 37.86

CAMERA_MODELS = (
    "Стрелка-М",
    "АвтоУраган-ВСМ2",
    "Кордон-Кросс",
    "Азимут 4",
    "Форсаж-В",
    "Лобачевский-К",
)

CAMERA_TYPES = (
    (1, "Стационарная"),
    (2, "Поворотная"),
    (3, "Комплекс фиксации ПДД"),
    (4, "Купольная"),
)

CAMERA_CLASSES = (
    (1, "Обзорная"),
    (2, "Контроль скорости"),
    (3, "Контроль полосы"),
)

MOSCOW_LOCATIONS = (
    "Ленинградское шоссе",
    "Волоколамское шоссе",
    "Ярославское шоссе",
    "Щёлковское шоссе",
    "Шоссе Энтузиастов",
    "Рязанский проспект",
    "Волгоградский проспект",
    "Каширское шоссе",
    "Варшавское шоссе",
    "Профсоюзная улица",
    "Ленинский проспект",
    "Мичуринский проспект",
    "Кутузовский проспект",
    "Звенигородское шоссе",
    "Дмитровское шоссе",
    "Алтуфьевское шоссе",
    "Проспект Мира",
    "Тверская улица",
    "Садовое кольцо",
    "Третье транспортное кольцо",
    "МКАД, внутреннее кольцо",
    "МКАД, внешнее кольцо",
    "Рублёвское шоссе",
    "Можайское шоссе",
    "Люблинская улица",
    "Улица Свободы",
    "Проспект Вернадского",
    "Улица Липецкая",
    "Севастопольский проспект",
    "Новорижское шоссе",
    "Комсомольский проспект",
    "Смоленская площадь",
    "Земляной Вал",
    "Пятницкое шоссе",
    "Открытое шоссе",
    "Проспект Андропова",
    "Хорошёвское шоссе",
    "Улица Академика Королёва",
    "Ломоносовский проспект",
    "Симферопольское шоссе",
)

DIRECTIONS = (
    "в центр",
    "из центра",
    "северное направление",
    "южное направление",
    "восточное направление",
    "западное направление",
)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _make_camera_id(index: int, rng: random.Random) -> str:
    """Generate realistic camera_id strings, including slash-separated codes."""
    if index % 4 == 0:
        a = (index // 10) + 1
        b = (index % 90) + 10
        c = (index % 7) + 1
        d = rng.randint(10, 99)
        return f"{a:03d}-{b:03d}/{c:03d}-{d:03d}"
    district = (index % 12) + 1
    sector = (index // 12) + 1
    return f"{district:03d}-{sector:03d}-{index + 1:03d}"


def _build_place_specs(rng: random.Random) -> list[tuple[int, str, float, float, int]]:
    """
    Build placement specs: (place_cd, place_name, base_lat, base_lon, count).
    First ~300 cameras are grouped into clusters of 2-4 sharing camera_place_cd.
    Remaining ~200 cameras are standalone (count=1).
    """
    specs: list[tuple[int, str, float, float, int]] = []
    place_cd = 10001
    assigned = 0

    while assigned < CLUSTERED_CAMERAS_TARGET:
        remaining = CLUSTERED_CAMERAS_TARGET - assigned
        if remaining == 1:
            size = 1
        elif remaining <= 4:
            size = remaining
        else:
            size = rng.choice((2, 3, 3, 4))

        street = rng.choice(MOSCOW_LOCATIONS)
        house = rng.randint(1, 145)
        place_name = f"г. Москва, {street}, д. {house}"
        base_lat = round(rng.uniform(LAT_MIN + 0.005, LAT_MAX - 0.005), 6)
        base_lon = round(rng.uniform(LON_MIN + 0.005, LON_MAX - 0.005), 6)
        specs.append((place_cd, place_name, base_lat, base_lon, size))
        place_cd += 1
        assigned += size

    while assigned < TOTAL_CAMERAS:
        street = rng.choice(MOSCOW_LOCATIONS)
        house = rng.randint(1, 180)
        place_name = f"г. Москва, {street}, д. {house}"
        base_lat = round(rng.uniform(LAT_MIN, LAT_MAX), 6)
        base_lon = round(rng.uniform(LON_MIN, LON_MAX), 6)
        specs.append((place_cd, place_name, base_lat, base_lon, 1))
        place_cd += 1
        assigned += 1

    return specs


def generate_cameras(seed: int = RNG_SEED) -> list[dict]:
    """Deterministically generate exactly 500 Moscow camera records (10 archived)."""
    rng = random.Random(seed)
    place_specs = _build_place_specs(rng)
    now = datetime.now(timezone.utc)

    # Spread 10 archived cameras evenly across the dataset (deterministic).
    archived_indices = set(range(49, TOTAL_CAMERAS, 50))
    assert len(archived_indices) == ARCHIVED_CAMERAS_COUNT

    cameras: list[dict] = []
    idx = 0
    for place_cd, place_name, base_lat, base_lon, count in place_specs:
        for slot in range(count):
            cam_id = _make_camera_id(idx, rng)
            cam_class_cd, cam_class = rng.choice(CAMERA_CLASSES)
            cam_type_cd, cam_type = rng.choice(CAMERA_TYPES)
            model = rng.choice(CAMERA_MODELS)
            direction = rng.choice(DIRECTIONS)

            if count > 1:
                lat = _clamp(base_lat + rng.uniform(-0.0007, 0.0007), LAT_MIN, LAT_MAX)
                lon = _clamp(base_lon + rng.uniform(-0.0009, 0.0009), LON_MIN, LON_MAX)
                suffix = f" (камера {slot + 1}/{count})"
            else:
                lat = base_lat
                lon = base_lon
                suffix = ""

            short_place = place_name.removeprefix("г. Москва, ")
            camera_name = f"{short_place}, {direction}{suffix}"
            serial_number = f"SN-{model[:2].upper()}-{rng.randint(100000, 999999)}"
            azimuth = rng.randint(0, 359)

            cameras.append(
                {
                    "camera_id": cam_id,
                    "camera_name": camera_name,
                    "camera_class_cd": cam_class_cd,
                    "camera_class": cam_class,
                    "camera_type_cd": cam_type_cd,
                    "camera_type": cam_type,
                    "model": model,
                    "serial_number": serial_number,
                    "camera_place_cd": place_cd,
                    "camera_place": place_name,
                    "latitude": round(lat, 6),
                    "longitude": round(lon, 6),
                    "azimuth": azimuth,
                    "is_archived": idx in archived_indices,
                    "process_dttm": now,
                }
            )
            idx += 1

    return cameras


def seed_cameras() -> int:
    """Idempotently insert 500 Moscow cameras (ON CONFLICT (camera_id) DO NOTHING)."""
    records = generate_cameras()
    with sync_session_maker() as session:
        stmt = (
            insert(Camera)
            .values(records)
            .on_conflict_do_nothing(index_elements=["camera_id"])
        )
        result = session.execute(stmt)
        session.commit()
        inserted = result.rowcount if result.rowcount is not None and result.rowcount >= 0 else 0
        logger.info(
            "Seed cameras completed: %d inserted (dataset size=%d, archived=%d)",
            inserted,
            len(records),
            ARCHIVED_CAMERAS_COUNT,
        )
        return inserted


if __name__ == "__main__":
    setup_logging()
    seed_cameras()
