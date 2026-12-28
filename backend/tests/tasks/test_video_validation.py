import io
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi import UploadFile
from PIL import Image

from domain.services.media_service import (
    VideoValidationError,
    extract_first_frame,
    probe_video,
    save_upload_to_temp,
    validate_mp4_file,
)

HAS_MEDIA_TOOLS = (
    shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None
)


def _run_ffmpeg(args: list[str]) -> None:
    proc = subprocess.run(
        ["ffmpeg", "-y", "-v", "error", *args],
        shell=False,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert proc.returncode == 0, f"ffmpeg failed: {proc.stderr}"


def _make_valid_mp4(path: Path, creation_time: str | None = None) -> Path:
    args = [
        "-f",
        "lavfi",
        "-i",
        "color=c=blue:s=320x240:d=1:r=10",
        "-c:v",
        "mpeg4",
        "-pix_fmt",
        "yuv420p",
    ]
    if creation_time is not None:
        args.extend(["-metadata", f"creation_time={creation_time}"])
    args.append(str(path))
    _run_ffmpeg(args)
    return path


def _make_audio_only_mp4(path: Path) -> Path:
    _run_ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=44100:cl=mono",
            "-t",
            "1",
            "-c:a",
            "aac",
            str(path),
        ]
    )
    return path


@pytest.mark.skipif(not HAS_MEDIA_TOOLS, reason="ffmpeg/ffprobe not installed")
class TestMediaValidationWithFfmpeg:
    def test_validate_valid_mp4_and_extract_frame(self, tmp_path: Path) -> None:
        video_path = _make_valid_mp4(
            tmp_path / "sample.mp4",
            creation_time="2026-06-15T10:00:00Z",
        )
        result = validate_mp4_file(str(video_path), "sample.mp4")
        assert result.duration_sec > 0
        assert result.width == 320
        assert result.height == 240
        assert result.fps > 0
        assert result.creation_time is not None
        assert result.creation_time.hour == 10

        frame_path = tmp_path / "frame.jpg"
        extract_first_frame(str(video_path), str(frame_path))
        assert frame_path.exists()
        assert frame_path.stat().st_size > 0
        with Image.open(frame_path) as img:
            assert img.size == (320, 240)

    def test_validate_rejects_wrong_extension(self, tmp_path: Path) -> None:
        video_path = _make_valid_mp4(tmp_path / "sample.mp4")
        with pytest.raises(VideoValidationError):
            validate_mp4_file(str(video_path), "sample.mov")

    def test_validate_rejects_audio_only_mp4(self, tmp_path: Path) -> None:
        audio_path = _make_audio_only_mp4(tmp_path / "audio_only.mp4")
        with pytest.raises(VideoValidationError) as exc_info:
            validate_mp4_file(str(audio_path), "audio_only.mp4")
        assert "видеопоток" in exc_info.value.reason

    def test_validate_rejects_corrupt_mp4(self, tmp_path: Path) -> None:
        corrupt_path = tmp_path / "corrupt.mp4"
        header = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00isomiso2"
        corrupt_path.write_bytes(header + b"\xde\xad\xbe\xef" * 100)
        with pytest.raises(VideoValidationError):
            validate_mp4_file(str(corrupt_path), "corrupt.mp4")

    def test_probe_video_without_creation_time(self, tmp_path: Path) -> None:
        video_path = _make_valid_mp4(tmp_path / "no_meta.mp4")
        result = probe_video(str(video_path))
        assert result.duration_sec > 0
        assert result.width == 320
        assert result.height == 240


class TestSaveUploadToTemp:
    async def test_streams_file_successfully(self, tmp_path: Path) -> None:
        payload = b"x" * 2048
        upload = UploadFile(filename="clip.mp4", file=io.BytesIO(payload))
        upload_dir = tmp_path / "uploads"

        saved_path, size = await save_upload_to_temp(
            upload, max_bytes=4096, tmp_dir=str(upload_dir)
        )
        try:
            assert size == len(payload)
            assert Path(saved_path).read_bytes() == payload
        finally:
            Path(saved_path).unlink(missing_ok=True)

    async def test_rejects_oversized_file_and_cleans_up(self, tmp_path: Path) -> None:
        payload = b"a" * 5000
        upload = UploadFile(filename="big.mp4", file=io.BytesIO(payload))
        upload_dir = tmp_path / "uploads"

        with pytest.raises(VideoValidationError):
            await save_upload_to_temp(upload, max_bytes=1024, tmp_dir=str(upload_dir))

        assert list(upload_dir.iterdir()) == []

    async def test_rejects_empty_file_and_cleans_up(self, tmp_path: Path) -> None:
        upload = UploadFile(filename="empty.mp4", file=io.BytesIO(b""))
        upload_dir = tmp_path / "uploads"

        with pytest.raises(VideoValidationError):
            await save_upload_to_temp(upload, max_bytes=1024, tmp_dir=str(upload_dir))

        assert list(upload_dir.iterdir()) == []
