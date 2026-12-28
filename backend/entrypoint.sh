#!/bin/sh
set -e

if [ "$#" -gt 0 ]; then
    exec "$@"
fi

echo "Applying database migrations..."
alembic upgrade head

echo "Initializing MinIO buckets..."
python scripts/init_minio.py

echo "Seeding cameras..."
python scripts/seed_cameras.py

echo "Starting API server..."
exec uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}" ${UVICORN_RELOAD:+--reload}
