"""Boxing-game results (ESP32 punch pad): patient -> therapist.

Unlike the in-memory stores in main.py these are kept in SQLite, so a restart
doesn't lose them. Set DATA_DIR to a persistent disk (on Railway: a volume);
the default folder inside the container is wiped on every deploy.

Like the other shared endpoints there is no authentication yet: anyone who knows
a patient id can read and add results. Don't use it with real patients' data.
"""
import json, os, pathlib, sqlite3
from contextlib import closing
from typing import List, Literal, Optional

from fastapi import APIRouter, Path
from pydantic import BaseModel, Field

router = APIRouter(prefix="/punch", tags=["punch"])

DATA_DIR = pathlib.Path(os.getenv("DATA_DIR") or pathlib.Path(__file__).parent / "data")
KEEP = 100  # sessions returned per patient

PatientId = Path(..., pattern=r"^[A-Za-z0-9_-]{1,64}$")


class Punch(BaseModel):
    force: float = Field(ge=0, le=10000)  # newtons
    hand: Optional[Literal["L", "R"]] = None  # None: the pad can't tell which hand
    offBeat: bool = False
    db: Optional[float] = Field(default=None, ge=0, le=200)  # loudest voice around this punch (pad mic), None if not measured


class Session(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    ts: int  # ms since epoch, when the game ended
    game: Literal["power", "rhythm"]
    seconds: float = Field(ge=0)
    cues: Optional[int] = Field(default=None, ge=0)  # balls in the song (rhythm)
    calibrated: bool = True
    punches: List[Punch] = Field(min_length=1, max_length=1000)


def _db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DATA_DIR / "punch.db", timeout=10)
    db.execute(
        "CREATE TABLE IF NOT EXISTS sessions ("
        "patient_id TEXT, id TEXT, ts INTEGER, body TEXT, PRIMARY KEY (patient_id, id))"
    )
    return db


@router.get("/{patient_id}")
def get_sessions(patient_id: str = PatientId):
    with closing(_db()) as db:
        rows = db.execute(
            "SELECT body FROM sessions WHERE patient_id = ? ORDER BY ts DESC LIMIT ?", (patient_id, KEEP)
        ).fetchall()
    return {"sessions": [json.loads(r[0]) for r in rows]}


@router.post("/{patient_id}")
def add_session(session: Session, patient_id: str = PatientId):
    # Same id = the app retrying a send, so it must not create a second row.
    with closing(_db()) as db, db:
        db.execute(
            "INSERT OR REPLACE INTO sessions VALUES (?, ?, ?, ?)",
            (patient_id, session.id, session.ts, json.dumps(session.model_dump())),
        )
    return {"ok": True}
