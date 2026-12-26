"""食光 · 本机家庭厨房及可选的 HTTPS 学校工作流。"""
import os
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
from fastapi import Request
from backend import accounts
from backend import kitchen
from backend import ai
from backend import workflow
from fastapi.middleware.trustedhost import TrustedHostMiddleware

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])
app.include_router(accounts.router)
app.include_router(kitchen.router)
app.include_router(ai.router)
app.include_router(workflow.router)


@app.get("/api/v1/openapi.json")
def workflow_spec():
    return workflow.app.openapi()


@app.middleware("http")
async def local_only(request: Request, call_next):
    if request.method not in ("GET", "HEAD") and request.headers.get("origin") not in (
        None, "http://" + request.headers["host"], "https://" + request.headers["host"]
    ):
        return JSONResponse({"detail": "仅允许本机页面操作。"}, status_code=403)
    response = await call_next(request)
    if request.url.path.startswith("/api/account/"):
        if response.status_code == 422:
            response = JSONResponse({"detail": "请核对账号或记录格式。"}, status_code=422)
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/{filename}")
def asset(filename: str):
    if filename not in {"account.js", "foods.js", "tips.js", "wellness.js", "journal.js", "journal.css", "trends.js", "trends.css", "coach.js", "coach.css", "wallpaper.js", "theme.js", "theme.css",
                        "meals.js", "meals.css", "app.js", "styles.css", "recipes.js", "voice.js", "recorder.js",
                        "bowl.webp", "salmon.webp", "rice.webp", "egg.webp", "chicken.webp", "tomato.webp", "fruit.webp", "veggie.webp"}:
        raise HTTPException(404)
    return FileResponse(Path(__file__).resolve().parents[1] / "frontend" / filename)


BASE = os.getenv("SHIGUANG_API_BASE", "").strip().rstrip("/")
KEY = os.getenv("SHIGUANG_API_KEY", "").strip()
endpoint = urlsplit(BASE)
if (BASE or KEY) and not (BASE and KEY and endpoint.scheme == "https" and
                          endpoint.hostname and not endpoint.username and
                          not endpoint.password and not endpoint.query and not endpoint.fragment):
    raise RuntimeError("请同时设置受信任的 HTTPS 应用 API 地址和食光专用密钥，或清空两项使用本机版。")


@app.get("/", response_class=HTMLResponse)
def home():
    html = (Path(__file__).resolve().parents[1] / "frontend/index.html").read_text(encoding="utf-8")
    return html.replace('data-api="off"', 'data-api="on"') if KEY else html


@app.post("/api/recipes")
async def recipes(request: str = Form(..., max_length=2000), photo: UploadFile | None = File(None)):
    if not KEY:
        raise HTTPException(503, "本机未设置学校 API，请使用学校工作流链接。")
    if not request.strip():
        raise HTTPException(422, "请先写下想吃什么。")
    user = "shiguang-" + uuid4().hex
    inputs = {"request": request.strip()}
    headers = {"Authorization": "Bearer " + KEY}
    try:
        async with httpx.AsyncClient(headers=headers, timeout=100, follow_redirects=False) as client:
            if photo:
                data = await photo.read(5 * 1024 * 1024 + 1)
                if len(data) > 5 * 1024 * 1024:
                    raise HTTPException(413, "照片请控制在 5 MB 内。")
                if data.startswith(b"\xff\xd8\xff"):
                    ext = "jpeg"
                elif data.startswith(b"\x89PNG\r\n\x1a\n"):
                    ext = "png"
                elif data.startswith(b"RIFF") and data[8:12] == b"WEBP":
                    ext = "webp"
                else:
                    raise HTTPException(415, "请上传 JPG、PNG 或 WebP 照片。")
                upload = await client.post(BASE + "/files/upload", data={"user": user},
                                           files={"file": ("dish." + ext, data, "image/" + ext)})
                file_id = upload.raise_for_status().json()["id"]
                if not file_id:
                    raise ValueError
                inputs["photo"] = {"type": "image", "transfer_method": "local_file",
                                   "upload_file_id": file_id}
            response = await client.post(BASE + "/workflows/run", json={
                "user": user, "inputs": inputs, "response_mode": "blocking"})
            run = response.raise_for_status().json()["data"]
            result = run["outputs"]["result"]
            if run["status"] != "succeeded" or not isinstance(result, str) or not result.strip():
                raise ValueError
            return {"result": result.strip()}
    except httpx.TimeoutException:
        raise HTTPException(504, "小食等待超时，请稍后重试。") from None
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        raise HTTPException(502, "工作流未返回有效菜谱，请检查接口配置、模型额度或稍后重试。") from None
