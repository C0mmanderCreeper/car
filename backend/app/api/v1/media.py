import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.media import (
    AssetRead,
    AssetUpdate,
    FolderCreate,
    FolderRead,
    FolderUpdate,
)
from app.services import media_service
from app.services.media_service import MediaError
from app.services.storage import Storage, get_storage

router = APIRouter()


_CODE_TO_STATUS = {
    errors.MEDIA_FOLDER_NOT_FOUND: status.HTTP_404_NOT_FOUND,
    errors.MEDIA_ASSET_NOT_FOUND: status.HTTP_404_NOT_FOUND,
    errors.MEDIA_FOLDER_CYCLE: status.HTTP_400_BAD_REQUEST,
    errors.MEDIA_UNSUPPORTED_TYPE: status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
    errors.MEDIA_FILE_TOO_LARGE: status.HTTP_413_CONTENT_TOO_LARGE,
    errors.MEDIA_EMPTY_FILE: status.HTTP_400_BAD_REQUEST,
}


def _http(exc: MediaError) -> HTTPException:
    return HTTPException(
        status_code=_CODE_TO_STATUS.get(exc.code, status.HTTP_400_BAD_REQUEST),
        detail=exc.code,
    )


# ─── Folders ──────────────────────────────────────────────────────────────


@router.get("/folders", response_model=list[FolderRead])
async def list_folders(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[FolderRead]:
    folders = await media_service.list_folders(db, current_user.id)
    return [FolderRead.model_validate(f) for f in folders]


@router.post("/folders", response_model=FolderRead, status_code=status.HTTP_201_CREATED)
async def create_folder(
    payload: FolderCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FolderRead:
    try:
        folder = await media_service.create_folder(
            db, current_user.id, payload.name, payload.parent_id
        )
    except MediaError as exc:
        raise _http(exc) from exc
    return FolderRead.model_validate(folder)


@router.patch("/folders/{folder_id}", response_model=FolderRead)
async def update_folder(
    folder_id: uuid.UUID,
    payload: FolderUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FolderRead:
    # `parent_id` present in the body (even as null) means "move"; absent means
    # "leave where it is". model_fields_set distinguishes the two.
    move = "parent_id" in payload.model_fields_set
    try:
        folder = await media_service.update_folder(
            db, current_user.id, folder_id, payload.name, payload.parent_id, move
        )
    except MediaError as exc:
        raise _http(exc) from exc
    return FolderRead.model_validate(folder)


@router.delete("/folders/{folder_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_folder(
    folder_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> None:
    try:
        await media_service.delete_folder(db, storage, current_user.id, folder_id)
    except MediaError as exc:
        raise _http(exc) from exc


# ─── Assets ───────────────────────────────────────────────────────────────


@router.get("", response_model=list[AssetRead])
async def list_assets(
    folder_id: uuid.UUID | None = None,
    unfiled: bool = False,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AssetRead]:
    """List assets. ``?folder_id=<id>`` restricts to one folder; ``?unfiled=true``
    returns root (folderless) assets; neither returns the whole library."""
    filter_folder = folder_id is not None or unfiled
    try:
        assets = await media_service.list_assets(
            db, current_user.id, folder_id, filter_folder
        )
    except MediaError as exc:
        raise _http(exc) from exc
    return [media_service.asset_read(a) for a in assets]


@router.post("/upload", response_model=AssetRead, status_code=status.HTTP_201_CREATED)
async def upload_asset(
    file: UploadFile = File(...),
    folder_id: uuid.UUID | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> AssetRead:
    data = await file.read()
    try:
        asset = await media_service.create_asset(
            db,
            storage,
            current_user.id,
            folder_id,
            file.filename or "untitled",
            file.content_type or "application/octet-stream",
            data,
        )
    except MediaError as exc:
        raise _http(exc) from exc
    return media_service.asset_read(asset)


@router.patch("/{asset_id}", response_model=AssetRead)
async def update_asset(
    asset_id: uuid.UUID,
    payload: AssetUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AssetRead:
    move = "folder_id" in payload.model_fields_set
    try:
        asset = await media_service.update_asset(
            db, current_user.id, asset_id, payload.filename, payload.folder_id, move
        )
    except MediaError as exc:
        raise _http(exc) from exc
    return media_service.asset_read(asset)


@router.delete("/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_asset(
    asset_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> None:
    try:
        await media_service.delete_asset(db, storage, current_user.id, asset_id)
    except MediaError as exc:
        raise _http(exc) from exc


@router.get("/{asset_id}/raw")
async def get_asset_raw(
    asset_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> StreamingResponse:
    """Stream raw bytes. Intentionally unauthenticated: quiz players have no
    account, and slide JSON references this URL directly."""
    try:
        asset = await media_service.get_asset_unscoped(db, asset_id)
    except MediaError as exc:
        raise _http(exc) from exc
    return StreamingResponse(
        storage.stream(asset.object_key),
        media_type=asset.content_type,
        headers={
            "Content-Length": str(asset.size_bytes),
            "Cache-Control": "public, max-age=31536000, immutable",
            "Accept-Ranges": "none",
        },
    )
