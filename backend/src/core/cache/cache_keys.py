from uuid import UUID

CAMERAS_GEOJSON_HASH = "cameras:geojson:features"
CAMERAS_GEOJSON_READY = "cameras:geojson:ready"
CAMERAS_GEOJSON_WARMUP_LOCK = "lock:cameras:geojson:warmup"
EVENTS_CHANNEL = "events:broadcast"


def jwt_revoked_key(jti: str) -> str:
    return f"jwt:revoked:{jti}"


def user_video_lock_key(author_id: str | UUID) -> str:
    return f"lock:user_video:{author_id}"
