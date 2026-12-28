from functools import lru_cache
from typing import Literal

from pydantic import PostgresDsn
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PORT: int = 8000
    DEBUG: bool = False
    ENVIRONMENT: Literal["development", "staging", "production"] = "development"
    APP_NAME: str = "Video Analytics & Camera Map"
    API_V1_PREFIX: str = "/api/v1"
    LOG_LEVEL: str = "INFO"
    DOCS_URL: str = "/docs"
    REDOC_URL: str = "/redoc"
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://localhost"]
    APP_TIMEZONE: str = "Europe/Moscow"
    VERSION: str = "1.0.0"

    # PostgreSQL
    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_USER: str = "postgres"
    DB_PASSWORD: str = "postgres"
    DB_NAME: str = "video_analytics"
    DATABASE_POOL_SIZE: int = 20

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # JWT
    JWT_SECRET_KEY: str = "dev-secret-key-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # Video upload & processing
    MAX_VIDEO_SIZE_BYTES: int = 2147483648
    UPLOAD_TMP_DIR: str = "/tmp/video_uploads"
    FFPROBE_TIMEOUT_SEC: int = 30
    FFMPEG_TIMEOUT_SEC: int = 60
    TRACING_SIM_MIN_SEC: float = 3.0
    TRACING_SIM_MAX_SEC: float = 6.0
    ANALYSIS_SIM_MIN_SEC: float = 2.0
    ANALYSIS_SIM_MAX_SEC: float = 5.0

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    @property
    def is_dev(self) -> bool:
        return not self.is_production

    @property
    def ASYNC_DATABASE_URL(self) -> str:
        url = PostgresDsn.build(
            scheme="postgresql+asyncpg",
            username=self.DB_USER,
            password=self.DB_PASSWORD,
            host=self.DB_HOST,
            port=self.DB_PORT,
            path=self.DB_NAME,
        )
        return str(url)

    @property
    def SYNC_DATABASE_URL(self) -> str:
        url = PostgresDsn.build(
            scheme="postgresql+psycopg",
            username=self.DB_USER,
            password=self.DB_PASSWORD,
            host=self.DB_HOST,
            port=self.DB_PORT,
            path=self.DB_NAME,
        )
        return str(url)


class MinIOSettings(BaseSettings):
    MINIO_ENDPOINT: str = "localhost:9000"
    MINIO_PUBLIC_ENDPOINT: str = "localhost:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_SECURE: bool = False
    MINIO_BUCKET_VIDEOS: str = "videos"
    MINIO_BUCKET_FRAMES: str = "frames"

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=False,
        extra="ignore",
    )


class CelerySettings(BaseSettings):
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"
    CELERY_CONCURRENCY: int = 4

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


@lru_cache(maxsize=1)
def get_minio_settings() -> MinIOSettings:
    return MinIOSettings()


@lru_cache(maxsize=1)
def get_celery_settings() -> CelerySettings:
    return CelerySettings()


settings = get_settings()
