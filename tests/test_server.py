"""离线协议测试，不调用模型。执行 python -m unittest -v"""
import unittest
from unittest.mock import patch
import httpx
from fastapi.testclient import TestClient
from backend import server


class Integration(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(server.app, base_url="http://localhost")
        self.calls = []

    def fake(self, request):
        import json
        self.calls.append(request)
        if request.url.path.endswith("/upload"):
            return httpx.Response(201, json={"id": "example-file"})
        inputs = json.loads(request.content)["inputs"]
        result = "" if inputs["request"] == "空" else "菜谱"
        return httpx.Response(200, json={"data": {"status": "succeeded", "outputs": {"result": result}}})

    def test_embed(self):
        with patch.object(server, "KEY", ""):
            self.assertIn('data-api="off"', self.client.get("/").text)
            self.assertEqual(503, self.client.post("/api/recipes", data={"request": "今晚"}).status_code)

    def test_workflow(self):
        import json
        http_client = httpx.AsyncClient
        transport = httpx.MockTransport(self.fake)
        with patch.object(server, "KEY", "unit-test-only"), patch.object(server, "BASE", "https://example.invalid/v1"), \
             patch.object(server.httpx, "AsyncClient", lambda **kw: http_client(transport=transport, **kw)):
            page = self.client.get("/").text
            self.assertIn('data-api="on"', page)
            self.assertNotIn(server.KEY, page)
            post = self.client.post
            self.assertEqual(422, post("/api/recipes", data={"request":"  "}).status_code)
            self.assertEqual(502, post("/api/recipes", data={"request":"空"}).status_code)
            self.assertEqual({"result":"菜谱"}, post("/api/recipes", data={"request":"今晚"}).json())
            self.assertEqual({"request":"今晚"}, json.loads(self.calls[-1].content)["inputs"])
            self.assertEqual(415, post("/api/recipes", data={"request":"看图"}, files={"photo":("x.png", b"txt")}).status_code)
            self.assertEqual(413, post("/api/recipes", data={"request":"看图"}, files={"photo":("x.jpg", b"x" * 5242881)}).status_code)
            reply = post("/api/recipes", data={"request":"看图"}, files={"photo":("x.png",b"\x89PNG\r\n\x1a\nmock")})
            self.assertEqual(200,reply.status_code)
            upload, run = self.calls[-2:]
            self.assertEqual(["/v1/files/upload","/v1/workflows/run"],[upload.url.path,run.url.path])
            payload=json.loads(run.content)
            self.assertIn(payload["user"].encode(),upload.content)
            self.assertEqual("example-file",payload["inputs"]["photo"]["upload_file_id"])
