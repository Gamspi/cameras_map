from datetime import datetime, timezone
from pathlib import Path

import pytest
from PIL import Image

from data.models.video import TimeOfDay
from domain.services.media_service import (
    VideoValidationError,
    check_mp4_signature,
    classify_time_of_day_from_brightness,
    classify_time_of_day_from_datetime,
    cleanup_temp_file,
    detect_time_of_day,
)


def _write_solid_image(path: Path, rgb: tuple[int, int, int], size: tuple[int, int] = (32, 32)) -> str:
    image = Image.new("RGB", size, rgb)
    image.save(path, format="JPEG", quality=98)
    return str(path)


class TestClassifyTimeOfDayFromDatetime:
    @pytest.mark.parametrize(
        ("utc_hour", "expected"),
        [
            # UTC+3 (Europe/Moscow)
            (2, TimeOfDay.MORNING),   # 05:00 MSK
            (7, TimeOfDay.MORNING),   # 10:00 MSK
            (8, TimeOfDay.DAY),       # 11:00 MSK
            (13, TimeOfDay.DAY),      # 16:00 MSK
            (14, TimeOfDay.EVENING),  # 17:00 MSK
            (18, TimeOfDay.EVENING),  # 21:00 MSK
            (19, TimeOfDay.NIGHT),    # 22:00 MSK
            (21, TimeOfDay.NIGHT),    # 00:00 MSK
            (1, TimeOfDay.NIGHT),     # 04:00 MSK
        ],
    )
    def test_moscow_timezone_conversion(self, utc_hour: int, expected: TimeOfDay) -> None:
        dt = datetime(2026, 5, 10, utc_hour, 0, 0, tzinfo=timezone.utc)
        assert classify_time_of_day_from_datetime(dt, tz_name="Europe/Moscow") == expected

    def test_naive_datetime_treated_as_utc(self) -> None:
        naive = datetime(2026, 5, 10, 9, 30, 0)  # 12:30 MSK -> day
        assert classify_time_of_day_from_datetime(naive, tz_name="Europe/Moscow") == TimeOfDay.DAY


class TestClassifyTimeOfDayFromBrightness:
    @pytest.mark.parametrize(
        ("rgb", "expected"),
        [
            ((20, 20, 20), TimeOfDay.NIGHT),
            ((85, 85, 85), TimeOfDay.EVENING),
            ((130, 130, 130), TimeOfDay.MORNING),
            ((200, 200, 200), TimeOfDay.DAY),
            # Perceived luminance weights: 0.299R + 0.587G + 0.114B
            ((255, 0, 0), TimeOfDay.EVENING),   # ~76.2
            ((0, 255, 0), TimeOfDay.MORNING),   # ~149.7
            ((0, 0, 255), TimeOfDay.NIGHT),     # ~29.1
        ],
    )
    def test_brightness_thresholds(
        self,
        tmp_path: Path,
        rgb: tuple[int, int, int],
        expected: TimeOfDay,
    ) -> None:
        image_path = _write_solid_image(tmp_path / f"{rgb[0]}_{rgb[1]}_{rgb[2]}.jpg", rgb)
        assert classify_time_of_day_from_brightness(image_path) == expected


class TestCheckMp4Signature:
    @pytest.mark.parametrize("brand", [b"isom", b"mp42", b"avc1", b"iso2"])
    def test_accepts_valid_mp4_brands(self, tmp_path: Path, brand: bytes) -> None:
        file_path = tmp_path / "valid.mp4"
        header = b"\x00\x00\x00\x18" + b"ftyp" + brand + b"\x00\x00\x02\x00"
        file_path.write_bytes(header)
        check_mp4_signature(str(file_path))

    def test_rejects_quicktime_mov_brand(self, tmp_path: Path) -> None:
        file_path = tmp_path / "renamed.mp4"
        header = b"\x00\x00\x00\x14" + b"ftyp" + b"qt  " + b"\x00\x00\x02\x00"
        file_path.write_bytes(header)
        with pytest.raises(VideoValidationError) as exc_info:
            check_mp4_signature(str(file_path))
        assert "qt" in exc_info.value.reason

    def test_rejects_random_bytes(self, tmp_path: Path) -> None:
        file_path = tmp_path / "random.mp4"
        file_path.write_bytes(b"not an mp4 file at all!!")
        with pytest.raises(VideoValidationError) as exc_info:
            check_mp4_signature(str(file_path))
        assert "ftyp" in exc_info.value.reason

    def test_rejects_short_file(self, tmp_path: Path) -> None:
        file_path = tmp_path / "short.mp4"
        file_path.write_bytes(b"\x00\x00\x00\x18ftyp")
        with pytest.raises(VideoValidationError):
            check_mp4_signature(str(file_path))


class TestDetectTimeOfDay:
    def test_prefers_creation_time_over_brightness(self, tmp_path: Path) -> None:
        dark_image = _write_solid_image(tmp_path / "dark.jpg", (5, 5, 5))
        daytime_utc = datetime(2026, 6, 1, 10, 0, 0, tzinfo=timezone.utc)  # 13:00 MSK -> day
        assert detect_time_of_day(dark_image, daytime_utc, tz_name="Europe/Moscow") == TimeOfDay.DAY

    def test_falls_back_to_brightness_without_creation_time(self, tmp_path: Path) -> None:
        bright_image = _write_solid_image(tmp_path / "bright.jpg", (230, 230, 230))
        assert detect_time_of_day(bright_image, None, tz_name="Europe/Moscow") == TimeOfDay.DAY


def test_cleanup_temp_file(tmp_path: Path) -> None:
    target = tmp_path / "temp.mp4"
    target.write_bytes(b"abc")
    cleanup_temp_file(str(target))
    assert not target.exists()
    # Idempotent on missing file and None
    cleanup_temp_file(str(target))
    cleanup_temp_file(None)
