"""照片、家庭点菜和模型路由的回归测试，不会消耗云端额度。"""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

import ai
import cloud
import kitchen
from server import app


class MealFlow(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.enterContext(patch.object(kitchen, "DB", Path(temp.name) / "test.db"))
        self.api = TestClient(app, base_url="http://localhost")
        self.key = "d" * 32
        self.ticket = {"id": self.key, "guest": "圆圆", "note": "少盐",
                       "items": [{"dish": "rice", "name": "炒饭", "count": 2}]}
        self.photo = {"photo": ("test.webp", Path(__file__).with_name("rice.webp").read_bytes(), "image/webp")}

    def test_ticket_replay(self):
        for _ in range(2):
            self.assertEqual(self.api.post("/api/tickets", json=self.ticket).status_code, 200)
        self.assertEqual(len(self.api.get("/api/tickets").json()), 1)
        self.ticket["items"][0]["count"] = 1
        self.assertEqual(self.api.post("/api/tickets", json=self.ticket).status_code, 409)
        self.ticket["items"][0]["count"] = -1
        self.assertEqual(self.api.post("/api/tickets", json=self.ticket).status_code, 422)

    def test_ticket_steps(self):
        self.api.post("/api/tickets", json=self.ticket)
        def progress(before, after):
            return self.api.patch("/api/tickets/" + self.key, json={"before": before, "after": after}).status_code
        self.assertEqual(progress(0, 2), 422)
        self.assertEqual(progress(0, 1), 200)
        self.assertEqual(progress(0, 1), 409)
        self.assertEqual(progress(1, -1), 422)
        self.assertEqual(progress(1, 2), 200)
        self.assertEqual(progress(2, 3), 200)
        self.assertEqual(self.api.get("/api/tickets").json()[0]["status"], 3)

    def test_withdraw(self):
        self.api.post("/api/tickets", json=self.ticket)
        self.assertEqual(self.api.patch("/api/tickets/" + self.key, json={"before": 0, "after": -1}).status_code, 200)
        self.assertEqual(self.api.get("/api/tickets").json()[0]["status"], -1)

    def test_scan(self):
        good = {"title": "米饭", "foods": [{"name": "米饭", "grams": 160}]}
        with patch.object(ai, "infer", return_value=good) as model:
            self.assertEqual(self.api.post("/api/scan", files=self.photo).json(), good)
            self.assertEqual(model.call_args.kwargs["model"], "local")
            self.assertTrue(model.call_args.args[1][0].startswith(b"\xff\xd8"))
            model.return_value = {"foods": [{"name": "水", "grams": -1}]}
            self.assertEqual(self.api.post("/api/scan", files=self.photo).status_code, 422)
        self.assertEqual(self.api.post("/api/scan", files={"photo": ("food.jpg", b"bad")}).status_code, 415)

    def test_no_model_no_send(self):
        with patch.dict(os.environ, {"ZHIPU_API_KEY": ""}), patch.object(httpx.AsyncClient, "post") as post:
            for model, code in [("glm-4.6v-flash", 503), ("glm-4.7-flash", 422), ("other", 422)]:
                reply = self.api.post("/api/scan", files=self.photo, data={"model": model})
                self.assertEqual(reply.status_code, code)
            post.assert_not_called()

    def test_providers(self):
        def handle(request):
            if request.url.path == '/health':
                return httpx.Response(200)
            obj = json.loads(request.content)
            platform, vision = cloud.MODELS[obj["model"]]
            self.assertEqual(str(request.url), cloud.SERVICES[platform][0])
            self.assertEqual(request.headers["authorization"], "Bearer unit-" + platform.encode().hex())
            data = obj["messages"][-1]["content"]
            if vision:
                self.assertTrue(data[0]["image_url"]["url"].startswith("data:image/jpeg;base64,"))
                result = {"title": "鸡蛋", "foods": [{"name": "煎蛋", "grams": 50}]}
            else:
                self.assertIsInstance(data, str)
                result = {"pick": 0, "tip": "可以加点蔬菜。"}
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(result)}}]})
        fake = {name: "unit-" + service.encode().hex() for service, (_, name) in cloud.SERVICES.items()}
        client = httpx.AsyncClient
        with patch.dict(os.environ, fake), patch.object(httpx, "AsyncClient", lambda **kw: client(
                transport=httpx.MockTransport(handle), **kw)):
            for model, (_, vision) in cloud.MODELS.items():
                if vision:
                    response = self.api.post("/api/scan", data={"model": model}, files=self.photo)
                else:
                    response = self.api.post("/api/coach", json={"goal": "维持", "portion": 500, "protein": 30,
                        "model": model, "candidates": [{"name": "炒饭", "kcal": 400, "protein": 12}]})
                self.assertEqual(response.status_code, 200, (model,response.text))
            status = self.api.get("/api/status").text
            for value in fake.values():
                self.assertNotIn(value, status)

    def test_cloud_limit(self):
        with patch.dict(os.environ, {"ZHIPU_API_KEY": "local-test"}), patch.object(
                httpx.AsyncClient, "post", return_value=httpx.Response(429)) as call:
            res = self.api.post("/api/scan", data={"model": "glm-4.6v-flash"}, files=self.photo)
            self.assertEqual(res.status_code, 429)
            call.assert_called_once()

    def test_provider_busy(self):
        with patch.dict(os.environ, {"ZHIPU_API_KEY": "local-test"}), patch.object(
                httpx.AsyncClient, "post", return_value=httpx.Response(429, json={"error":{"code":"1305"}})):
            response = self.api.post("/api/scan", data={"model": "glm-4.6v-flash"}, files=self.photo)
            self.assertEqual(response.status_code, 429)
            self.assertIn("1305", response.json()["detail"])

    def test_external_settings(self):
        from run_cloud import configure
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {}, clear=True):
            conf = Path(tmp)/"settings.txt"
            conf.write_text("Agnes：\n密钥：temporary-value\n智谱\n密钥：another-value\n", encoding="utf-8")
            configure(conf)
            self.assertEqual(os.getenv("AGNES_API_KEY"), "temporary-value")
            self.assertEqual(os.getenv("ZHIPU_API_KEY"), "another-value")
            self.assertIsNone(os.getenv("MODELSCOPE_API_TOKEN"))
