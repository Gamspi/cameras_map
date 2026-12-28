FROM python:3.12-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    POETRY_NO_INTERACTION=1 \
    POETRY_VIRTUALENVS_IN_PROJECT=true

WORKDIR /app

RUN pip install "poetry>=2.0,<3.0"

COPY pyproject.toml poetry.lock* ./

RUN poetry install --only main --no-root

FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH" \
    PYTHONPATH="/app:/app/src" \
    UPLOAD_TMP_DIR="/tmp/video_uploads"

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --system app \
    && useradd --system --gid app --home-dir /app appuser

COPY --from=builder --chown=appuser:app /app/.venv /app/.venv

COPY --chown=appuser:app src/ ./src/
COPY --chown=appuser:app scripts/ ./scripts/
COPY --chown=appuser:app alembic/ ./alembic/
COPY --chown=appuser:app alembic.ini ./
COPY --chown=appuser:app entrypoint.sh ./

RUN sed -i 's/\r$//' entrypoint.sh \
    && chmod +x entrypoint.sh \
    && mkdir -p "${UPLOAD_TMP_DIR}" \
    && chown appuser:app /app "${UPLOAD_TMP_DIR}"

USER appuser

ENTRYPOINT ["./entrypoint.sh"]
