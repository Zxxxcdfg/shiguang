"""照片、家庭点菜和模型路由的回归测试，不会消耗云端额度。"""
from concurrent.futures import ThreadPoolExecutor
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from backend import ai
from backend import cloud
from backend import kitchen
from backend.server import app


class MealFlow(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.enterContext(patch.object(kitchen, "DB", Path(temp.name) / "test.db"))
        self.api = TestClient(app, base_url="http://localhost")
        self.key = "d" * 32
        self.ticket = {"id": self.key, "guest": "圆圆", "note": "少盐",
                       "items": [{"dish": "rice", "name": "炒饭", "count": 2}]}
        self.photo = {"photo": ("test.webp", (Path(__file__).resolve().parents[1] / "frontend/rice.webp").read_bytes(), "image/webp")}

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

    def test_only_one_cook_can_claim(self):
        self.api.post("/api/tickets", json=self.ticket)
        path = "/api/tickets/" + self.key

        def claim(name):
            return self.api.patch(path, json={"before": 0, "after": 1, "cook": name}).status_code

        names = ["小米", "阿禾"]
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(claim, names))
        self.assertEqual(sorted(results), [200, 409])
        winner = names[results.index(200)]
        self.assertEqual(self.api.get("/api/tickets").json()[0]["cook"], winner)
        # 原请求重发不会修改接单人，也不会生成重复菜单。
        self.assertEqual(self.api.post("/api/tickets", json=self.ticket).status_code, 200)
        self.assertEqual(self.api.patch(path, json={"before": 1, "after": 2, "cook": "抢单"}).status_code, 422)
        self.assertEqual(self.api.patch(path, json={"before": 1, "after": 2}).status_code, 200)
        finish = {"before": 2, "after": 3, "thanks": "  今天我洗碗！ "}
        self.assertEqual(self.api.patch(path, json=finish).status_code, 200)
        self.assertEqual(self.api.patch(path, json={**finish, "thanks": "替换"}).status_code, 409)
        ticket, = self.api.get("/api/tickets").json()
        self.assertEqual((ticket["cook"], ticket["thanks"]), (winner, "今天我洗碗！"))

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

    def test_reject_unsupported_video_before_extraction(self):
        video = {"media": ("meal.mp4", b"placeholder", "video/mp4")}
        with patch.object(ai, "video_extract", return_value=([], "")) as extract, patch.object(ai, "generate", return_value={}) as generate:
            for model in ("glm-4v-flash", "glm-4.7-flash"):
                result = self.api.post("/api/suggest", data={"model": model}, files=video)
                self.assertEqual(result.status_code, 422)
                self.assertIn("视频", result.json()["detail"])
            extract.assert_not_called()
            generate.assert_not_called()
        options = {m["id"]: m for m in cloud.options()}
        self.assertTrue(options["glm-4v-flash"]["vision"])
        self.assertFalse(options["glm-4v-flash"]["video"])
        self.assertTrue(options["glm-4.6v-flash"]["video"])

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

    def test_guest_coach(self):
        with patch.object(ai, "infer", return_value={"pick": 0, "tip": "可以配些青菜。"}) as model:
            response = self.api.post("/api/coach", json={
                "goal": None, "portion": None, "protein": None,
                "candidates": [{"name": "炒饭", "kcal": 400, "protein": 12, "matched": 2}]})
            self.assertEqual(response.status_code, 200)
            self.assertIsNone(json.loads(model.call_args.args[0])["goal"])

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
        from backend.run_cloud import configure
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {}, clear=True):
            conf = Path(tmp)/"settings.txt"
            conf.write_text("Agnes：\n密钥：temporary-value\n智谱\n密钥：another-value\n", encoding="utf-8")
            configure(conf)
            self.assertEqual(os.getenv("AGNES_API_KEY"), "temporary-value")
            self.assertEqual(os.getenv("ZHIPU_API_KEY"), "another-value")
            self.assertIsNone(os.getenv("MODELSCOPE_API_TOKEN"))

    def test_isolated_workflow(self):
        from backend import workflow
        client = TestClient(workflow.app)
        with patch.dict(os.environ, {"SHIGUANG_WORKFLOW_TOKEN": ""}):
            self.assertEqual(client.get("/api/v1/foods").status_code, 503)
        with patch.dict(os.environ, {"SHIGUANG_WORKFLOW_TOKEN": "unit-only"}):
            self.assertEqual(client.get("/api/v1/foods").status_code, 401)
            client.headers["Authorization"] = "Bearer wrong"
            self.assertEqual(client.post("/api/v1/meal", json={"items":[{"food":1,"grams":200}]}).status_code, 401)
            client.headers["Authorization"] = "Bearer unit-only"
            foods = client.get("/api/v1/foods").json()
            self.assertEqual(len(foods), 171)
            self.assertEqual(foods[1]["fdc_id"], 168878)
            self.assertEqual(client.get("/api/book").status_code, 404)
            schema = self.api.get("/api/v1/openapi.json").json()
            self.assertEqual(set(schema["paths"]), {"/api/v1/foods", "/api/v1/scan", "/api/v1/pantry", "/api/v1/meal",
                                                   "/api/v1/chat", "/api/v1/chat/{conversation_id}"})
            self.assertNotIn("unit-only", str(schema))
            for path, op in schema["paths"].items():
                self.assertIn("security", next(iter(op.values())))

    def test_pantry_review(self):
        data = {"items": ["西红柿", "番茄", " 鸡蛋 ", "米饭200克", 1], "uncertain": ["番茄", "青椒"]}
        with patch.object(ai, "infer", return_value=data) as model:
            res = self.api.post("/api/v1/pantry", files=self.photo)
            self.assertEqual(res.json(), {"status": "needs_review", "items": ["番茄", "鸡蛋"],
                                          "uncertain": ["青椒"]})
            model.return_value = {"items": [], "uncertain": ["香菜"]}
            self.assertEqual(self.api.post("/api/v1/pantry", files=self.photo).json()["items"], [])
            model.return_value = {"items": [], "uncertain": []}
            self.assertEqual(self.api.post("/api/v1/pantry", files=self.photo).status_code, 422)
            model.return_value = {"items": "米饭"}
            self.assertEqual(self.api.post("/api/v1/pantry", files=self.photo).status_code, 502)

    def test_workflow_scan(self):
        names = ["宫保鸡丁", "米饭（熟）", "鸡胸肉（生）", "鸡肉丁", "青豆", "烤蔬菜", "鸡蛋", "胡萝卜丁"]
        data = {"title": "炒饭", "foods": [{"name": n, "grams": 30} for n in names]}
        with patch.object(ai, "infer", return_value=data):
            out = self.api.post("/api/v1/scan", files=self.photo).json()
        self.assertEqual(out["status"], "needs_review")
        self.assertEqual([item["food"] for item in out["foods"]], [103, 1, 35, 112, None, None, 34, 62])
        self.assertEqual(out["foods"][4]["choices"], [46,45])

    def test_mixed_meal_choices(self):
        names = ["卤鸭腿", "鸡腿", "主食", "卤蛋", "西蓝花", "青菜", "米粉", "鸭腿饭"]
        data = {"title": "组合餐", "foods": [{"name": name, "grams": 85} for name in names]}
        with patch.object(ai, "infer", return_value=data):
            out = self.api.post("/api/v1/scan", files=self.photo).json()
        rows = out["foods"]
        self.assertEqual([r["food"] for r in rows], [None, None, None, None, 61, 93, None, None])
        self.assertEqual([r["choices"] for r in rows[:4]],
                         [[90, 168, 169, 170], [169, 170, 90, 168], [1, 65, 92], [32]])
        self.assertEqual(rows[6]["choices"], [92, 146])
        self.assertFalse(rows[7]["choices"])
        self.assertEqual(out["status"], "needs_review")

    def test_meat_is_not_a_whole_rice_dish(self):
        names = ["鸡肉块", "卤肉", "卤肉饭", "带骨鸡块"]
        data = {"title": "套餐", "foods": [{"name": name, "grams": 100} for name in names]}
        with patch.object(ai, "infer", return_value=data):
            rows = self.api.post("/api/v1/scan", files=self.photo).json()["foods"]
        self.assertEqual([r["food"] for r in rows], [None] * 4)
        self.assertEqual(rows[0]["choices"], [169, 170, 112])
        self.assertIn(38, rows[1]["choices"])
        self.assertFalse(rows[2]["choices"])
        self.assertEqual(rows[3]["choices"], rows[0]["choices"])

    def test_workflow_nutrition(self):
        data = {"items": [{"food": 1, "grams": 200}], "percent": 50}
        with patch.object(ai, "generate") as model:
            out = self.api.post("/api/v1/meal", json=data).json()
            model.assert_not_called()
            self.assertEqual(out["consumed_g"], 100)
            self.assertIsNone(out["dish"])
            self.assertEqual(out["nutrition"], {"kcal":130, "protein_g":2.69, "carbs_g":28.2,
                             "fat_g":0.28, "fiber_g":0.4, "sodium_mg":1})
            self.assertIn("2022", out["guidance"]["source"])
            self.assertIn("全天", out["guidance"]["daily"])
            model.return_value = {"dish": kitchen.Dish(name="炒饭", servings=1, category="主食", minutes=10,
                                  ingredients=[{"name": "米饭", "grams": 200}], steps=["炒匀", "盛出"])}
            result = self.api.post("/api/v1/meal", json={**data, "recipe":True, "preference":"少油"}).json()
            prompt, frames, provider = model.call_args.args
            self.assertIn("200.0克", prompt)
            self.assertIn("少油", prompt)
            self.assertEqual((frames,provider), ([], "local"))
            self.assertEqual(result["nutrition"], out["nutrition"])
            self.assertEqual(result["dish"]["name"], "炒饭")

    def test_workflow_confirmation(self):
        row = {"food": 1, "grams": 200}
        for item in [row, {"food":99, "grams": 100}]:
            data = {"items":[row,item]}
            self.assertEqual(self.api.post("/api/v1/meal", json=data).status_code, 409)
            self.assertEqual(self.api.post("/api/v1/meal", json={**data,"separate":True}).status_code, 200)
        for bad in ({"items":[]}, {"percent":0}, {"recipe":"true"}, {"items":[{"food":171,"grams":50}]},
                    {"items":[{"food":None,"grams":50}]}, {"items":[{"food":1,"grams":0}]}):
            self.assertEqual(self.api.post("/api/v1/meal", json={"items":[row],**bad}).status_code, 422)
