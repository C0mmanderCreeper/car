from pydantic import BaseModel


class SessionCreate(BaseModel):
    quiz_id: str


class SessionRead(BaseModel):
    id: str
    quiz_id: str
    code: str
    status: str


class SessionJoin(BaseModel):
    session_id: str
    quiz_id: str
    status: str
