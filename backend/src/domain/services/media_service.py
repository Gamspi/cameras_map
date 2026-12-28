import json
import logging
import math
import os
import subprocess
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import UploadFile
from PIL import Image, ImageStat

from data.models.video import TimeOfDay

logger = logging.getLogger("services.media")

UPLOAD_CHUNK_SIZE = 1024 * 1024  # 1 MB

ACCEPTED_MP4_BRANDS: frozenset[str] = frozenset(
    {
        "isom",
        "iso2",
        "iso3",
        "iso4",
        "iso5",
        "iso6",
        "mp41",
        "mp42",
        "avc1",
        "mp71",
        "f4v ",
        "dash",
        "M4V ",
        "MSNV",
        "NDXC",
    }
)


class VideoValidationError(Exception):
    """Raised when an uploaded or stored video fails validation or probing."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class VideoProbeResult:
    duration_sec: float
    width: int
    height: int
    fps: float
    creation_time: datetime | None


def cleanup_temp_file(path: str | None) -> None:
    """Safely remove a temporary file if it exists."""
    if not path:
        return
    try:
        os.unlink(path)
    except FileNotFoundError:
        return
    except OSError as exc:
        logger.warning("Failed to remove temp file %s: %s", path, exc)


async def save_upload_to_temp(
    upload_file: UploadFile,
    max_bytes: int,
    tmp_dir: str,
) -> tuple[str, int]:
    """Stream an UploadFile to a temporary file on disk in 1 MB chunks."""
    os.makedirs(tmp_dir, exist_ok=True)
    tmp_path: str | None = None
    total_bytes = 0

    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=tmp_dir,
            suffix=".mp4",
            delete=False,
        ) as tmp_file:
            tmp_path = tmp_file.name
            while True:
                chunk = await upload_file.read(UPLOAD_CHUNK_SIZE)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise VideoValidationError(
                        f"Размер файла превышает максимально допустимый ({max_bytes} байт)"
                    )
                tmp_file.write(chunk)

        if total_bytes == 0:
            raise VideoValidationError("Файл пустой")

        return tmp_path, total_bytes
    except Exception:
        cleanup_temp_file(tmp_path)
        raise


def check_mp4_signature(file_path: str) -> None:
    """Verify MP4/ISO BMFF magic bytes and major brand, rejecting QuickTime/MOV."""
    try:
        with open(file_path, "rb") as fh:
            header = fh.read(16)
    except OSError as exc:
        raise VideoValidationError(f"Не удалось прочитать файл: {exc}") from exc

    if len(header) < 12:
        raise VideoValidationError("Файл слишком мал для формата MP4")

    if header[4:8] != b"ftyp":
        raise VideoValidationError(
            "Некорректная сигнатура MP4 (отсутствует заголовок ftyp)"
        )

    major_brand = header[8:12].decode("ascii", errors="ignore")
    if major_brand not in ACCEPTED_MP4_BRANDS:
        brand_label = major_brand.strip() or "unknown"
        raise VideoValidationError(
            f"Неподдерживаемый бренд контейнера MP4: '{brand_label}'"
        )


def _parse_fps(raw_value: str | None) -> float:
    if not raw_value:
        return 0.0
    value = str(raw_value).strip()
    if not value:
        return 0.0
    try:
        if "/" in value:
            num_str, den_str = value.split("/", 1)
            num = float(num_str)
            den = float(den_str)
            if den == 0.0:
                return 0.0
            fps = num / den
        else:
            fps = float(value)
    except (ValueError, ZeroDivisionError):
        return 0.0

    if not math.isfinite(fps) or fps < 0:
        return 0.0
    return round(fps, 3)


def _parse_creation_time(raw_value: str | None) -> datetime | None:
    if not raw_value:
        return None
    text = str(raw_value).strip()
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        return datetime.fromisoformat(text)
    except ValueError:
        return None


def _extract_tag_case_insensitive(tags: object, key: str) -> str | None:
    if not isinstance(tags, dict):
        return None
    target = key.lower()
    for tag_key, tag_value in tags.items():
        if isinstance(tag_key, str) and tag_key.lower() == target and tag_value:
            return str(tag_value)
    return None


def probe_video(file_path: str, timeout: int = 30) -> VideoProbeResult:
    """Inspect a video file with ffprobe and extract container/stream metadata."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        file_path,
    ]
    try:
        proc = subprocess.run(
            cmd,
            shell=False,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise VideoValidationError(
            "Превышено время ожидания анализа файла (ffprobe)"
        ) from exc
    except OSError as exc:
        raise VideoValidationError(f"Не удалось запустить ffprobe: {exc}") from exc

    if proc.returncode != 0:
        stderr = (proc.stderr or "").strip()
        detail = f": {stderr[:200]}" if stderr else ""
        raise VideoValidationError(
            f"Файл повреждён или не читается ffprobe{detail}"
        )

    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError as exc:
        raise VideoValidationError(
            "Некорректный JSON-ответ от ffprobe"
        ) from exc

    if not isinstance(payload, dict):
        raise VideoValidationError("Некорректный формат ответа от ffprobe")

    streams = payload.get("streams") or []
    if not isinstance(streams, list):
        raise VideoValidationError("Некорректный список потоков в ответе ffprobe")

    video_streams = [
        stream
        for stream in streams
        if isinstance(stream, dict) and stream.get("codec_type") == "video"
    ]
    if not video_streams:
        raise VideoValidationError("Файл не содержит видеопотока")

    video_stream = video_streams[0]
    format_info = payload.get("format") or {}
    if not isinstance(format_info, dict):
        format_info = {}

    raw_duration = format_info.get("duration")
    if raw_duration is None:
        raw_duration = video_stream.get("duration")

    try:
        duration_sec = float(raw_duration) if raw_duration is not None else 0.0
    except (TypeError, ValueError) as exc:
        raise VideoValidationError(
            "Не удалось определить длительность видео"
        ) from exc

    if not math.isfinite(duration_sec) or duration_sec <= 0:
        raise VideoValidationError(
            "Длительность видео должна быть положительным числом"
        )

    try:
        width = int(video_stream.get("width") or 0)
        height = int(video_stream.get("height") or 0)
    except (TypeError, ValueError):
        width = 0
        height = 0

    fps = _parse_fps(video_stream.get("avg_frame_rate"))
    if fps <= 0:
        fps = _parse_fps(video_stream.get("r_frame_rate"))

    raw_creation_time = _extract_tag_case_insensitive(
        format_info.get("tags"), "creation_time"
    )
    if raw_creation_time is None:
        raw_creation_time = _extract_tag_case_insensitive(
            video_stream.get("tags"), "creation_time"
        )
    creation_time = _parse_creation_time(raw_creation_time)

    return VideoProbeResult(
        duration_sec=duration_sec,
        width=width,
        height=height,
        fps=fps,
        creation_time=creation_time,
    )


def validate_mp4_file(
    file_path: str,
    filename: str,
    ffprobe_timeout: int = 30,
) -> VideoProbeResult:
    """Run full MP4 validation: extension, ftyp signature, and ffprobe."""
    if not filename or not filename.lower().endswith(".mp4"):
        raise VideoValidationError(
            "Поддерживаются только видеофайлы с расширением .mp4"
        )

    check_mp4_signature(file_path)
    return probe_video(file_path, timeout=ffprobe_timeout)


def extract_first_frame(
    video_path: str,
    output_jpg_path: str,
    timeout: int = 60,
) -> None:
    """Extract the first frame of a video as a JPEG image using ffmpeg."""
    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        video_path,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        output_jpg_path,
    ]
    try:
        proc = subprocess.run(
            cmd,
            shell=False,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise VideoValidationError(
            "Превышено время ожидания извлечения первого кадра (ffmpeg)"
        ) from exc
    except OSError as exc:
        raise VideoValidationError(f"Не удалось запустить ffmpeg: {exc}") from exc

    if proc.returncode != 0:
        stderr = (proc.stderr or "").strip()
        detail = f": {stderr[:200]}" if stderr else ""
        raise VideoValidationError(
            f"Не удалось извлечь первый кадр видео{detail}"
        )

    if not os.path.exists(output_jpg_path) or os.path.getsize(output_jpg_path) == 0:
        raise VideoValidationError("Извлечённый первый кадр пуст")


def classify_time_of_day_from_datetime(
    dt: datetime,
    tz_name: str = "Europe/Moscow",
) -> TimeOfDay:
    """Classify time of day from a datetime converted to the target timezone."""
    aware_dt = dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    local_dt = aware_dt.astimezone(ZoneInfo(tz_name))
    hour = local_dt.hour

    if 5 <= hour <= 10:
        return TimeOfDay.MORNING
    if 11 <= hour <= 16:
        return TimeOfDay.DAY
    if 17 <= hour <= 21:
        return TimeOfDay.EVENING
    return TimeOfDay.NIGHT


def classify_time_of_day_from_brightness(image_path: str) -> TimeOfDay:
    """Classify time of day by mean perceived luminance (0.299R + 0.587G + 0.114B)."""
    with Image.open(image_path) as image:
        rgb = image.convert("RGB")
        rgb.thumbnail((256, 256))
        r_mean, g_mean, b_mean = ImageStat.Stat(rgb).mean[:3]

    luminance = 0.299 * r_mean + 0.587 * g_mean + 0.114 * b_mean

    if luminance < 60:
        return TimeOfDay.NIGHT
    if luminance < 110:
        return TimeOfDay.EVENING
    if luminance <= 155:
        return TimeOfDay.MORNING
    return TimeOfDay.DAY


def detect_time_of_day(
    image_path: str,
    creation_time: datetime | None,
    tz_name: str = "Europe/Moscow",
) -> TimeOfDay:
    """Determine time of day using creation_time metadata first, then brightness."""
    if creation_time is not None:
        return classify_time_of_day_from_datetime(creation_time, tz_name=tz_name)
    return classify_time_of_day_from_brightness(image_path)
