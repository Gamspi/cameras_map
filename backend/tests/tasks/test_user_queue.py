import threading
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any, Generator

from sqlalchemy.sql.dml import Update

import tasks.video_processing as vp
from data.models.video import TimeOfDay, TracingStatus
from domain.services.media_service import VideoProbeResult


class FakeRedis:
    """Thread-safe minimal Redis mock supporting NX/EX lock and Lua compare-and-delete."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._values: dict[str, str] = {}

    def set(self, key: str, value: str, ex: int | None = None, nx: bool = False) -> bool:
        with self._lock:
            if nx and key in self._values:
                return False
            self._values[key] = value
            return True

    def eval(self, script: str, numkeys: int, key: str, token: str) -> int:
        with self._lock:
            if self._values.get(key) == token:
                del self._values[key]
                return 1
            return 0


class FakeResult:
    def __init__(self, rows: list[Any] | None = None, rowcount: int = 0) -> None:
        self._rows = rows or []
        self.rowcount = rowcount

    def scalar_one_or_none(self) -> Any:
        if not self._rows:
            return None
        return self._rows[0]

    def all(self) -> list[Any]:
        return list(self._rows)


class FakeVideoStore:
    """Thread-safe in-memory store simulating Video table operations for queue tests."""

    def __init__(self, videos: list[SimpleNamespace] | None = None) -> None:
        self._lock = threading.RLock()
        self.videos: dict[int, SimpleNamespace] = {}
        for v in videos or []:
            self.videos[v.id] = v

    def add(self, video: SimpleNamespace) -> None:
        with self._lock:
            self.videos[video.id] = video

    def delete(self, video_id: int) -> None:
        with self._lock:
            self.videos.pop(video_id, None)

    def get(self, video_id: int) -> SimpleNamespace | None:
        with self._lock:
            return self.videos.get(video_id)

    def queued_for(self, author_id: uuid.UUID) -> list[SimpleNamespace]:
        with self._lock:
            items = [
                v
                for v in self.videos.values()
                if v.author_id == author_id and v.tracing_status == TracingStatus.QUEUED
            ]
            items.sort(key=lambda v: (v.uploaded_at, v.id))
            return items

    @contextmanager
    def session(self) -> Generator["FakeSession", None, None]:
        yield FakeSession(self)


class FakeSession:
    def __init__(self, store: FakeVideoStore) -> None:
        self._store = store

    def execute(self, stmt: Any) -> FakeResult:
        compiled = stmt.compile()
        params = compiled.params

        if isinstance(stmt, Update):
            with self._store._lock:
                target_id = params.get("id_1")
                if target_id is None:
                    # Fallback for param naming variation
                    for key, val in params.items():
                        if key.startswith("id_"):
                            target_id = val
                            break
                video = self._store.videos.get(target_id)
                if video is None:
                    return FakeResult(rowcount=0)

                expected_status = params.get("tracing_status_1")
                if expected_status is not None and video.tracing_status != expected_status:
                    return FakeResult(rowcount=0)

                for col_key, val_expr in stmt._values.items():
                    col_name = col_key.name if hasattr(col_key, "name") else str(col_key)
                    value = val_expr.value if hasattr(val_expr, "value") else val_expr
                    setattr(video, col_name, value)
                return FakeResult(rowcount=1)

        # SELECT statements
        author_id = params.get("author_id_1")
        queued = self._store.queued_for(author_id) if author_id is not None else []
        cols = list(stmt.selected_columns)

        if len(cols) == 1:
            return FakeResult(rows=[v.id for v in queued[:1]])
        if len(cols) == 2:
            return FakeResult(rows=[(v.id, v.camera_id) for v in queued])
        return FakeResult(rows=queued[:1])

    def commit(self) -> None:
        pass

    def rollback(self) -> None:
        pass


def _make_video(
    video_id: int,
    author_id: uuid.UUID,
    camera_id: uuid.UUID,
    uploaded_at: datetime,
    status: TracingStatus = TracingStatus.QUEUED,
) -> SimpleNamespace:
    return SimpleNamespace(
        id=video_id,
        author_id=author_id,
        camera_id=camera_id,
        file_key=f"videos/{camera_id}/{video_id}.mp4",
        frame_key=None,
        tracing_status=status,
        tracing_error=None,
        uploaded_at=uploaded_at,
        processing_started_at=None,
        processing_finished_at=None,
    )


def test_fifo_order_and_non_overlap_same_author(monkeypatch: Any) -> None:
    monkeypatch.setattr(vp, "publish_event_sync", lambda event, data: None)

    author_id = uuid.uuid4()
    camera_id = uuid.uuid4()
    base = datetime(2026, 6, 1, 10, 0, 0, tzinfo=timezone.utc)
    store = FakeVideoStore(
        [
            _make_video(3, author_id, camera_id, base + timedelta(seconds=2)),
            _make_video(1, author_id, camera_id, base),
            _make_video(2, author_id, camera_id, base + timedelta(seconds=1)),
        ]
    )
    redis_client = FakeRedis()
    processed_order: list[int] = []
    active_lock = threading.Lock()
    active_count = 0
    max_active = 0
    dispatched: list[str] = []

    def processor(vid: int, aid: uuid.UUID, cid: uuid.UUID, fk: str) -> None:
        nonlocal active_count, max_active
        with active_lock:
            active_count += 1
            max_active = max(max_active, active_count)
        try:
            time.sleep(0.04)
            processed_order.append(vid)
            video = store.get(vid)
            if video is not None:
                video.tracing_status = TracingStatus.DONE
        finally:
            with active_lock:
                active_count -= 1

    results: list[int] = []

    def worker() -> None:
        count = vp.drain_user_queue(
            str(author_id),
            redis_client=redis_client,
            processor=processor,
            session_factory=store.session,
            dispatch_fn=dispatched.append,
        )
        results.append(count)

    t1 = threading.Thread(target=worker)
    t2 = threading.Thread(target=worker)
    t1.start()
    t2.start()
    t1.join()
    t2.join()

    assert processed_order == [1, 2, 3]
    assert max_active == 1
    assert sum(results) == 3
    assert dispatched == []


def test_parallel_processing_different_authors(monkeypatch: Any) -> None:
    monkeypatch.setattr(vp, "publish_event_sync", lambda event, data: None)

    author_a = uuid.uuid4()
    author_b = uuid.uuid4()
    camera_id = uuid.uuid4()
    now = datetime(2026, 6, 1, 10, 0, 0, tzinfo=timezone.utc)
    store = FakeVideoStore(
        [
            _make_video(10, author_a, camera_id, now),
            _make_video(20, author_b, camera_id, now),
        ]
    )
    redis_client = FakeRedis()
    barrier = threading.Barrier(2, timeout=2.0)
    both_entered = False

    def processor(vid: int, aid: uuid.UUID, cid: uuid.UUID, fk: str) -> None:
        nonlocal both_entered
        barrier.wait()
        both_entered = True
        video = store.get(vid)
        if video is not None:
            video.tracing_status = TracingStatus.DONE

    t1 = threading.Thread(
        target=vp.drain_user_queue,
        args=(str(author_a),),
        kwargs={
            "redis_client": redis_client,
            "processor": processor,
            "session_factory": store.session,
            "dispatch_fn": lambda aid: None,
        },
    )
    t2 = threading.Thread(
        target=vp.drain_user_queue,
        args=(str(author_b),),
        kwargs={
            "redis_client": redis_client,
            "processor": processor,
            "session_factory": store.session,
            "dispatch_fn": lambda aid: None,
        },
    )
    t1.start()
    t2.start()
    t1.join()
    t2.join()

    assert both_entered is True


def test_double_check_redispatches_when_row_appears_before_unlock(monkeypatch: Any) -> None:
    monkeypatch.setattr(vp, "publish_event_sync", lambda event, data: None)

    author_id = uuid.uuid4()
    camera_id = uuid.uuid4()
    base = datetime(2026, 6, 1, 10, 0, 0, tzinfo=timezone.utc)
    store = FakeVideoStore([_make_video(1, author_id, camera_id, base)])
    redis_client = FakeRedis()
    dispatched: list[str] = []

    def processor(vid: int, aid: uuid.UUID, cid: uuid.UUID, fk: str) -> None:
        video = store.get(vid)
        if video is not None:
            video.tracing_status = TracingStatus.DONE

    original_release = vp.release_user_video_lock

    def release_with_race(client: Any, aid: str, token: str) -> bool:
        # Simulate a new video committed right as the worker finishes and releases lock.
        store.add(_make_video(2, author_id, camera_id, base + timedelta(seconds=5)))
        return original_release(client, aid, token)

    # Force the while loop to exit before row 2 is added by checking only once on select.
    original_queued_for = store.queued_for
    calls = {"n": 0}

    def queued_once_then_real(aid: uuid.UUID) -> list[SimpleNamespace]:
        calls["n"] += 1
        return original_queued_for(aid)

    monkeypatch.setattr(vp, "release_user_video_lock", release_with_race)
    monkeypatch.setattr(store, "queued_for", queued_once_then_real)

    count = vp.drain_user_queue(
        str(author_id),
        redis_client=redis_client,
        processor=processor,
        session_factory=store.session,
        dispatch_fn=dispatched.append,
    )

    assert count == 1
    assert dispatched == [str(author_id)]


def test_process_single_video_cleans_orphan_frame_if_deleted_mid_processing(
    monkeypatch: Any,
) -> None:
    events: list[tuple[str, dict[str, Any]]] = []
    deleted_objects: list[tuple[str, str]] = []
    uploaded_objects: list[tuple[str, str]] = []

    class FakeMinio:
        def download_file(self, bucket: str, object_name: str, file_path: str) -> None:
            with open(file_path, "wb") as fh:
                fh.write(b"fake-video")

        def upload_file(
            self,
            bucket: str,
            object_name: str,
            file_path: str,
            content_type: str | None = None,
        ) -> None:
            uploaded_objects.append((bucket, object_name))

        def delete_file(self, bucket: str, object_name: str) -> None:
            deleted_objects.append((bucket, object_name))

        def get_presigned_get_url(
            self,
            bucket: str,
            object_name: str,
            expires_seconds: int = 3600,
            response_headers: dict[str, str] | None = None,
        ) -> str:
            return f"http://localhost:9000/{bucket}/{object_name}"

    author_id = uuid.uuid4()
    camera_id = uuid.uuid4()
    # Empty store simulates the video having been deleted before DB update.
    store = FakeVideoStore([])

    monkeypatch.setattr(vp, "get_minio_service", lambda: FakeMinio())
    monkeypatch.setattr(vp, "get_sync_db", store.session)
    monkeypatch.setattr(vp, "publish_event_sync", lambda e, d: events.append((e, d)))
    monkeypatch.setattr(
        vp,
        "probe_video",
        lambda path, timeout=30: VideoProbeResult(
            duration_sec=5.0,
            width=1280,
            height=720,
            fps=25.0,
            creation_time=None,
        ),
    )

    def fake_extract(video_path: str, output_jpg_path: str, timeout: int = 60) -> None:
        with open(output_jpg_path, "wb") as fh:
            fh.write(b"fake-jpeg")

    monkeypatch.setattr(vp, "extract_first_frame", fake_extract)
    monkeypatch.setattr(
        vp, "detect_time_of_day", lambda img, ct, tz_name="Europe/Moscow": TimeOfDay.DAY
    )
    monkeypatch.setattr(vp.settings, "TRACING_SIM_MIN_SEC", 0.0)
    monkeypatch.setattr(vp.settings, "TRACING_SIM_MAX_SEC", 0.0)

    vp.process_single_video(
        video_id=999,
        author_id=author_id,
        camera_id=camera_id,
        file_key=f"videos/{camera_id}/999.mp4",
    )

    expected_frame_key = f"frames/{camera_id}/999.jpg"
    assert uploaded_objects == [("frames", expected_frame_key)]
    assert deleted_objects == [("frames", expected_frame_key)]
    assert events == []
