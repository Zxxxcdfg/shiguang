"""本机账号只同步本人的饮食、运动和目标，独立于家庭菜谱与对外工作流。"""
import hashlib
import json
import secrets
import sqlite3
import time
from contextlib import closing
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

router = APIRouter(prefix="/api/account")
DB = Path(__file__).resolve().parents[1] / "data" / "accounts.sqlite3"


class Credentials(BaseModel):
    name: str
    password: str


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)


class Entry(Strict):
    id: str = Field(pattern=r"^[0-9a-f]{32}$")
    day: str = Field(pattern=r"^[1-9]\d{3}-\d{2}-\d{2}$")

    @model_validator(mode="after")
    def valid_day(self):
        if date.fromisoformat(self.day) > date.today():
            raise ValueError("日期不能晚于今天")
        return self


class Food(Strict):
    food: int = Field(ge=0, lt=148)
    whole: float = Field(ge=0.1, le=10000)


class Meal(Entry):
    title: str = Field(min_length=1, max_length=100)
    percent: int = Field(ge=1, le=100)
    items: list[Food] = Field(min_length=1, max_length=60)


class Exercise(Entry):
    index: int = Field(ge=0, lt=15)
    mins: int = Field(ge=1, le=480)
    weight: float = Field(ge=30, le=300)


class Profile(Strict):
    age: int = Field(ge=19, le=59)
    height: float = Field(ge=100, le=240)
    weight: float = Field(ge=30, le=300)
    sex: Literal["m", "f"]
    factor: Literal[1.2, 1.35, 1.5, 1.65]
    aim: int = Field(ge=0, le=2)
    train: bool
    special: bool


class Journal(Strict):
    version: int = Field(ge=0, lt=2**53)
    diary: list[Meal]
    work: list[Exercise]
    profile: Profile | None = None

    @model_validator(mode="after")
    def unique_ids(self):
        for entries in (self.diary, self.work):
            if len({row.id for row in entries}) != len(entries):
                raise ValueError("记录编号重复")
        return self


def connect():
    DB.parent.mkdir(exist_ok=True)
    db = sqlite3.connect(DB)
    db.executescript("""
        CREATE TABLE IF NOT EXISTS accounts (
            name TEXT PRIMARY KEY, salt BLOB, digest BLOB,
            version INTEGER NOT NULL DEFAULT 0, journal TEXT NOT NULL DEFAULT '{"diary":[],"work":[]}');
        CREATE TABLE IF NOT EXISTS sessions (digest BLOB PRIMARY KEY, name TEXT, expires INTEGER);
    """)
    return db


def token_digest(token):
    return hashlib.sha256(token.encode()).digest()


def current(db, authorization):
    scheme, _, token = authorization.partition(" ")
    if scheme == "Bearer" and token:
        row = db.execute("SELECT name FROM sessions WHERE digest=? AND expires>?",
                         (token_digest(token), time.time())).fetchone()
        if row:
            return row[0]
    raise HTTPException(401, "登录已失效，请重新登录。")


def read(db, name):
    version, journal = db.execute("SELECT version,journal FROM accounts WHERE name=?", (name,)).fetchone()
    return {"version": version, **json.loads(journal)}


@router.post("/{action}")
def authenticate(action: Literal["register", "login"], credentials: Credentials):
    name, password = credentials.name.strip(), credentials.password
    if not 2 <= len(name) <= 24 or not name.replace("_", "").isalnum():
        raise HTTPException(400, "账号用 2–24 个汉字、字母、数字或下划线。")
    if not 10 <= len(password) <= 128 or not password.strip():
        raise HTTPException(400, "密码请用 10–128 个字符。")
    with closing(connect()) as db, db:
        row = db.execute("SELECT salt,digest FROM accounts WHERE name=?", (name,)).fetchone()
        salt = row[0] if row else secrets.token_bytes(16)
        digest = hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=64*1024**2)
        if action == "register":
            try:
                db.execute("INSERT INTO accounts (name,salt,digest) VALUES (?,?,?)", (name, salt, digest))
            except sqlite3.IntegrityError:
                raise HTTPException(409, "账号已存在，请登录或换个名字。") from None
        elif not row or not secrets.compare_digest(digest, row[1]):
            raise HTTPException(401, "账号或密码有误。")
        token = secrets.token_urlsafe(32)
        now = int(time.time())
        db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
        db.execute("INSERT INTO sessions VALUES (?,?,?)", (token_digest(token), name, now + 8*3600))
        return {"name": name, "token": token, "journal": read(db, name)}


@router.delete("/session")
def logout(authorization: str = Header("")):
    with closing(connect()) as db, db:
        db.execute("DELETE FROM sessions WHERE digest=?", (token_digest(authorization.removeprefix("Bearer ")),))
    return {"ok": True}


@router.get("/journal")
def personal(authorization: str = Header("")):
    with closing(connect()) as db:
        return read(db, current(db, authorization))


@router.put("/journal")
def save(journal: Journal, authorization: str = Header("")):
    data = journal.model_dump_json(exclude={"version"}, exclude_none=True)
    if len(data.encode()) > 8*1024**2:
        raise HTTPException(413, "账号记录超过 8 MB，未保存。")
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        name = current(db, authorization)
        updated = db.execute("UPDATE accounts SET version=version+1,journal=? WHERE name=? AND version=?",
                             (data, name, journal.version))
        if not updated.rowcount:
            raise HTTPException(409, "另一台设备已更新，当前修改未保存。请到「我的」刷新记录后重试。")
        return {"version": journal.version + 1}
