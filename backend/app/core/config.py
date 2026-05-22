from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://car:car@db:5432/car"
    redis_url: str = "redis://redis:6379"

    minio_endpoint: str = "minio:9000"
    minio_access_key: str = "minioadmin"
    minio_secret_key: str = "minioadmin"
    minio_bucket: str = "car-media"
    minio_secure: bool = False

    # Public, browser-reachable base URL of this backend. Stored media `src`
    # values are built against it (e.g. ".../api/v1/media/{id}/raw") so that
    # saved slides keep working for anonymous players. In dev this is the host
    # mapping (localhost:8000), not the in-network "backend:8000".
    api_base_url: str = "http://localhost:8000"

    # Hard cap on a single upload, in bytes (default 100 MB). Self-hosters can
    # raise it via MEDIA_MAX_UPLOAD_BYTES.
    media_max_upload_bytes: int = 100 * 1024 * 1024

    jwt_secret: str = "changeme"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 15
    jwt_refresh_token_expire_days: int = 7


settings = Settings()
