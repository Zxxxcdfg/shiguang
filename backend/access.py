"""独立工作流的项目凭证与云模型额度。家庭应用保持本机手动选择。"""
from contextlib import closing
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field


class Client(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    token: str = Field(min_length=32, max_length=256, pattern=r"^[!-~]+$", repr=False)
    models: list[str] = Field(default_factory=list)
    daily_limit: int = Field(default=0, ge=0, le=1000000)


# None 仅用于未挂载工作流鉴权依赖的本机应用。
caller: ContextVar[tuple[str, Client | None] | None] = ContextVar("caller", default=None)


def identify(bearer):
    legacy = os.getenv("SHIGUANG_WORKFLOW_TOKEN", "").strip()
    try:
        raw = json.loads(os.getenv("SHIGUANG_WORKFLOW_CLIENTS", "").strip() or "{}")
        if not isinstance(raw, dict) or any(not re.fullmatch("[a-zA-Z0-9_-]{1,48}", k)
                                            or k == "legacy" for k in raw):
            raise ValueError
        clients = {k: Client.model_validate(v) for k, v in raw.items()}
        tokens = [v.token for v in clients.values()]
        if legacy:
            tokens.append(legacy)
        if not tokens or len(set(tokens)) != len(tokens):
            raise ValueError
    except ValueError:
        raise HTTPException(503, "独立工作流凭证未配置或配置有误。") from None
    if legacy and secrets.compare_digest(legacy.encode(), bearer.encode()):
        return "legacy", None
    for name, client in clients.items():
        if secrets.compare_digest(client.token.encode(), bearer.encode()):
            return name, client
    raise HTTPException(401, "请使用食光工作流访问令牌。", headers={"WWW-Authenticate": "Bearer"})


def project():
    entry = caller.get()
    return entry[0] if entry else None


def check_model(model):
    entry = caller.get()
    if entry is None:
        return
    client = entry[1]
    if not client or model not in client.models or not client.daily_limit:
        raise HTTPException(403, "此项目未获该云模型授权，可使用查表和营养计算。")


def reserve_call():
    """在向供应商发送前扣一次。不保存请求内容，失败或超时不自动退回。"""
    entry = caller.get()
    if entry is None:
        return
    name, client = entry
    path = Path(os.getenv("SHIGUANG_USAGE_DB", ""))
    limit = os.getenv("SHIGUANG_CLOUD_DAILY_LIMIT", "")
    if not path.is_absolute() or not path.is_file() or not re.fullmatch("[1-9][0-9]{0,8}", limit):
        raise HTTPException(503, "云调用总额度或计数存储未配置。")
    today = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
    try:
        with closing(sqlite3.connect(path.as_uri() + "?mode=rw", uri=True, timeout=1)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("""CREATE TABLE IF NOT EXISTS usage_daily (
                day TEXT, project TEXT, calls INTEGER, PRIMARY KEY(day, project))""")
            total, used = db.execute("""SELECT COALESCE(SUM(calls),0),
                COALESCE(SUM(CASE WHEN project=? THEN calls ELSE 0 END),0)
                FROM usage_daily WHERE day=?""", (name, today)).fetchone()
            if total >= int(limit) or used >= client.daily_limit:
                raise HTTPException(429, "今日云调用额度已用完，仍可查表、计算营养或使用内置菜谱。")
            db.execute("""INSERT INTO usage_daily VALUES (?,?,1)
                ON CONFLICT(day,project) DO UPDATE SET calls=calls+1""", (today, name))
            db.execute("DELETE FROM usage_daily WHERE day < ?", (today,))
    except (sqlite3.Error, OSError):
        raise HTTPException(503, "无法核对云调用额度，已停止请求。") from None
