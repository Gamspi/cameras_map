import uuid
from contextlib import contextmanager
from types import SimpleNamespace
from typing import Any, Generator

import pytest
from sqlalchemy.sql.dml import Update

import tasks.analyses as ta
from data.models.analysis import AnalysisStatus, AnalysisType


class FakeResult:
    def __init__(self, rows: list[Any] | None = None, rowcount: int = 0) -> None:
        self._rows = rows or []
        self.rowcount = rowcount

    def first(self) -> Any:
        if not self._rows:
            return None
        return self._rows[0]


class FakeAnalysisStore:
    """In-memory store simulating Analysis joined with Video for task tests."""

    def __init__(
        self,
        analysis: SimpleNamespace | None = None,
        camera_id: uuid.UUID | None = None,
        *,
        delete_on_done_update: bool = False,
    ) -> None:
        self.analyses: dict[int, SimpleNamespace] = {}
        self.camera_ids: dict[int, uuid.UUID] = {}
        self.delete_on_done_update = delete_on_done_update
        self.commit_count = 0
        self.rollback_count = 0
        if analysis is not None:
            self.analyses[analysis.id] = analysis
            self.camera_ids[analysis.id] = camera_id or uuid.uuid4()

    @contextmanager
    def session(self) -> Generator["FakeSession", None, None]:
        yield FakeSession(self)


class FakeSession:
    def __init__(self, store: FakeAnalysisStore) -> None:
        self._store = store

    def execute(self, stmt: Any) -> FakeResult:
        compiled = stmt.compile()
        params = compiled.params

        if isinstance(stmt, Update):
            target_id = params.get("id_1")
            if target_id is None:
                for key, val in params.items():
                    if key.startswith("id_"):
                        target_id = val
                        break

            analysis = self._store.analyses.get(target_id)
            if analysis is None:
                return FakeResult(rowcount=0)

            expected_status = params.get("status_1")
            if expected_status is not None and analysis.status != expected_status:
                return FakeResult(rowcount=0)

            if (
                self._store.delete_on_done_update
                and expected_status is None
                and params.get("status") == AnalysisStatus.DONE
            ):
                del self._store.analyses[target_id]
                return FakeResult(rowcount=0)

            for col_key, val_expr in stmt._values.items():
                col_name = col_key.name if hasattr(col_key, "name") else str(col_key)
                value = val_expr.value if hasattr(val_expr, "value") else val_expr
                setattr(analysis, col_name, value)
            return FakeResult(rowcount=1)

        # SELECT Analysis.id, Analysis.video_id, Analysis.type, Video.camera_id
        target_id = params.get("id_1")
        analysis = self._store.analyses.get(target_id)
        if analysis is None:
            return FakeResult(rows=[])
        return FakeResult(
            rows=[
                (
                    analysis.id,
                    analysis.video_id,
                    analysis.type,
                    self._store.camera_ids[analysis.id],
                )
            ]
        )

    def commit(self) -> None:
        self._store.commit_count += 1

    def rollback(self) -> None:
        self._store.rollback_count += 1


def _make_analysis(
    analysis_id: int = 1,
    video_id: int = 100,
    analysis_type: AnalysisType = AnalysisType.TRAFFIC,
    status: AnalysisStatus = AnalysisStatus.QUEUED,
) -> SimpleNamespace:
    return SimpleNamespace(
        id=analysis_id,
        video_id=video_id,
        type=analysis_type,
        status=status,
        result=None,
        error=None,
        finished_at=None,
    )


def test_generate_analysis_result_traffic_shape() -> None:
    result = ta.generate_analysis_result(AnalysisType.TRAFFIC)
    assert set(result.keys()) == {"total", "by_class"}
    by_class = result["by_class"]
    assert set(by_class.keys()) == {"car", "truck", "bus", "motorcycle", "person"}
    assert result["total"] == sum(by_class.values())
    assert 40 <= by_class["car"] <= 180
    assert 5 <= by_class["truck"] <= 35
    assert 2 <= by_class["bus"] <= 18
    assert 0 <= by_class["motorcycle"] <= 15
    assert 3 <= by_class["person"] <= 40


def test_generate_analysis_result_speed_shape() -> None:
    result = ta.generate_analysis_result(AnalysisType.SPEED)
    assert set(result.keys()) == {
        "avg_speed_kmh",
        "max_speed_kmh",
        "min_speed_kmh",
        "unit",
        "samples",
    }
    assert result["unit"] == "km/h"
    assert 18.0 <= result["min_speed_kmh"] <= 42.0
    assert 45.0 <= result["avg_speed_kmh"] <= 78.0
    assert 82.0 <= result["max_speed_kmh"] <= 124.0
    assert result["min_speed_kmh"] < result["avg_speed_kmh"] < result["max_speed_kmh"]
    assert 25 <= result["samples"] <= 160


def test_generate_analysis_result_rejects_invalid_type() -> None:
    with pytest.raises(ValueError):
        ta.generate_analysis_result("unknown")  # type: ignore[arg-type]


def test_execute_analysis_transitions_queued_to_run_to_done(monkeypatch: Any) -> None:
    events: list[tuple[str, dict[str, Any]]] = []
    camera_id = uuid.uuid4()
    analysis = _make_analysis(
        analysis_id=42,
        video_id=7,
        analysis_type=AnalysisType.TRAFFIC,
        status=AnalysisStatus.QUEUED,
    )
    store = FakeAnalysisStore(analysis, camera_id=camera_id)

    monkeypatch.setattr(ta, "publish_event_sync", lambda e, d: events.append((e, d)))
    monkeypatch.setattr(ta.settings, "ANALYSIS_SIM_MIN_SEC", 0.0)
    monkeypatch.setattr(ta.settings, "ANALYSIS_SIM_MAX_SEC", 0.0)

    ok = ta.execute_analysis(42, session_factory=store.session)

    assert ok is True
    assert analysis.status == AnalysisStatus.DONE
    assert analysis.result is not None
    assert "total" in analysis.result
    assert analysis.error is None
    assert analysis.finished_at is not None

    assert len(events) == 2
    assert events[0][0] == "analysis.updated"
    assert events[0][1] == {
        "id": 42,
        "video_id": 7,
        "camera_id": str(camera_id),
        "type": "traffic",
        "status": "run",
        "result": None,
        "error": None,
        "finished_at": None,
    }
    assert events[1][0] == "analysis.updated"
    assert events[1][1]["id"] == 42
    assert events[1][1]["video_id"] == 7
    assert events[1][1]["camera_id"] == str(camera_id)
    assert events[1][1]["type"] == "traffic"
    assert events[1][1]["status"] == "done"
    assert events[1][1]["result"] == analysis.result
    assert events[1][1]["error"] is None
    assert events[1][1]["finished_at"] is not None


def test_execute_analysis_missing_or_non_queued_returns_false(monkeypatch: Any) -> None:
    events: list[tuple[str, dict[str, Any]]] = []
    monkeypatch.setattr(ta, "publish_event_sync", lambda e, d: events.append((e, d)))

    empty_store = FakeAnalysisStore()
    assert ta.execute_analysis(999, session_factory=empty_store.session) is False
    assert events == []

    already_run = _make_analysis(analysis_id=5, status=AnalysisStatus.RUN)
    run_store = FakeAnalysisStore(already_run)
    assert ta.execute_analysis(5, session_factory=run_store.session) is False
    assert run_store.rollback_count == 1
    assert events == []


def test_execute_analysis_handles_deleted_mid_run(monkeypatch: Any) -> None:
    events: list[tuple[str, dict[str, Any]]] = []
    camera_id = uuid.uuid4()
    analysis = _make_analysis(
        analysis_id=10,
        video_id=20,
        analysis_type=AnalysisType.SPEED,
        status=AnalysisStatus.QUEUED,
    )
    store = FakeAnalysisStore(
        analysis,
        camera_id=camera_id,
        delete_on_done_update=True,
    )

    monkeypatch.setattr(ta, "publish_event_sync", lambda e, d: events.append((e, d)))
    monkeypatch.setattr(ta.settings, "ANALYSIS_SIM_MIN_SEC", 0.0)
    monkeypatch.setattr(ta.settings, "ANALYSIS_SIM_MAX_SEC", 0.0)

    ok = ta.execute_analysis(10, session_factory=store.session)

    assert ok is False
    assert 10 not in store.analyses
    assert store.rollback_count == 1
    # Only the initial "run" event was emitted; no "done" event after delete.
    assert len(events) == 1
    assert events[0][1]["status"] == "run"


def test_execute_analysis_handles_exception_sets_error(monkeypatch: Any) -> None:
    events: list[tuple[str, dict[str, Any]]] = []
    camera_id = uuid.uuid4()
    analysis = _make_analysis(
        analysis_id=77,
        video_id=88,
        analysis_type=AnalysisType.TRAFFIC,
        status=AnalysisStatus.QUEUED,
    )
    store = FakeAnalysisStore(analysis, camera_id=camera_id)

    def boom(_analysis_type: AnalysisType) -> dict[str, Any]:
        raise RuntimeError("Synthetic failure")

    monkeypatch.setattr(ta, "publish_event_sync", lambda e, d: events.append((e, d)))
    monkeypatch.setattr(ta, "generate_analysis_result", boom)
    monkeypatch.setattr(ta.settings, "ANALYSIS_SIM_MIN_SEC", 0.0)
    monkeypatch.setattr(ta.settings, "ANALYSIS_SIM_MAX_SEC", 0.0)

    ok = ta.execute_analysis(77, session_factory=store.session)

    assert ok is False
    assert analysis.status == AnalysisStatus.ERROR
    assert analysis.error == "Synthetic failure"
    assert analysis.finished_at is not None

    assert len(events) == 2
    assert events[0][1]["status"] == "run"
    assert events[1][1]["status"] == "error"
    assert events[1][1]["result"] is None
    assert events[1][1]["error"] == "Synthetic failure"
    assert events[1][1]["finished_at"] is not None
