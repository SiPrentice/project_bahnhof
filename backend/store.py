"""SQLite persistence and migrations, independent of HTTP and modules."""
import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4


class Store:
    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            version = db.execute("PRAGMA user_version").fetchone()[0]
            if version > 2:
                raise RuntimeError("Database was created by a newer Bahnhof version")
            if version == 0:
                db.executescript("""
                    BEGIN;
                    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                    CREATE TABLE sessions (
                        id TEXT PRIMARY KEY, language TEXT NOT NULL, reference TEXT NOT NULL,
                        module TEXT NOT NULL, items TEXT NOT NULL,
                        started TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                        completed TEXT
                    );
                    CREATE TABLE answers (
                        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                        item_id TEXT NOT NULL, known INTEGER NOT NULL CHECK(known IN (0,1)),
                        PRIMARY KEY(session_id,item_id)
                    );
                    PRAGMA user_version = 1;
                    COMMIT;
                """)
                version = 1
            if version == 1:
                db.executescript("BEGIN; ALTER TABLE sessions ADD COLUMN topic TEXT; PRAGMA user_version = 2; COMMIT;")

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        try:
            with db:
                yield db
        finally:
            db.close()

    def settings(self):
        with self.connect() as db:
            return {r["key"]: json.loads(r["value"]) for r in db.execute("SELECT * FROM settings")}

    def set_settings(self, values):
        with self.connect() as db:
            db.executemany("INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                           [(k, json.dumps(v)) for k,v in values.items()])

    def start(self, language, reference, module, items, topic=None):
        session = str(uuid4())
        with self.connect() as db:
            db.execute("INSERT INTO sessions(id,language,reference,module,items,topic) VALUES (?,?,?,?,?,?)",
                       (session,language,reference,module,json.dumps(items),topic))
        return session

    def answer(self, session, item, known):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM sessions WHERE id=?", (session,)).fetchone()
            if not row:
                raise KeyError("Session not found")
            if item not in json.loads(row["items"]):
                raise ValueError("Item is not part of this session")
            existing = db.execute("SELECT known FROM answers WHERE session_id=? AND item_id=?", (session,item)).fetchone()
            if existing is not None:
                if bool(existing["known"]) != known:
                    raise ValueError("Answer already recorded")
                return
            if row["completed"]:
                raise ValueError("Session already completed")
            db.execute("INSERT INTO answers VALUES (?,?,?)", (session,item,int(known)))

    def complete(self, session):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM sessions WHERE id=?", (session,)).fetchone()
            if not row:
                raise KeyError("Session not found")
            count = db.execute("SELECT COUNT(*) FROM answers WHERE session_id=?", (session,)).fetchone()[0]
            if count != len(json.loads(row["items"])):
                raise ValueError("Not all items have been answered")
            db.execute("UPDATE sessions SET completed=COALESCE(completed,strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id=?", (session,))

    def progress(self, language, reference, topic=None):
        with self.connect() as db:
            stats = [dict(r) for r in db.execute("""
                SELECT s.module,COUNT(DISTINCT CASE WHEN s.completed IS NOT NULL THEN s.id END) sessions,
                       COUNT(a.item_id) reviewed,COALESCE(SUM(a.known),0) known,
                       COUNT(DISTINCT a.item_id) unique_items,s.topic
                FROM sessions s LEFT JOIN answers a ON s.id=a.session_id
                WHERE s.language=? AND s.reference=? AND (? IS NULL OR s.topic=?)
                GROUP BY s.module,s.topic
            """, (language,reference,topic,topic))]
            recent = [dict(r) for r in db.execute("""
                SELECT s.id,s.module,s.topic,s.completed,COUNT(a.item_id) reviewed,COALESCE(SUM(a.known),0) known
                FROM sessions s LEFT JOIN answers a ON s.id=a.session_id
                WHERE s.language=? AND s.reference=? AND (? IS NULL OR s.topic=?) AND s.completed IS NOT NULL
                GROUP BY s.id ORDER BY s.completed DESC LIMIT 5
            """, (language,reference,topic,topic))]
            return {"modules":stats,"recent":recent}

    def export(self):
        with self.connect() as db:
            db.execute("BEGIN")
            return {"version":1,
                    "settings":{r["key"]:json.loads(r["value"]) for r in db.execute("SELECT * FROM settings")},
                    "sessions":[{**dict(r), "items":json.loads(r["items"])} for r in db.execute("SELECT * FROM sessions")],
                    "answers":[dict(r) for r in db.execute("SELECT * FROM answers")]}

    def restore(self, backup):
        # Import replaces learner data atomically, only after API validation.
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("DELETE FROM answers")
            db.execute("DELETE FROM sessions")
            db.execute("DELETE FROM settings")
            db.executemany("INSERT INTO settings VALUES (?,?)", [(k,json.dumps(v)) for k,v in backup["settings"].items()])
            db.executemany("INSERT INTO sessions(id,language,reference,module,items,started,completed,topic) VALUES (?,?,?,?,?,?,?,?)",
                           [(s["id"],s["language"],s["reference"],s["module"],json.dumps(s["items"]),s["started"],s["completed"],s.get("topic")) for s in backup["sessions"]])
            db.executemany("INSERT INTO answers VALUES (?,?,?)", [(a["session_id"],a["item_id"],a["known"]) for a in backup["answers"]])

