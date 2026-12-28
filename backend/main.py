"""Local REST API. Module UI accesses content and learner data only through this API."""
import os
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, ConfigDict, Field

from .catalog import Catalog, ROOT
from .store import Store


class Preferences(BaseModel):
    model_config = ConfigDict(extra="forbid")
    language: str
    reference: str = "en"
    appearance: Literal["light", "dark"] = "light"
    order: Literal["sequential", "shuffled"] = "sequential"


class SessionRequest(BaseModel):
    language: str
    reference: str
    module: str
    items: list[str] = Field(min_length=1, max_length=10000)
    topic: str | None = None


class Answer(BaseModel):
    item_id: str
    known: bool


class BackupSession(SessionRequest):
    id: UUID
    started: datetime
    completed: datetime | None


class BackupAnswer(BaseModel):
    session_id: UUID
    item_id: str
    known: Literal[0, 1]


class Backup(BaseModel):
    version: Literal[1]
    settings: Preferences | None = None
    sessions: list[BackupSession]
    answers: list[BackupAnswer]


def create_app(db_path: Path | None = None, content_path: Path = ROOT):
    catalog = Catalog(content_path)
    store = Store(db_path or Path(os.environ.get("BAHNHOF_DB", ROOT.parent / "data" / "bahnhof.sqlite3")))
    app = FastAPI(title="Bahnhof API", version="0.1.0")
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
    app.add_middleware(CORSMiddleware, allow_origins=["http://127.0.0.1:5173","http://localhost:5173"],
                       allow_methods=["GET","POST","PUT"], allow_headers=["Content-Type"])

    def validate_pair(language, reference):
        if language not in catalog.languages or reference not in catalog.references():
            raise HTTPException(400, "Unknown language or reference language")

    def validate_session(s):
        validate_pair(s.language,s.reference)
        module = catalog.modules.get(s.module)
        if s.topic is not None and s.topic not in {t["id"] for t in catalog.available_topics(s.language,s.reference)}:
            raise HTTPException(400,"Unknown topic for this language")
        if not module or not catalog.available(module,s.language,s.reference,s.topic):
            raise HTTPException(400,"Module is unavailable for this language")
        valid = {i["id"] for kind in module["requiredContentTypes"] for i in catalog.content(s.language,s.reference,kind,s.topic)}
        if len(set(s.items)) != len(s.items) or not set(s.items) <= valid:
            raise HTTPException(400,"Invalid or duplicate session items")

    def run(fn, *args):
        try:
            return fn(*args)
        except KeyError as e:
            raise HTTPException(404, str(e)) from e
        except ValueError as e:
            raise HTTPException(409, str(e)) from e

    def prefs():
        defaults = Preferences(language=next(iter(catalog.languages)), reference=catalog.references()[0])
        return Preferences(**{**defaults.model_dump(), **store.settings()})

    @app.get("/api/languages")
    def languages():
        return {"languages":list(catalog.languages.values()),"references":catalog.references()}

    @app.get("/api/topics")
    def topics(language: str, reference: str = "en"):
        validate_pair(language,reference)
        return catalog.available_topics(language,reference)

    @app.get("/api/modules")
    def modules(language: str, reference: str = "en"):
        validate_pair(language,reference)
        return [{**m,"available":catalog.available(m,language,reference)} for m in catalog.modules.values()]

    @app.get("/api/content/{kind}")
    def content(kind: str, language: str, reference: str = "en", topic: str | None = None):
        validate_pair(language,reference)
        if topic is not None and topic not in {t["id"] for t in catalog.available_topics(language,reference)}:
            raise HTTPException(400,"Unknown topic for this language")
        return catalog.content(language,reference,kind,topic)

    @app.get("/api/settings")
    def settings():
        return prefs()

    @app.put("/api/settings")
    def save_settings(values: Preferences):
        validate_pair(values.language,values.reference)
        store.set_settings(values.model_dump())
        return values

    @app.post("/api/sessions", status_code=201)
    def start(values: SessionRequest):
        validate_session(values)
        return {"id":store.start(values.language,values.reference,values.module,values.items,values.topic)}

    @app.post("/api/sessions/{session}/answers")
    def answer(session: UUID, values: Answer):
        run(store.answer,str(session),values.item_id,values.known)
        return {"ok":True}

    @app.post("/api/sessions/{session}/complete")
    def complete(session: UUID):
        run(store.complete,str(session))
        return {"ok":True}

    @app.get("/api/progress")
    def progress(language: str, reference: str = "en", topic: str | None = None):
        validate_pair(language,reference)
        return store.progress(language,reference,topic)

    @app.get("/api/backup")
    def backup():
        return {**store.export(),"settings":prefs().model_dump()}

    @app.put("/api/backup")
    def restore(values: Backup):
        if values.settings:
            validate_pair(values.settings.language,values.settings.reference)
        sessions = {s.id:s for s in values.sessions}
        if len(sessions) != len(values.sessions):
            raise HTTPException(400,"Duplicate backup sessions")
        seen = set()
        counts = {s.id:0 for s in values.sessions}
        for s in values.sessions:
            validate_session(s)
        for a in values.answers:
            s = sessions.get(a.session_id)
            key = (a.session_id,a.item_id)
            if not s or a.item_id not in s.items or key in seen:
                raise HTTPException(400,"Invalid backup answer")
            seen.add(key)
            counts[s.id] += 1
        if any(s.completed and counts[s.id] != len(s.items) for s in values.sessions):
            raise HTTPException(400,"Incomplete session marked completed")
        data = values.model_dump(mode="json")
        data["settings"] = data["settings"] or {}
        try:
            store.restore(data)
        except sqlite3.IntegrityError as e:
            raise HTTPException(400,"Invalid backup data") from e
        return {"ok":True}

    return app

