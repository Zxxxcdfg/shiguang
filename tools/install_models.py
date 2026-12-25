"""Windows x64 本机模型安装。下载完成后逐项核对 SHA-256。"""
import argparse
import hashlib
import os
import zipfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

import httpx

DEST = Path(__file__).resolve().parents[1] / ".runtime"
BASE = "https://www.modelscope.cn/models/unsloth/Qwen3.5-4B-GGUF/resolve/master/"
FILES = [
    ("vosk.zip", "https://alphacephei.com/vosk/models/vosk-model-small-cn-0.22.zip",
     43898754, "3af8b0e7e0f835ae9d414ce5df580237a3cfb08d586c9fbbb0f7ff29ad5b14ba"),
    ("llama.zip", "https://github.com/ggml-org/llama.cpp/releases/download/b9000/llama-b9000-bin-win-vulkan-x64.zip",
     33540888, "6900d078dc7b7ddcb7f56a5db7eee14e82b68854dabec9f0cd12124f98c63812"),
    ("Qwen3.5-4B-Q4_K_M.gguf", BASE + "Qwen3.5-4B-Q4_K_M.gguf",
     2740937888, "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4"),
    ("mmproj-F16.gguf", BASE + "mmproj-F16.gguf",
     672423616, "cd88edcf8d031894960bb0c9c5b9b7e1fea6ebee02b9f7ce925a00d12891f864"),
]


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def download(client, name, url, size, checksum):
    directory = DEST if name.endswith(".zip") else DEST / "qwen35"
    directory.mkdir(exist_ok=True)
    path = directory / name
    if path.exists() and digest(path) == checksum:
        return path
    partial = directory / (name + ".download")
    if name.endswith(".zip"):
        response = client.get(url)
        response.raise_for_status()
        partial.write_bytes(response.content)
    else:
        width = 16 * 1024 * 1024

        def block(offset):
            piece = directory / (name + "." + str(offset))
            end = min(offset + width, size) - 1
            if piece.is_file() and piece.stat().st_size == end - offset + 1:
                return piece
            for attempt in range(3):
                try:
                    resp = client.get(url, headers={"Accept-Encoding":"identity","Range": f"bytes={offset}-{end}"})
                    resp.raise_for_status()
                    if resp.headers.get("Content-Range") != f"bytes {offset}-{end}/{size}":
                        raise RuntimeError("下载源未返回请求的分段，请检查网络后重试。")
                    piece.write_bytes(resp.content)
                    return piece
                except httpx.HTTPError:
                    if attempt == 2:
                        raise

        with ThreadPoolExecutor(6) as pool:
            pieces = list(pool.map(block, range(0, size, width)))
        with partial.open("wb") as out:
            for piece in pieces:
                out.write(piece.read_bytes())
                piece.unlink()
    if digest(partial) != checksum:
        raise RuntimeError(f"{name} 校验失败，已停止安装。请检查来源并重试。")
    os.replace(partial, path)
    return path


def selected_files(mode):
    if mode == "voice":
        return FILES[:1]
    if mode == "vision":
        return FILES[1:]
    return FILES


def install(mode, check=False):
    items = selected_files(mode)
    print(f"所选组件共 {sum(row[2] for row in items) / 1e6:.1f} MB，已校验的本机文件会复用。")
    if check:
        pending = 0
        for name, _, size, checksum in items:
            path = (DEST if name.endswith(".zip") else DEST / "qwen35") / name
            cached = path.is_file() and path.stat().st_size == size and digest(path) == checksum
            print("缓存有效" if cached else "需要下载", name)
            if not cached:
                pending += size
        print(f"待下载最多 {pending / 1e6:.1f} MB。仅检查缓存，未下载或解压。")
        return

    DEST.mkdir(exist_ok=True)
    with httpx.Client(timeout=120, follow_redirects=True) as client:
        for item in items:
            print("检查或下载", item[0], flush=True)
            path = download(client, *item)
            if path.suffix == ".zip":
                with zipfile.ZipFile(path) as archive:
                    archive.extractall(DEST / "llama" if path.name == "llama.zip" else DEST)
    print("安装完成，请重新启动食光。")


def main():
    parser = argparse.ArgumentParser(description="按需安装食光本机模型。省略组件时只显示选项，不下载。")
    options = parser.add_mutually_exclusive_group()
    for mode, label in (("voice", "中文语音"), ("vision", "文字与识图"), ("all", "完整离线模型")):
        size = sum(row[2] for row in selected_files(mode)) / 1e6
        options.add_argument("--" + mode, dest="mode", action="store_const", const=mode,
                             help=f"{label}，约 {size:.1f} MB")
    parser.add_argument("--check", action="store_true", help="仅核对所选组件的缓存和下载量，默认检查全部")
    args = parser.parse_args()
    if not args.mode and not args.check:
        parser.print_help()
        return
    install(args.mode or "all", args.check)


if __name__ == "__main__":
    main()
