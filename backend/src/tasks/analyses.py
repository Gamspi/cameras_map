import logging
import random
import time
import uuid
from contextlib import AbstractContextManager
from datetime import datetime, timezone
from typing import Any, Callable

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from celery_app import celery_app
from core.config import settings
from core.database import get_sync_db
from data.models.analysis import Analysis, AnalysisStatus, AnalysisType
from data.models.video import Video
from domain.services.events_service import publish_event_sync

logger = logging.getLogger("tasks.analyses")

SessionFactoryFn = Callable[[], AbstractContextManager[Session]]


def generate_analysis_result(analysis_type: AnalysisType) -> dict[str, Any]:
    """Generate simulated JSON result payload for traffic or speed analysis."""
    normalized_type = (
        analysis_type
        if isinstance(analysis_type, AnalysisType)
        else AnalysisType(analysis_type)
    )
    if normalized_type == AnalysisType.TRAFFIC:
        by_class = {
            "car": random.randint(40, 180),
            "truck": random.randint(5, 35),
            "bus": random.randint(2, 18),
            "motorcycle": random.randint(0, 15),
            "person": random.randint(3, 40),
        }
        return {"total": sum(by_class.values()), "by_class": by_class}

    if normalized_type == AnalysisType.SPEED:
        min_speed = round(random.uniform(18.0, 42.0), 1)
        avg_speed = round(random.uniform(max(min_speed + 8.0, 45.0), 78.0), 1)
        max_speed = round(random.uniform(max(avg_speed + 12.0, 82.0), 124.0), 1)
        return {
            "avg_speed_kmh": avg_speed,
            "max_speed_kmh": max_speed,
            "min_speed_kmh": min_speed,
            "unit": "km/h",
            "samples": random.randint(25, 160),
        }

    raise ValueError(f"Unsupported analysis type: {analysis_type!r}")


def _build_analysis_event_payload(
    *,
    analysis_id: int,
    video_id: int,
    camera_id: uuid.UUID,
    analysis_type: AnalysisType | str,
    status: AnalysisStatus,
    result: dict[str, Any] | None = None,
    error: str | None = None,
    finished_at: datetime | None = None,
) -> dict[str, Any]:
    type_value = (
        analysis_type.value if hasattr(analysis_type, "value") else str(analysis_type)
    )
    return {
        "id": analysis_id,
        "video_id": video_id,
        "camera_id": str(camera_id),
        "type": type_value,
        "status": status.value,
        "result": result,
        "error": error,
        "finished_at": finished_at.isoformat() if finished_at is not None else None,
    }


def execute_analysis(
    analysis_id: int,
    session_factory: SessionFactoryFn | None = None,
) -> bool:
    """Run a single analysis job with atomic status transitions and SSE events."""
    make_session = session_factory if session_factory is not None else get_sync_db

    with make_session() as session:
        stmt = (
            select(Analysis.id, Analysis.video_id, Analysis.type, Video.camera_id)
            .join(Video, Analysis.video_id == Video.id)
            .where(Analysis.id == analysis_id)
        )
        row = session.execute(stmt).first()
        if row is None:
            logger.info("Analysis %s not found; skipping", analysis_id)
            return False

        _, video_id, analysis_type, camera_id = row

        start_upd = (
            update(Analysis)
            .where(
                Analysis.id == analysis_id,
                Analysis.status == AnalysisStatus.QUEUED,
            )
            .values(status=AnalysisStatus.RUN)
        )
        start_result = session.execute(start_upd)
        if start_result.rowcount == 0:
            session.rollback()
            logger.info(
                "Analysis %s is no longer queued (or was deleted); skipping",
                analysis_id,
            )
            return False

        session.commit()

    publish_event_sync(
        "analysis.updated",
        _build_analysis_event_payload(
            analysis_id=analysis_id,
            video_id=video_id,
            camera_id=camera_id,
            analysis_type=analysis_type,
            status=AnalysisStatus.RUN,
            result=None,
            error=None,
            finished_at=None,
        ),
    )

    try:
        if settings.ANALYSIS_SIM_MAX_SEC > 0:
            low = max(
                0.0,
                min(settings.ANALYSIS_SIM_MIN_SEC, settings.ANALYSIS_SIM_MAX_SEC),
            )
            high = max(low, settings.ANALYSIS_SIM_MAX_SEC)
            time.sleep(random.uniform(low, high))

        analysis_result = generate_analysis_result(analysis_type)
        finished_at = datetime.now(timezone.utc)

        with make_session() as session:
            done_upd = (
                update(Analysis)
                .where(Analysis.id == analysis_id)
                .values(
                    status=AnalysisStatus.DONE,
                    result=analysis_result,
                    error=None,
                    finished_at=finished_at,
                )
            )
            done_result = session.execute(done_upd)
            if done_result.rowcount == 0:
                session.rollback()
                logger.info(
                    "Analysis %s was deleted while running; skipping result save",
                    analysis_id,
                )
                return False

            session.commit()

        publish_event_sync(
            "analysis.updated",
            _build_analysis_event_payload(
                analysis_id=analysis_id,
                video_id=video_id,
                camera_id=camera_id,
                analysis_type=analysis_type,
                status=AnalysisStatus.DONE,
                result=analysis_result,
                error=None,
                finished_at=finished_at,
            ),
        )
        return True
    except Exception as exc:
        error_text = (str(exc).strip() or exc.__class__.__name__)[:1000]
        logger.exception("Failed executing analysis %s: %s", analysis_id, error_text)

        finished_at = datetime.now(timezone.utc)
        updated = False
        try:
            with make_session() as session:
                err_upd = (
                    update(Analysis)
                    .where(Analysis.id == analysis_id)
                    .values(
                        status=AnalysisStatus.ERROR,
                        error=error_text,
                        finished_at=finished_at,
                    )
                )
                err_result = session.execute(err_upd)
                if err_result.rowcount == 0:
                    session.rollback()
                    logger.info(
                        "Analysis %s was deleted before error status could be saved",
                        analysis_id,
                    )
                else:
                    session.commit()
                    updated = True
        except Exception as db_exc:
            logger.exception(
                "Failed to persist error status for analysis %s: %s",
                analysis_id,
                db_exc,
            )

        if updated:
            publish_event_sync(
                "analysis.updated",
                _build_analysis_event_payload(
                    analysis_id=analysis_id,
                    video_id=video_id,
                    camera_id=camera_id,
                    analysis_type=analysis_type,
                    status=AnalysisStatus.ERROR,
                    result=None,
                    error=error_text,
                    finished_at=finished_at,
                ),
            )
        return False


@celery_app.task(name="tasks.analyses.run_analysis_task")
def run_analysis_task(analysis_id: int) -> bool:
    """Celery entrypoint for running a simulated traffic or speed analysis."""
    return execute_analysis(analysis_id)
