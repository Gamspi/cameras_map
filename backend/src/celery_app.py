from celery import Celery

from core.config import get_celery_settings, settings

celery_settings = get_celery_settings()

celery_app = Celery(
    "video_analytics",
    broker=celery_settings.CELERY_BROKER_URL,
    backend=celery_settings.CELERY_RESULT_BACKEND,
    broker_connection_retry_on_startup=True,
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone=settings.APP_TIMEZONE,
    enable_utc=True,
)

# Task packages will be registered here in Stages 4 and 5:
# ["tasks.video_processing", "tasks.analyses"]
celery_app.autodiscover_tasks([])
