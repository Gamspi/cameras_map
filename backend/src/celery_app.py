from celery import Celery

from core.config import get_celery_settings, settings

celery_settings = get_celery_settings()

celery_app = Celery(
    "video_analytics",
    broker=celery_settings.CELERY_BROKER_URL,
    backend=celery_settings.CELERY_RESULT_BACKEND,
    include=["tasks.video_processing"],
    broker_connection_retry_on_startup=True,
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone=settings.APP_TIMEZONE,
    enable_utc=True,
)

# Registered task packages (add "tasks.analyses" in Stage 5).
celery_app.autodiscover_tasks(["tasks.video_processing"])
