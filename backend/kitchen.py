"""本机家庭菜谱与用餐记录。"""
import base64
import json
from backend.media import jpeg
import sqlite3
from contextlib import closing
from datetime import date
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, HttpUrl

router = APIRouter(prefix="/api")
DB = (Path(__file__).resolve().parents[1] / "data") / "kitchen.sqlite3"


class Ingredient(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False)
    name: str = Field(min_length=1, max_length=50)
    grams: float | None = Field(default=None, gt=0, le=50000)
    food: int | None = Field(default=None, ge=0, lt=171)


class Dish(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=60)
    category: str = Field(min_length=1, max_length=15)
    minutes: int = Field(ge=1, le=1440)
    servings: int = Field(ge=1, le=30)
    ingredients: list[Ingredient] = Field(min_length=1, max_length=60)
    steps: list[str] = Field(min_length=1, max_length=40)
    note: str = Field(default="", max_length=300)
    cover: str = Field(default="", max_length=7000000, exclude=True)
    link: HttpUrl | None = None
    image: str = Field(default="", pattern=r"^(|[a-z]+\.webp|/api/photos/[0-9a-f]{32})$")


class Plan(BaseModel):
    dish: str = Field(max_length=50)
    day: date
    meal: Literal["早餐", "午餐", "晚餐", "加餐"]
    chef: str = Field(default="", max_length=30)


class Memory(BaseModel):
    dish: str = Field(max_length=50)
    name: str = Field(min_length=1, max_length=60)
    day: date
    note: str = Field(default="", max_length=300)


class Book(BaseModel):
    version: int = Field(ge=0)
    dishes: dict[str, Dish] = {}
    favorites: list[str] = []
    plans: list[Plan] = []
    history: list[Memory] = []
    checked: list[str] = []
    preference: str = Field(default="", max_length=300)


def connect():
    DB.parent.mkdir(exist_ok=True)
    db = sqlite3.connect(DB)
    db.execute("CREATE TABLE IF NOT EXISTS book (id INTEGER PRIMARY KEY, version INTEGER, body TEXT)")
    db.execute("CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, picture BLOB)")
    db.execute("INSERT OR IGNORE INTO book VALUES (1, 0, '{}')")
    db.execute("""CREATE TABLE IF NOT EXISTS tickets (
        id TEXT PRIMARY KEY, created TEXT, status INTEGER, payload TEXT)""")
    db.execute("""CREATE TABLE IF NOT EXISTS ticket_details (
        ticket_id TEXT PRIMARY KEY, cook TEXT DEFAULT '', thanks TEXT DEFAULT '')""")
    db.commit()
    return db


@router.get("/book")
def read_book():
    with closing(connect()) as db:
        version, body = db.execute("SELECT version, body FROM book WHERE id=1").fetchone()
        return Book(version=version, **json.loads(body))


@router.put("/book")
def save_book(book: Book):
    for key, dish in book.dishes.items():
        if len(key) != 32 or not all(c in "0123456789abcdef" for c in key):
            raise HTTPException(422, "菜谱编号有误。")
        if any(not s.strip() or len(s) > 500 for s in dish.steps):
            raise HTTPException(422, "每个步骤请填写 1 到 500 字。")
    with closing(connect()) as db, db:
        for dish in book.dishes.values():
            if dish.cover:
                try:
                    picture = jpeg(base64.b64decode(dish.cover, validate=True))
                except ValueError:
                    raise HTTPException(422, "图片格式错误。") from None
                key = uuid4().hex
                db.execute("INSERT INTO photos VALUES (?,?)", (key, picture))
                dish.image = "/api/photos/" + key
        body = book.model_dump_json(exclude={"version"})
        changed = db.execute("UPDATE book SET version=version+1, body=? WHERE id=1 AND version=?",
                             (body, book.version))
        if not changed.rowcount:
            raise HTTPException(409, "另一页刚刚更新了菜谱，请刷新后重试。")
        keep = {dish.image.split("/")[-1] for dish in book.dishes.values()}
        for (key,) in db.execute("SELECT id FROM photos").fetchall():
            if key not in keep:
                db.execute("DELETE FROM photos WHERE id=?", (key,))
    book.version += 1
    return book


@router.get("/photos/{key}")
def photo(key: str):
    with closing(connect()) as db:
        row = db.execute("SELECT picture FROM photos WHERE id=?", (key,)).fetchone()
    if row is None:
        raise HTTPException(404, "未找到图片。")
    return Response(row[0], media_type="image/jpeg", headers={"Cache-Control": "no-store"})


class Portion(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    dish: str = Field(pattern=r"^[a-z0-9]{1,32}$")
    name: str = Field(min_length=1, max_length=60)
    count: int = Field(ge=1, le=30, strict=True)


class Ticket(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    id: str = Field(pattern=r"^[a-f0-9]{32}$")
    guest: str = Field(min_length=1, max_length=24)
    note: str = Field(default="", max_length=160)
    items: list[Portion] = Field(min_length=1, max_length=50)


@router.get("/tickets")
def tickets():
    with closing(connect()) as db:
        rows = db.execute("""SELECT t.created,t.status,t.payload,d.cook,d.thanks FROM tickets t
            LEFT JOIN ticket_details d ON t.id=d.ticket_id
            WHERE t.status IN (0,1,2) OR date(t.created) = date('now','localtime')
            ORDER BY t.rowid DESC""")
        return [{**json.loads(data), "created": created, "status": status,
                 "cook": cook or "", "thanks": thanks or ""}
                for created, status, data, cook, thanks in rows]


@router.post("/tickets")
def place_order(ticket: Ticket):
    data = ticket.model_dump_json()
    with closing(connect()) as db, db:
        db.execute("""INSERT OR IGNORE INTO tickets VALUES
            (?,strftime('%Y-%m-%dT%H:%M:%S','now','localtime'),0,?)""", (ticket.id, data))
        if db.execute("SELECT payload FROM tickets WHERE id=?", (ticket.id,)).fetchone()[0] != data:
            raise HTTPException(409, "这份点菜单已经提交，请刷新核对。")
    return {"id": ticket.id}


class Transition(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    before: int = Field(ge=0, le=2)
    after: int = Field(ge=-1, le=3)
    cook: str = Field(default="", max_length=24)
    thanks: str = Field(default="", max_length=100)


@router.patch("/tickets/{key}")
def advance(key: str, update: Transition):
    if (update.cook and update.after != 1) or (update.thanks and update.after != 3):
        raise HTTPException(422, "接单时填掌勺人，用餐后再留言。")
    if update.after != update.before + 1 and (update.before, update.after) != (0, -1):
        raise HTTPException(422, "这一步还不能进行，请先查看厨房进度。")
    with closing(connect()) as db, db:
        changed = db.execute("UPDATE tickets SET status=? WHERE id=? AND status=?",
                             (update.after, key, update.before))
        if not changed.rowcount:
            raise HTTPException(409, "家人刚更新了进度，请查看最新状态。")
        if update.cook:
            db.execute("INSERT INTO ticket_details (ticket_id, cook) VALUES (?, ?)", (key, update.cook))
        if update.thanks:
            db.execute("""INSERT INTO ticket_details (ticket_id, thanks) VALUES (?, ?)
                ON CONFLICT(ticket_id) DO UPDATE SET thanks=excluded.thanks""", (key, update.thanks))
    return {"status": update.after}
