"""食光 Web 版回归测试，使用独立临时数据库。"""
import base64
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from backend import ai
from backend import kitchen
from backend import media
from backend.server import app


class KitchenTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db = patch.object(kitchen, "DB", Path(tmp.name) / "demo.sqlite3")
        db.start()
        self.addCleanup(db.stop)
        self.client = TestClient(app, base_url="http://localhost")
        self.key = "a" * 32
        self.dish = {"name": "番茄炒蛋", "minutes": 10, "category": "家常菜", "servings": 2,
                     "ingredients": [{"name": "番茄", "grams": 180, "food": 4},
                                     {"name": "鸡蛋", "grams": 110, "food": 5}],
                     "steps": ["炒鸡蛋至熟透", "加入番茄翻炒"]}
        self.book = {"version": 0, "dishes": {self.key: self.dish}}
        image = io.BytesIO()
        Image.new("RGB", (32, 32), "red").save(image, format="PNG")
        self.png = image.getvalue()

    def test_save_read_conflict_delete(self):
        self.dish["cover"] = base64.b64encode(self.png).decode()
        self.book.update(favorites=[self.key], plans=[{"dish": self.key, "day": "2026-12-25",
                         "meal": "晚餐", "chef": "我"}], checked=["番茄"], preference="少油")
        saved = self.client.put("/api/book", json=self.book).json()
        self.assertEqual(saved["version"], 1)
        stored = saved["dishes"][self.key]
        self.assertNotIn("cover", stored)
        photo = stored["image"]
        self.assertEqual(self.client.get(photo).headers["content-type"], "image/jpeg")
        self.assertEqual(self.client.put("/api/book", json=self.book).status_code, 409)
        reopened = TestClient(app, base_url="http://localhost")
        self.assertEqual(reopened.get("/api/book").json(), saved)
        self.assertEqual(reopened.put("/api/book", json={"version": 1}).status_code, 200)
        self.assertEqual(self.client.get(photo).status_code, 404)

    def test_food_catalog_boundary(self):
        ingredient = self.dish["ingredients"][0]
        ingredient.update(name="鸡腿肉（炖熟去皮）", food=170)
        saved = self.client.put("/api/book", json=self.book)
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(self.client.get("/api/book").json()["dishes"][self.key]["ingredients"][0], ingredient)
        self.book["version"] = 1
        ingredient["food"] = 171
        self.assertEqual(self.client.put("/api/book", json=self.book).status_code, 422)

    def test_input_errors(self):
        for key, value in [("servings", 0), ("steps", ["   "]), ("link", "javascript:void(0)"),
                           ("image", "https://example.invalid/a.webp"), ("ingredients", []),
                           ("ingredients", [{"name": "米饭", "grams": -1}])]:
            with self.subTest(field=key):
                dish = {**self.dish, key: value}
                res = self.client.put("/api/book", json={"version": 0, "dishes": {self.key: dish}})
                self.assertEqual(res.status_code, 422)
        self.assertEqual(self.client.get("/api/book").json()["version"], 0)

    def test_access(self):
        for path in ["/server.py", "/.env", "/.runtime/model.log", "/data/kitchen.sqlite3"]:
            self.assertEqual(self.client.get(path).status_code, 404)
        bad = self.client.post("/api/listen", headers={"Origin": "https://example.invalid"})
        self.assertEqual(bad.status_code, 403)
        self.assertEqual(self.client.get("/", headers={"Host": "example.invalid"}).status_code, 400)

    def test_photo_and_video(self):
        post = self.client.post
        self.assertEqual(post("/api/suggest").status_code, 422)
        for name in ("bad.mp4", "bad.png"):
            self.assertEqual(post("/api/suggest", files={"media": (name, b"bad")}).status_code, 415)
        with patch.object(ai, "generate", return_value={"dish": self.dish, "seen": "示例"}) as model:
            result = post("/api/suggest", files={"media": ("dish.png", self.png)}).json()
            self.assertEqual(result["frames"], 1)
            self.assertTrue(model.call_args.args[1][0].startswith(b"\xff\xd8"))
            with patch.object(ai, "video_extract", return_value=([self.png] * 2, "先炒鸡蛋")):
                result = post("/api/suggest", files={"media": ("test.mp4", b"mock")}).json()
                self.assertEqual(len(result["previews"]), 2)
                self.assertIn("先炒鸡蛋", model.call_args.args[0])

    def test_voice(self):
        post = self.client.post
        self.assertEqual(post("/api/listen", files={"audio": ("a", b"x")}).status_code, 422)
        with patch.object(ai, "recognize", return_value="下一步"):
            result = post("/api/listen", files={"audio": ("a", bytes(32000))})
            self.assertEqual(result.json()["text"], "下一步")

    @unittest.skipUnless(media.VOICE.exists(), "未安装本机语音模型")
    def test_real_silence(self):
        self.assertEqual(media.recognize(bytes(32000)), "")
