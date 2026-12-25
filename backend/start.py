"""启动本机网页，并在已安装时自动启动图文模型。"""
import os
import subprocess
from pathlib import Path

import uvicorn
from backend.cloud import SERVICES

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / ".runtime"
LLAMA = RUNTIME / "llama" / "llama-server.exe"
MODEL = RUNTIME / "Qwen3-VL-2B-Instruct-Q4_K_M.gguf"
VISION = RUNTIME / "mmproj-F16.gguf"


LARGE = RUNTIME / "qwen35" / "Qwen3.5-4B-Q4_K_M.gguf"
if LARGE.is_file() and LARGE.with_name(VISION.name).is_file():
    MODEL, VISION = LARGE, LARGE.with_name(VISION.name)


def launch():
    if not all(path.is_file() for path in (LLAMA, MODEL, VISION)):
        print("未安装本地图文模型，仍可使用菜谱本和营养计算。")
        return None
    args = [str(LLAMA), "--host", "127.0.0.1", "--port", "18089", "-m", MODEL.name,
            "--mmproj", VISION.name, "-c", "8192", "-np", "1", "-ngl", "99",
            "--split-mode", "none", "--no-webui", "--no-warmup", "--reasoning-budget", "384"]
    with (RUNTIME / "model.log").open("w", encoding="utf8") as log:
        env = os.environ.copy()
        for key in [name for _, name in SERVICES.values()] + [
                "SHIGUANG_API_KEY", "SHIGUANG_WORKFLOW_TOKEN", "SHIGUANG_WORKFLOW_CLIENTS"]:
            env.pop(key, None)
        return subprocess.Popen(args, env=env, cwd=MODEL.parent, stdout=log, stderr=log,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


if __name__ == "__main__":
    os.chdir(ROOT)
    model = launch()
    try:
        uvicorn.run("backend.server:app", host="127.0.0.1", port=8000, access_log=False)
    finally:
        if model is not None:
            model.terminate()
            model.wait()
