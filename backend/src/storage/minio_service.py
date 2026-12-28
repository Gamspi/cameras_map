import logging
import os
from datetime import timedelta
from functools import lru_cache

from minio import Minio
from minio.datatypes import Part
from minio.error import S3Error

from core.config import get_minio_settings

logger = logging.getLogger("storage.minio")

_CONTENT_TYPES: dict[str, str] = {
    ".mp4": "video/mp4",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".json": "application/json",
}

_IGNORED_DELETE_CODES = frozenset({"NoSuchKey", "NoSuchBucket"})
_IGNORED_ABORT_CODES = frozenset({"NoSuchUpload", "NoSuchKey"})


def _normalize_endpoint(endpoint: str, default_secure: bool) -> tuple[str, bool]:
    """Strip optional http(s):// scheme and trailing slash from a MinIO endpoint."""
    raw = endpoint.strip()
    if raw.startswith("https://"):
        return raw.removeprefix("https://").rstrip("/"), True
    if raw.startswith("http://"):
        return raw.removeprefix("http://").rstrip("/"), False
    return raw.rstrip("/"), default_secure


class MinIOService:
    """Wrapper around internal and public MinIO clients."""

    def __init__(self) -> None:
        minio_settings = get_minio_settings()

        internal_endpoint, internal_secure = _normalize_endpoint(
            minio_settings.MINIO_ENDPOINT,
            minio_settings.MINIO_SECURE,
        )
        public_endpoint, public_secure = _normalize_endpoint(
            minio_settings.MINIO_PUBLIC_ENDPOINT,
            minio_settings.MINIO_SECURE,
        )

        self.client = Minio(
            endpoint=internal_endpoint,
            access_key=minio_settings.MINIO_ACCESS_KEY,
            secret_key=minio_settings.MINIO_SECRET_KEY,
            secure=internal_secure,
            region="us-east-1",
        )
        self.public_client = Minio(
            endpoint=public_endpoint,
            access_key=minio_settings.MINIO_ACCESS_KEY,
            secret_key=minio_settings.MINIO_SECRET_KEY,
            secure=public_secure,
            region="us-east-1",
        )

    def upload_file(
        self,
        bucket: str,
        object_name: str,
        file_path: str,
        content_type: str | None = None,
    ) -> None:
        """Upload a local file to MinIO using fput_object."""
        resolved_content_type = content_type or self._get_content_type(file_path)
        self.client.fput_object(
            bucket_name=bucket,
            object_name=object_name,
            file_path=file_path,
            content_type=resolved_content_type,
        )

    def download_file(self, bucket: str, object_name: str, file_path: str) -> None:
        """Download an object from MinIO to a local file."""
        self.client.fget_object(
            bucket_name=bucket,
            object_name=object_name,
            file_path=file_path,
        )

    def delete_file(self, bucket: str, object_name: str) -> None:
        """Delete an object from MinIO, ignoring missing keys or buckets."""
        try:
            self.client.remove_object(bucket_name=bucket, object_name=object_name)
        except S3Error as exc:
            if exc.code in _IGNORED_DELETE_CODES:
                logger.debug(
                    "Ignoring missing object during delete: %s/%s (%s)",
                    bucket,
                    object_name,
                    exc.code,
                )
                return
            raise

    def get_presigned_get_url(
        self,
        bucket: str,
        object_name: str,
        expires_seconds: int = 3600,
        response_headers: dict[str, str] | None = None,
    ) -> str:
        """Generate a presigned GET URL using the public MinIO endpoint client."""
        return self.public_client.presigned_get_object(
            bucket_name=bucket,
            object_name=object_name,
            expires=timedelta(seconds=expires_seconds),
            response_headers=response_headers,
        )

    def create_multipart_upload(
        self,
        bucket: str,
        object_name: str,
        content_type: str = "video/mp4",
    ) -> str:
        """Initiate an S3 multipart upload and return its upload_id."""
        return self.client._create_multipart_upload(
            bucket_name=bucket,
            object_name=object_name,
            headers={"Content-Type": content_type},
        )

    def get_presigned_upload_part_url(
        self,
        bucket: str,
        object_name: str,
        upload_id: str,
        part_number: int,
        expires_seconds: int = 7200,
    ) -> str:
        """Generate a presigned PUT URL for a single multipart upload part."""
        return self.public_client.get_presigned_url(
            "PUT",
            bucket_name=bucket,
            object_name=object_name,
            expires=timedelta(seconds=expires_seconds),
            extra_query_params={
                "uploadId": upload_id,
                "partNumber": str(part_number),
            },
        )

    def complete_multipart_upload(
        self,
        bucket: str,
        object_name: str,
        upload_id: str,
        parts: list[tuple[int, str]],
    ) -> str:
        """Complete an S3 multipart upload from (part_number, etag) pairs."""
        sorted_parts = sorted(parts, key=lambda item: item[0])
        minio_parts = [
            Part(part_number, etag.strip().strip('"'))
            for part_number, etag in sorted_parts
        ]
        result = self.client._complete_multipart_upload(
            bucket_name=bucket,
            object_name=object_name,
            upload_id=upload_id,
            parts=minio_parts,
        )
        return result.etag or ""

    def abort_multipart_upload(
        self,
        bucket: str,
        object_name: str,
        upload_id: str,
    ) -> None:
        """Abort an S3 multipart upload, ignoring missing upload or key errors."""
        try:
            self.client._abort_multipart_upload(
                bucket_name=bucket,
                object_name=object_name,
                upload_id=upload_id,
            )
        except S3Error as exc:
            if exc.code in _IGNORED_ABORT_CODES:
                logger.debug(
                    "Ignoring missing multipart upload during abort: %s/%s (%s, %s)",
                    bucket,
                    object_name,
                    upload_id,
                    exc.code,
                )
                return
            raise

    def stat_object_size(self, bucket: str, object_name: str) -> int:
        """Return object size in bytes using stat_object."""
        stat = self.client.stat_object(bucket_name=bucket, object_name=object_name)
        return int(stat.size or 0)

    @staticmethod
    def _get_content_type(file_path: str) -> str:
        ext = os.path.splitext(file_path)[1].lower()
        return _CONTENT_TYPES.get(ext, "application/octet-stream")


@lru_cache(maxsize=1)
def get_minio_service() -> MinIOService:
    return MinIOService()
