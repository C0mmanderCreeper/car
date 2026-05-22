import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MediaKind = Literal["image", "video", "audio"]


class FolderCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    parent_id: uuid.UUID | None = None


class FolderUpdate(BaseModel):
    """Rename and/or move. ``parent_id`` uses a sentinel to distinguish
    "not provided" (leave as-is) from "move to root" (explicit ``null``)."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    # Pydantic can't natively express "field absent vs. field null"; the router
    # inspects the raw payload via `model_fields_set` to tell them apart.
    parent_id: uuid.UUID | None = None


class FolderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    parent_id: uuid.UUID | None
    name: str
    created_at: datetime


class AssetUpdate(BaseModel):
    filename: str | None = Field(default=None, min_length=1, max_length=255)
    folder_id: uuid.UUID | None = None


class AssetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    folder_id: uuid.UUID | None
    filename: str
    content_type: str
    kind: MediaKind
    size_bytes: int
    created_at: datetime
    # Stable, browser-reachable URL of the raw bytes (see config.api_base_url).
    # Computed in the service, not a column.
    url: str
