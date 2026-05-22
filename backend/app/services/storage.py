"""Object storage abstraction.

Media bytes live in MinIO (S3-compatible) in production. The rest of the app
depends only on the :class:`Storage` interface, so tests can swap in an
in-memory fake without a running MinIO. Resolve the active backend via the
``get_storage`` FastAPI dependency.

The MinIO Python SDK is synchronous; its network calls are pushed to a thread
so they never block the event loop. ``stream`` returns a *sync* generator,
which FastAPI's ``StreamingResponse`` iterates in a threadpool.
"""
import asyncio
from abc import ABC, abstractmethod
from collections.abc import Iterator

from minio import Minio

from app.core.config import settings


class Storage(ABC):
    @abstractmethod
    async def put(self, key: str, data: bytes, content_type: str) -> None: ...

    @abstractmethod
    async def delete(self, key: str) -> None: ...

    @abstractmethod
    def stream(self, key: str, chunk_size: int = 64 * 1024) -> Iterator[bytes]:
        """Yield the object's bytes. Sync generator: safe for StreamingResponse."""


class MinioStorage(Storage):
    def __init__(self) -> None:
        self._client = Minio(
            settings.minio_endpoint,
            access_key=settings.minio_access_key,
            secret_key=settings.minio_secret_key,
            secure=settings.minio_secure,
        )
        self._bucket = settings.minio_bucket
        self._bucket_ready = False

    def _ensure_bucket(self) -> None:
        if self._bucket_ready:
            return
        if not self._client.bucket_exists(self._bucket):
            self._client.make_bucket(self._bucket)
        self._bucket_ready = True

    def _put_sync(self, key: str, data: bytes, content_type: str) -> None:
        import io

        self._ensure_bucket()
        self._client.put_object(
            self._bucket,
            key,
            io.BytesIO(data),
            length=len(data),
            content_type=content_type,
        )

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        await asyncio.to_thread(self._put_sync, key, data, content_type)

    async def delete(self, key: str) -> None:
        await asyncio.to_thread(self._client.remove_object, self._bucket, key)

    def stream(self, key: str, chunk_size: int = 64 * 1024) -> Iterator[bytes]:
        response = self._client.get_object(self._bucket, key)
        try:
            yield from response.stream(chunk_size)
        finally:
            response.close()
            response.release_conn()


class InMemoryStorage(Storage):
    """Test/dev fake. Not persistent."""

    def __init__(self) -> None:
        self._objects: dict[str, bytes] = {}

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        self._objects[key] = data

    async def delete(self, key: str) -> None:
        self._objects.pop(key, None)

    def stream(self, key: str, chunk_size: int = 64 * 1024) -> Iterator[bytes]:
        data = self._objects.get(key, b"")
        for i in range(0, len(data), chunk_size):
            yield data[i : i + chunk_size]


# Lazily-built singleton so importing this module doesn't open a MinIO
# connection (which would break tests and `alembic` runs that never touch
# storage). Overridden in tests via FastAPI dependency_overrides.
_storage: Storage | None = None


def get_storage() -> Storage:
    global _storage
    if _storage is None:
        _storage = MinioStorage()
    return _storage
