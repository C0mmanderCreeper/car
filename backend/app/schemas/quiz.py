import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

ComponentType = Literal[
    "text",
    "image",
    "video",
    "audio",
    "single_choice",
    "multiple_choice",
    "free_text",
    "timer",
    "info",
    "scoreboard",
]


class Component(BaseModel):
    id: str
    type: ComponentType
    x: float
    y: float
    w: float
    h: float
    # Type-specific fields land in `extra`.
    model_config = {"extra": "allow"}


class Slide(BaseModel):
    id: str
    background: str = "#ffffff"
    components: list[Component] = Field(default_factory=list)


class SlidesDocument(BaseModel):
    slides: list[Slide] = Field(default_factory=list)


class QuizCreate(BaseModel):
    title: str = Field(default="Untitled quiz", min_length=1, max_length=200)


class QuizUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)


class QuizSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime


class QuizRead(QuizSummary):
    slides: dict[str, Any] = Field(default_factory=dict)
