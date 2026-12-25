"""家庭照片、中文录音和本地视频。只在本机解码。"""
import io
import os
import json
import re
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

from fastapi import HTTPException
from PIL import Image, ImageOps

RUNTIME = (Path(__file__).resolve().parents[1] / ".runtime")
VOICE = RUNTIME / "vosk-model-small-cn-0.22"


def jpeg(data, size=900):
    try:
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as im:
            if im.width * im.height > 24000000:
                raise HTTPException(413, "图片请缩小到 2400 万像素以内。")
            im.thumbnail((size, size))
            out = io.BytesIO()
            ImageOps.exif_transpose(im).convert("RGB").save(out, "JPEG", quality=87)
            return out.getvalue()
    except (OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(415, "无法读取图片，请选择 JPG、PNG 或 WebP。") from None


@lru_cache(maxsize=1)
def voice_model():
    if not VOICE.is_dir():
        raise HTTPException(503, "本机缺少中文语音模型，请先运行安装脚本。")
    # Windows 版 Vosk 无法可靠打开含中文的绝对路径。
    try:
        import vosk
        vosk.SetLogLevel(-1)
        return vosk.Model(os.path.relpath(VOICE))
    except Exception as exc:
        raise HTTPException(503, "无法加载中文语音模型，请在项目目录中启动。") from exc


def recognize(pcm):
    model = voice_model()
    import vosk
    recognizer = vosk.KaldiRecognizer(model, 16000)
    parts = []
    for i in range(0, len(pcm), 8000):
        if recognizer.AcceptWaveform(pcm[i:i + 8000]):
            parts.append(json.loads(recognizer.Result())["text"])
    parts.append(json.loads(recognizer.FinalResult())["text"])
    return "，".join(p for p in parts if p).replace(" ", "")


def video_extract(data):
    import imageio_ffmpeg
    if data[4:8] != b"ftyp":
        raise HTTPException(415, "请使用 MP4 或 MOV 文件。分享链接可在菜谱里收藏。")
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        (root / "clip.mp4").write_bytes(data)
        base = [imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-hide_banner", "-protocol_whitelist",
                "file", "-f", "mov", "-i", "clip.mp4"]

        def run(*args):
            try:
                return subprocess.run(base + list(args), cwd=root, capture_output=True, timeout=45,
                                      creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            except subprocess.TimeoutExpired:
                raise HTTPException(422, "解码超时，请换一段短视频。") from None

        info = run().stderr.decode(errors="replace")
        match = re.search(r"Duration: (\d+):(\d+):([\d.]+)", info)
        if not match:
            raise HTTPException(415, "读不到视频时长，请重新导出为 MP4。")
        h, m, s = map(float, match.groups())
        length = h * 3600 + m * 60 + s
        if not 0 < length <= 120:
            raise HTTPException(422, "请截取 2 分钟以内的片段。")
        rate = min(2, 6 / length)
        run("-t", "120", "-an", "-vf", f"fps={rate},scale=448:448:force_original_aspect_ratio=decrease",
            "-frames:v", "6", "frame%d.jpg")
        frames = [f.read_bytes() for f in sorted(root.glob("frame*.jpg"))]
        if not frames:
            raise HTTPException(415, "没有读到画面，请检查视频。")
        audio = run("-t", "120", "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1")
        words = recognize(audio.stdout) if audio.stdout and VOICE.is_dir() else ""
        return frames, words
