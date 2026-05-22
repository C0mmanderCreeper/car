"""Business logic for the media manager: folder tree + uploaded assets.

Mirrors the conventions in :mod:`app.services.quiz_service`: raises
:class:`MediaError` with a stable code, never owns HTTP concerns, and
collapses "not owned" into "not found" so IDs don't leak across users.

Folder deletion and subtree traversal are done explicitly in Python rather
than relying on DB ``ON DELETE CASCADE`` so behaviour is identical on Postgres
(production) and SQLite (test fixture, where FK cascades are off by default).
"""
import os
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import errors
from app.core.config import settings
from app.models.media import MediaAsset, MediaFolder
from app.schemas.media import AssetRead
from app.services.storage import Storage


class MediaError(Exception):
    """Media operation failure with a stable error code (see app.core.errors)."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


# ─── Helpers ────────────────────────────────────────────────────────────────


def kind_for_content_type(content_type: str) -> str:
    """Map a MIME type to a coarse media kind, rejecting anything else."""
    main = (content_type or "").split("/", 1)[0].strip().lower()
    if main in ("image", "video", "audio"):
        return main
    raise MediaError(errors.MEDIA_UNSUPPORTED_TYPE)


def asset_url(asset: MediaAsset) -> str:
    return f"{settings.api_base_url.rstrip('/')}/api/v1/media/{asset.id}/raw"


def asset_read(asset: MediaAsset) -> AssetRead:
    return AssetRead(
        id=asset.id,
        folder_id=asset.folder_id,
        filename=asset.filename,
        content_type=asset.content_type,
        kind=asset.kind,  # type: ignore[arg-type]
        size_bytes=asset.size_bytes,
        created_at=asset.created_at,
        url=asset_url(asset),
    )


# ─── Folders ──────────────────────────────────────────────────────────────


async def list_folders(db: AsyncSession, owner_id: uuid.UUID) -> list[MediaFolder]:
    result = await db.execute(
        select(MediaFolder).where(MediaFolder.owner_id == owner_id).order_by(MediaFolder.name)
    )
    return list(result.scalars())


async def get_folder(
    db: AsyncSession, owner_id: uuid.UUID, folder_id: uuid.UUID
) -> MediaFolder:
    result = await db.execute(
        select(MediaFolder).where(
            MediaFolder.id == folder_id, MediaFolder.owner_id == owner_id
        )
    )
    folder = result.scalar_one_or_none()
    if folder is None:
        raise MediaError(errors.MEDIA_FOLDER_NOT_FOUND)
    return folder


async def create_folder(
    db: AsyncSession, owner_id: uuid.UUID, name: str, parent_id: uuid.UUID | None
) -> MediaFolder:
    if parent_id is not None:
        await get_folder(db, owner_id, parent_id)  # validates existence + ownership
    folder = MediaFolder(owner_id=owner_id, name=name, parent_id=parent_id)
    db.add(folder)
    await db.commit()
    await db.refresh(folder)
    return folder


async def _is_descendant(
    folders: list[MediaFolder], candidate_id: uuid.UUID, ancestor_id: uuid.UUID
) -> bool:
    """True if ``candidate_id`` is ``ancestor_id`` or sits below it in the tree."""
    by_id = {f.id: f for f in folders}
    current: uuid.UUID | None = candidate_id
    while current is not None:
        if current == ancestor_id:
            return True
        parent = by_id.get(current)
        current = parent.parent_id if parent else None
    return False


async def update_folder(
    db: AsyncSession,
    owner_id: uuid.UUID,
    folder_id: uuid.UUID,
    name: str | None,
    parent_id: uuid.UUID | None,
    move: bool,
) -> MediaFolder:
    """Rename (``name``) and/or move (``move=True`` applies ``parent_id``,
    which may be ``None`` to move to the root)."""
    folder = await get_folder(db, owner_id, folder_id)
    if name is not None:
        folder.name = name
    if move:
        if parent_id is not None:
            new_parent = await get_folder(db, owner_id, parent_id)
            # A folder may not be moved into itself or one of its own
            # descendants — that would orphan the subtree in a cycle.
            all_folders = await list_folders(db, owner_id)
            if await _is_descendant(all_folders, new_parent.id, folder.id):
                raise MediaError(errors.MEDIA_FOLDER_CYCLE)
        folder.parent_id = parent_id
    await db.commit()
    await db.refresh(folder)
    return folder


async def _subtree_folder_ids(
    db: AsyncSession, owner_id: uuid.UUID, root_id: uuid.UUID
) -> list[uuid.UUID]:
    """All folder ids in the subtree rooted at ``root_id`` (inclusive)."""
    folders = await list_folders(db, owner_id)
    children: dict[uuid.UUID | None, list[uuid.UUID]] = {}
    for f in folders:
        children.setdefault(f.parent_id, []).append(f.id)

    collected: list[uuid.UUID] = []
    stack = [root_id]
    while stack:
        current = stack.pop()
        collected.append(current)
        stack.extend(children.get(current, []))
    return collected


async def delete_folder(
    db: AsyncSession, storage: Storage, owner_id: uuid.UUID, folder_id: uuid.UUID
) -> None:
    """Delete a folder, its subfolders, and every asset inside — including the
    underlying objects in storage."""
    await get_folder(db, owner_id, folder_id)  # ownership check
    subtree_ids = await _subtree_folder_ids(db, owner_id, folder_id)

    assets_result = await db.execute(
        select(MediaAsset).where(
            MediaAsset.owner_id == owner_id, MediaAsset.folder_id.in_(subtree_ids)
        )
    )
    assets = list(assets_result.scalars())
    for asset in assets:
        await storage.delete(asset.object_key)
        await db.delete(asset)

    # Delete folders deepest-first so a parent is never removed before its
    # children (matters when FK cascade is disabled, e.g. SQLite tests).
    folders_result = await db.execute(
        select(MediaFolder).where(
            MediaFolder.owner_id == owner_id, MediaFolder.id.in_(subtree_ids)
        )
    )
    folders = list(folders_result.scalars())
    depth = await _depths(db, owner_id)
    for folder in sorted(folders, key=lambda f: depth.get(f.id, 0), reverse=True):
        await db.delete(folder)
    await db.commit()


async def _depths(db: AsyncSession, owner_id: uuid.UUID) -> dict[uuid.UUID, int]:
    folders = await list_folders(db, owner_id)
    by_id = {f.id: f for f in folders}
    depth: dict[uuid.UUID, int] = {}

    def compute(fid: uuid.UUID) -> int:
        if fid in depth:
            return depth[fid]
        parent = by_id[fid].parent_id
        d = 0 if parent is None or parent not in by_id else compute(parent) + 1
        depth[fid] = d
        return d

    for f in folders:
        compute(f.id)
    return depth


# ─── Assets ───────────────────────────────────────────────────────────────


async def list_assets(
    db: AsyncSession,
    owner_id: uuid.UUID,
    folder_id: uuid.UUID | None,
    filter_folder: bool,
) -> list[MediaAsset]:
    """List assets. When ``filter_folder`` is True, restrict to ``folder_id``
    (``None`` = unfiled root); otherwise return all of the owner's assets."""
    query = select(MediaAsset).where(MediaAsset.owner_id == owner_id)
    if filter_folder:
        if folder_id is None:
            query = query.where(MediaAsset.folder_id.is_(None))
        else:
            await get_folder(db, owner_id, folder_id)
            query = query.where(MediaAsset.folder_id == folder_id)
    result = await db.execute(query.order_by(MediaAsset.created_at.desc()))
    return list(result.scalars())


async def get_asset(
    db: AsyncSession, owner_id: uuid.UUID, asset_id: uuid.UUID
) -> MediaAsset:
    result = await db.execute(
        select(MediaAsset).where(
            MediaAsset.id == asset_id, MediaAsset.owner_id == owner_id
        )
    )
    asset = result.scalar_one_or_none()
    if asset is None:
        raise MediaError(errors.MEDIA_ASSET_NOT_FOUND)
    return asset


async def get_asset_unscoped(db: AsyncSession, asset_id: uuid.UUID) -> MediaAsset:
    """Fetch an asset without an owner check — for the public ``/raw`` endpoint,
    which serves media to anonymous quiz players."""
    result = await db.execute(select(MediaAsset).where(MediaAsset.id == asset_id))
    asset = result.scalar_one_or_none()
    if asset is None:
        raise MediaError(errors.MEDIA_ASSET_NOT_FOUND)
    return asset


async def create_asset(
    db: AsyncSession,
    storage: Storage,
    owner_id: uuid.UUID,
    folder_id: uuid.UUID | None,
    filename: str,
    content_type: str,
    data: bytes,
) -> MediaAsset:
    if len(data) == 0:
        raise MediaError(errors.MEDIA_EMPTY_FILE)
    if len(data) > settings.media_max_upload_bytes:
        raise MediaError(errors.MEDIA_FILE_TOO_LARGE)
    kind = kind_for_content_type(content_type)
    if folder_id is not None:
        await get_folder(db, owner_id, folder_id)

    ext = os.path.splitext(filename)[1][:16]
    object_key = f"{owner_id}/{uuid.uuid4().hex}{ext}"
    await storage.put(object_key, data, content_type)

    asset = MediaAsset(
        owner_id=owner_id,
        folder_id=folder_id,
        object_key=object_key,
        filename=filename[:255] or "untitled",
        content_type=content_type[:127],
        kind=kind,
        size_bytes=len(data),
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)
    return asset


async def update_asset(
    db: AsyncSession,
    owner_id: uuid.UUID,
    asset_id: uuid.UUID,
    filename: str | None,
    folder_id: uuid.UUID | None,
    move: bool,
) -> MediaAsset:
    asset = await get_asset(db, owner_id, asset_id)
    if filename is not None:
        asset.filename = filename
    if move:
        if folder_id is not None:
            await get_folder(db, owner_id, folder_id)
        asset.folder_id = folder_id
    await db.commit()
    await db.refresh(asset)
    return asset


async def delete_asset(
    db: AsyncSession, storage: Storage, owner_id: uuid.UUID, asset_id: uuid.UUID
) -> None:
    asset = await get_asset(db, owner_id, asset_id)
    await storage.delete(asset.object_key)
    await db.delete(asset)
    await db.commit()
