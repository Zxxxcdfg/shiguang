"""构建食光 Android 调试 APK。Windows x64，JDK 16+，Android 35。"""
import argparse
import hashlib
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
import zipfile
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
ANDROID = ROOT / "android"
WORK = ROOT / ".runtime" / "android"
SDK = WORK / "sdk"
BUILD = SDK / "build-tools/35.0.0"
PLATFORM = SDK / "platforms/android-35/android.jar"
KEYSTORE = WORK / "debug.keystore"
OUT = WORK / "ShiGuang-debug.apk"
PACKAGES = [
    ("platform-35_r02.zip", PLATFORM.parent, "0988cacad01b38a18a47bac14a0695f246bc76c1b06c0eeb8eb0dc825ab0c8e0"),
    ("build-tools_r35_windows.zip", BUILD, "5753c679a1b90bcf6fbc9945a2ce39dfb9e74f1df0831a1e1866ae5b594326f0"),
    ("platform-tools-latest-windows.zip", SDK / "platform-tools", "89d108360a3bf2924d3bea837239edaccc22fd6ff5befd3787c4348a9fe4f09d")
]
VISION = {
    "food.tflite": (
        "https://www.kaggle.com/api/v1/models/google/aiy/tfLite/vision-classifier-food-v1/1/download/1.tflite",
        "03dd6d9129501f97be00775d9e17b5d9ad13be730149352adb8f4ca953b7a650"),
    "segment.tflite": (
        "https://www.kaggle.com/api/v1/models/google/mobile-food-segmenter-v1/tfLite/seefood-segmenter-mobile-food-segmenter-v1/1/download/1.tflite",
        "edb7df52467afd02a502d7765ca7ac82e63ad86082c72e18135764f1b1817b52"),
    "detect.tflite": (
        "https://www.kaggle.com/api/v1/models/tensorflow/efficientdet/tfLite/lite0-detection-metadata/1/download/1.tflite",
        "2e04c53bfeac0ac2a30c057c7e2a777594ce39baaac35a92f74fb1e8c4fc4e0b"),
    "litert.aar": (
        "https://dl.google.com/dl/android/maven2/com/google/ai/edge/litert/litert/1.4.1/litert-1.4.1.aar",
        "815ef39f7d40f579adda1c7bcb7ce090685fb286777ffd8283f33202f67da1b4"),
    "litert-api.aar": (
        "https://dl.google.com/dl/android/maven2/com/google/ai/edge/litert/litert-api/1.4.1/litert-api-1.4.1.aar",
        "ce5f6cc1924f0b9eb0fc339e0d3a3e6c9d041b9deb5e99f800fd6a42150f1875"),
}
SPEECH = {
    "speech.tar.bz2": (
        "https://github.com/k2-fsa/sherpa-ncnn/releases/download/models/sherpa-ncnn-streaming-zipformer-zh-14M-2023-02-23.tar.bz2",
        "b12f7af0ee53b9ec7089579349b8536d03ec0b4a0e1f4d8ea26be14c395e597f"),
    "runtime.tar.bz2": (
        "https://github.com/k2-fsa/sherpa-ncnn/releases/download/v2.1.15/sherpa-ncnn-v2.1.15-android.tar.bz2",
        "7fbdb6f8bb1f8ec092467ed61d9ec85c01f060d125ccf632ef9d7ec5816d4a65"),
    "license-ncnn.txt": (
        "https://raw.githubusercontent.com/Tencent/ncnn/c4193aadbbb56582aa87b1850dd3d98fb8fd936d/LICENSE.txt",
        "7c974bac98848df46be1af5bdaa3c3c9c01f6082a90f55caeb7f60c6208aa255"),
    "slicense": (
        "https://raw.githubusercontent.com/k2-fsa/sherpa-ncnn/v2.1.15/LICENSE",
        "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"),
}
ASSETS = """index.html account.js journal.js journal.css trends.js trends.css coach.js coach.css wallpaper.js theme.js theme.css styles.css meals.css app.js meals.js tips.js wellness.js recipes.js foods.js
voice.js recorder.js bowl.webp salmon.webp rice.webp egg.webp chicken.webp tomato.webp
fruit.webp veggie.webp remind.js vision.js storage.js speech.js assistant.js assistant.css remind.css reminders.txt""".split()
ICON = """<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp"
 android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
 <path android:fillColor="#224938" android:pathData="M54,0A54,54 0,1 1,54,108A54,54 0,1 1,54,0Z"/>
 <path android:fillColor="#ff8858" android:pathData="M21,46H87Q83,78 54,78Q25,78 21,46M40,76H68V81H40z"/>
 <path android:strokeColor="#fff5dd" android:strokeWidth="4" android:strokeLineCap="round"
 android:pathData="M39,38C31,30 44,30 38,23M54,38C46,30 60,30 54,22M69,38C61,30 75,30 69,23M40,55v3M68,55v3M48,62q6,7 12,0"/>
</vector>"""


def ensure_sdk():
    for name, dest, sha in PACKAGES:
        if (dest / "source.properties").exists():
            continue
        archive = WORK / name
        if not archive.is_file():
            print("下载 Android SDK", name)
            url = "https://dl.google.com/android/repository/" + name
            response = httpx.get(url, follow_redirects=True, timeout=150)
            response.raise_for_status()
            if hashlib.sha256(response.content).hexdigest() != sha:
                raise SystemExit("SDK 文件与发布时校验值不一致，请检查版本。")
            archive.write_bytes(response.content)
        if hashlib.sha256(archive.read_bytes()).hexdigest() != sha:
            raise SystemExit(f"{name} 校验失败")
        with tempfile.TemporaryDirectory(dir=WORK) as tmp:
            with zipfile.ZipFile(archive) as z:
                z.extractall(tmp)
            dest.parent.mkdir(parents=True, exist_ok=True)
            next(Path(tmp).iterdir()).rename(dest)


def cache_components(folder, components):
    # Cache only on the build machine. The installed application never fetches models.
    cache = WORK / folder
    cache.mkdir(exist_ok=True)
    for name, (url, digest) in components.items():
        path = cache / name
        if not path.is_file():
            print("下载离线组件", name)
            response = httpx.get(url, follow_redirects=True, timeout=150)
            response.raise_for_status()
            if hashlib.sha256(response.content).hexdigest() != digest:
                raise SystemExit(f"{name} 下载内容校验失败")
            path.write_bytes(response.content)
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise SystemExit(f"{name} 校验失败，请检查 {path}")
    return cache


def prepare_speech():
    cache = cache_components("speech", SPEECH)
    folder = Path("assets/speech")
    folder.mkdir()
    with tarfile.open(cache / "speech.tar.bz2") as model:
        for member in model:
            name = Path(member.name).name.replace("_jit_trace-pnnx.ncnn", "")
            if member.isfile() and re.fullmatch(r"tokens[.]txt|(encoder|decoder|joiner)[.](bin|param)", name):
                (folder / name).write_bytes(model.extractfile(member).read())
    if len(list(folder.iterdir())) != 7:
        raise ValueError("离线语音模型不完整")
    for name in ("license-ncnn.txt", "slicense"):
        shutil.copyfile(cache / name, folder / name)
    (folder / "NOTICE.txt").write_text(
        "Sherpa-ncnn v2.1.15 and Chinese Zipformer 14M (Apache-2.0, see slicense).\n"
        "ncnn licensing and notices: license-ncnn.txt. Model files renamed, contents unchanged.\n"
        + "\n".join(url for url, _ in SPEECH.values()), encoding="utf8")


def compact_model(source, target):
    """Store convolution weights and biases as float16, with float32 execution on LiteRT."""
    import copy
    try:
        import flatbuffers
        from ai_edge_litert import schema_py_generated as tfl
    except ImportError as exc:
        raise SystemExit("构建 APK 需要额外安装 python -m pip install ai-edge-litert==2.5.0") from exc

    model = tfl.ModelT.InitFromObj(tfl.Model.GetRootAsModel(source.read_bytes(), 0))
    graph = model.subgraphs[0]
    if source.name == "segment.tflite":
        # Use the decoder grid directly. Upsampling 26 channels to 513² wastes 26 MB.
        resize, softmax, crop, final = graph.operators[-4:]
        codes = [model.operatorCodes[op.opcodeIndex].deprecatedBuiltinCode
                 for op in (resize, softmax, crop, final)]
        logits = graph.tensors[resize.inputs[0]]
        op = tfl.BuiltinOperator
        if codes != [op.RESIZE_BILINEAR, op.SOFTMAX, op.SLICE, op.RESIZE_BILINEAR] or list(logits.shape) != [1, 129, 129, 26]:
            raise ValueError("分区模型输出已改变，请核对版本")
        softmax.inputs = [resize.inputs[0]]
        graph.tensors[softmax.outputs[0]].shape = logits.shape
        graph.operators[-4:] = [softmax]
        graph.outputs = softmax.outputs
    # The APK reads its labels separately from the pinned originals.
    model.metadata = None
    model.metadataBuffer = None
    dequant = tfl.OperatorCodeT()
    dequant.builtinCode = dequant.deprecatedBuiltinCode = tfl.BuiltinOperator.DEQUANTIZE
    dequant.version = 3
    model.operatorCodes.append(dequant)
    conversions = []
    # Use the same storage type for weights and biases so XNNPACK can fuse them.
    params = {index for op in graph.operators
              if model.operatorCodes[op.opcodeIndex].deprecatedBuiltinCode in
              (tfl.BuiltinOperator.CONV_2D, tfl.BuiltinOperator.DEPTHWISE_CONV_2D)
              for index in op.inputs[1:3]}
    for index in sorted(params):
        kernel = graph.tensors[index]
        data = model.buffers[kernel.buffer]
        packed = copy.copy(kernel)
        packed.name += b"/fp16"
        packed.type = tfl.TensorType.FLOAT16
        data.data = data.data.view("<f4").astype("<f2").view("u1")
        kernel.buffer = 0
        convert = tfl.OperatorT()
        convert.opcodeIndex = len(model.operatorCodes) - 1
        convert.inputs = [len(graph.tensors)]
        convert.outputs = [index]
        graph.tensors.append(packed)
        conversions.append(convert)
    graph.operators[:0] = conversions
    builder = flatbuffers.Builder(0)
    builder.Finish(model.Pack(builder), file_identifier=b"TFL3")
    target.write_bytes(builder.Output())


def prepare_vision():
    cache = cache_components("vision", VISION)
    for name in VISION:
        path = cache / name
        if name in ("food.tflite", "segment.tflite"):
            compact_model(path, Path("assets") / name)
        elif name == "detect.tflite":
            shutil.copyfile(path, Path("assets") / name)
        else:
            with zipfile.ZipFile(path) as aar:
                Path(name.replace(".aar", ".jar")).write_bytes(aar.read("classes.jar"))
                Path("assets", name + ".LICENSE").write_bytes(aar.read("LICENSE"))
    with zipfile.ZipFile(cache / "food.tflite") as model:
        Path("assets/dishes.txt").write_bytes(model.read("probability-labels-en.txt"))
    Path("assets/NOTICE.txt").write_text(
        "Google AIY Food V1 (1), Google Mobile Food Segmenter V1 (1), EfficientDet-Lite0 (1) and Google LiteRT 1.4.1.\n"
        "ShiGuang changes: float16 convolution weights and biases in AIY Food and Mobile Food Segmenter.\n"
        "Segmenter returns the 129x129 decoder grid. EfficientDet-Lite0 unchanged.\n"
        "Apache License 2.0, see litert.aar.LICENSE and litert-api.aar.LICENSE.\n"
        + "\n".join(url for url, _ in VISION.values()), encoding="utf8")


def run(*args):
    subprocess.run(args, check=True)


def build(tmp):
    os.chdir(tmp)
    logo = Path("res/drawable/logo.xml")
    logo.parent.mkdir(parents=True)
    logo.write_text(ICON, encoding="utf8")
    # Android 12 draws the icon on a 288 dp canvas. Match the 108 dp in-app cover.
    Path("res/drawable/launch.xml").write_text("""<inset xmlns:android="http://schemas.android.com/apk/res/android"
 android:drawable="@drawable/logo" android:inset="90dp"/>""", encoding="utf8")
    Path("res/values").mkdir()
    Path("res/values/styles.xml").write_text("""<resources>
 <style name="Launch" parent="@android:style/Theme.Material.Light.NoActionBar">
  <item name="android:windowBackground">#FBFAF6</item>
  <item name="android:windowSplashScreenBackground">#FBFAF6</item>
  <item name="android:windowSplashScreenAnimatedIcon">@drawable/launch</item>
 </style>
</resources>""", encoding="utf8")
    Path("res/drawable/notification.xml").write_text("""<vector xmlns:android="http://schemas.android.com/apk/res/android"
 android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
 <path android:fillColor="#ffffffff" android:pathData="M2,10H22Q21,18 14,19V21H10V19Q3,18 2,10M7,8Q4,6 7,2Q6,4 9,6L9,8ZM13,8Q10,6 13,2Q12,4 15,6L15,8ZM18,8Q15,6 18,2Q17,4 20,6L20,8Z"/>
</vector>""", encoding="utf8")
    Path("assets").mkdir()
    prepare_vision()
    for name in ASSETS:
        folder = ANDROID if name.startswith("remind") or name in ("vision.js", "storage.js", "speech.js", "assistant.js", "assistant.css") else ROOT / "frontend"
        shutil.copyfile(folder / name, Path("assets") / name)
    # Only the packaged Android screen loads the native controls.
    entry = Path("assets/index.html")
    html = entry.read_text(encoding="utf8").replace('<script defer src="/app.js">',
        '<link rel="stylesheet" href="/remind.css"><script defer src="/remind.js"></script><script defer src="/vision.js"></script><script defer src="/storage.js"></script><script defer src="/speech.js"></script><link rel="stylesheet" href="/assistant.css"><script defer src="/assistant.js"></script><script defer src="/app.js">')
    entry.write_bytes(html.encode("utf8"))
    aapt = BUILD / "aapt2.exe"
    run(aapt, "compile", "--dir", "res", "-o", "resources.zip")
    shutil.copyfile(ANDROID / "AndroidManifest.xml", "AndroidManifest.xml")
    run(aapt, "link", "-o", "app.apk", "-I", os.path.relpath(PLATFORM), "--manifest", "AndroidManifest.xml",
        "-A", "assets", "-0", "tflite", "resources.zip")
    link = os.getenv("SHIGUANG_MINIPROGRAM_URL", "").strip()
    if link and not re.fullmatch(r"https://wxaurl\.cn/[a-zA-Z0-9_-]{1,128}", link):
        raise ValueError("请填写微信生成的 https://wxaurl.cn/ 官方 URL Link")
    Path("Links.java").write_text(
        'package cn.shiguang.kitchen; final class Links { static final String WECHAT = "' + link + '"; }',
        encoding="utf8")
    Path("classes").mkdir()
    jars = ["litert.jar", "litert-api.jar"]
    run("javac", "-encoding", "UTF-8", "--release", "8", "-classpath", os.pathsep.join([str(PLATFORM), *jars]),
        "-d", "classes", "Links.java", ANDROID / "SherpaNcnn.java", ANDROID / "FoodClassifier.java", ANDROID / "CloudAssistant.java", ANDROID / "AssistantKey.java", ANDROID / "SchoolAgent.java", ANDROID / "Narrator.java", ANDROID / "PhotoProvider.java", ANDROID / "MainActivity.java", ANDROID / "ReminderPlan.java", ANDROID / "Reminders.java")
    run("java", "-cp", BUILD / "lib/d8.jar", "com.android.tools.r8.D8", "--lib", PLATFORM,
        "--min-api", "26", "--output", ".", *jars, *Path("classes").rglob("*.class"))
    prepare_speech()
    with zipfile.ZipFile("app.apk","a") as apk:
        apk.write("classes.dex")
        for path in sorted(Path("assets/speech").iterdir()):
            apk.write(path, compress_type=zipfile.ZIP_STORED if path.suffix == ".bin" else zipfile.ZIP_DEFLATED)
        with tarfile.open(WORK / "speech/runtime.tar.bz2") as runtime:
            for entry in runtime:
                if entry.isfile() and entry.name.startswith("./jniLibs/") and entry.name.endswith(".so"):
                    apk.writestr("lib/" + entry.name[len("./jniLibs/"):], runtime.extractfile(entry).read(), zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(WORK / "vision/litert.aar") as aar:
            for name in aar.namelist():
                if name.startswith("jni/") and name.endswith(".so"):
                    apk.writestr("lib/" + name[4:], aar.read(name), zipfile.ZIP_DEFLATED)
    run(BUILD / "zipalign.exe", "-f", "4", "app.apk", "aligned.apk")
    if not KEYSTORE.exists():
        run("keytool", "-genkeypair", "-keystore", KEYSTORE, "-storepass", "android", "-keypass",
            "android", "-alias", "androiddebugkey", "-dname", "CN=Android Debug,O=Android,C=CN",
            "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000")
    signer = ["java", "-jar", BUILD / "lib/apksigner.jar"]
    run(*signer, "sign", "--ks", KEYSTORE, "--ks-pass", "pass:android", "--out", "signed.apk", "aligned.apk")
    run(*signer, "verify", "--verbose", "signed.apk")
    shutil.copyfile("signed.apk", OUT)
    print(OUT)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--install", metavar="SERIAL", help="安装到指定的测试设备并转发本机 8000 端口")
    args = parser.parse_args()
    WORK.mkdir(parents=True, exist_ok=True)
    ensure_sdk()
    if not shutil.which("keytool") and shutil.which("java"):
        settings = subprocess.run(["java", "-XshowSettings:properties", "-version"], capture_output=True)
        for line in settings.stderr.decode(errors="replace").splitlines():
            if line.strip().startswith("java.home = "):
                os.environ["PATH"] = str(Path(line.split(" = ", 1)[1].strip()) / "bin") + os.pathsep + os.environ["PATH"]
    for cmd in ("java", "javac", "keytool"):
        if not shutil.which(cmd):
            raise SystemExit("请先将 JDK 的 bin 目录加入本终端 PATH，缺少 " + cmd)
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        try:
            build(tmp)
        finally:
            os.chdir(ROOT)
    if args.install:
        adb = [SDK / "platform-tools/adb.exe", "-s", args.install]
        run(*adb, "install", "-r", OUT)
        run(*adb, "reverse", "tcp:8000", "tcp:8000")
