import logging
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT_DIR / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from minio import Minio

from core.config import get_minio_settings
from core.logging_config import setup_logging
from storage.minio_service import _normalize_endpoint

logger = logging.getLogger("scripts.init_minio")


def init_minio() -> None:
    """Idempotently create required MinIO buckets."""
    cfg = get_minio_settings()
    endpoint, secure = _normalize_endpoint(cfg.MINIO_ENDPOINT, cfg.MINIO_SECURE)
    client = Minio(
        endpoint=endpoint,
        access_key=cfg.MINIO_ACCESS_KEY,
        secret_key=cfg.MINIO_SECRET_KEY,
        secure=secure,
        region="us-east-1",
    )

    buckets = (cfg.MINIO_BUCKET_VIDEOS, cfg.MINIO_BUCKET_FRAMES)
    for bucket in buckets:
        if client.bucket_exists(bucket):
            logger.info("MinIO bucket '%s' already exists", bucket)
        else:
            client.make_bucket(bucket)
            logger.info("Created MinIO bucket '%s'", bucket)


if __name__ == "__main__":
    setup_logging()
    init_minio()
