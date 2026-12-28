from celery import Celery
from celery.signals import worker_process_init

from core.config import get_celery_settings, settings
from core.database import sync_engine

celery_settings = get_celery_settings()

celery_app = Celery(
    "video_analytics",
    broker=celery_settings.CELERY_BROKER_URL,
    backend=celery_settings.CELERY_RESULT_BACKEND,
    include=["tasks.video_processing", "tasks.analyses"],
    broker_connection_retry_on_startup=True,
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone=settings.APP_TIMEZONE,
    enable_utc=True,
)

celery_app.autodiscover_tasks(["tasks.video_processing", "tasks.analyses"])


@worker_process_init.connect
def _dispose_db_engine_after_fork(**_kwargs) -> None:
    """Dispose pooled SQLAlchemy connections inherited across Celery prefork."""
    sync_engine.dispose()
