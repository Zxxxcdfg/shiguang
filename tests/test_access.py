"""仅用模拟供应商和临时计数库，不请求真实模型。"""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient
from backend import workflow
from backend import conversation


class AccessTest(unittest.TestCase):
    def setUp(self):
        temp = self.enterContext(tempfile.TemporaryDirectory())
        self.db = Path(temp) / "usage.sqlite3"
        self.db.touch()
        self.model = "glm-4.6v-flash"
        self.first = "a" * 40
        self.second = "b" * 40
        self.clients = {
            "school": {"token": self.first, "models": [self.model], "daily_limit": 1},
            "other": {"token": self.second, "models": [self.model], "daily_limit": 3},
        }
        self.enterContext(patch.dict(os.environ, {
            "SHIGUANG_WORKFLOW_TOKEN": "legacy-test",
            "SHIGUANG_WORKFLOW_CLIENTS": json.dumps(self.clients),
            "SHIGUANG_USAGE_DB": str(self.db),
            "SHIGUANG_CLOUD_DAILY_LIMIT": "2",
            "SHIGUANG_CHAT_MODEL": "glm-4.7-flash",
            "ZHIPU_API_KEY": "test-only",
        }))
        self.enterContext(patch.dict(conversation.sessions, {}, clear=True))
        self.enterContext(patch.object(workflow, "request_times", workflow.deque()))
        self.api = TestClient(workflow.app)
        self.photo = (Path(__file__).resolve().parents[1] / "frontend/rice.webp").read_bytes()
        reply = {"choices": [{"message": {"content": '{"items":["番茄"],"uncertain":[]}'}}]}
        self.sent = self.enterContext(patch.object(httpx.AsyncClient, "post", return_value=httpx.Response(
            200, json=reply, request=httpx.Request("POST", "https://example.invalid"))))

    def headers(self, token):
        return {"Authorization": "Bearer " + token}

    def scan(self, token):
        return self.api.post("/api/v1/pantry", files={"photo": ("demo.webp", self.photo, "image/webp")},
                             data={"model": self.model}, headers=self.headers(token)).status_code

    def test_isolation_and_revocation(self):
        body = {"user": "same", "items": ["鸡蛋", "番茄"]}
        response = self.api.post("/api/v1/chat", json=body, headers=self.headers(self.first))
        cid = response.json()["conversation_id"]
        body = {"conversation_id": cid, "user": "same", "query": "确认"}
        other = self.headers(self.second)
        self.assertEqual(self.api.post("/api/v1/chat", json=body, headers=other).status_code, 404)
        self.assertEqual(self.api.delete("/api/v1/chat/"+cid, params={"user":"same"}, headers=other).status_code, 404)
        self.assertEqual(self.api.post("/api/v1/chat", json=body, headers=self.headers(self.first)).status_code, 200)
        del self.clients["school"]
        os.environ["SHIGUANG_WORKFLOW_CLIENTS"] = json.dumps(self.clients)
        self.assertEqual(self.scan(self.first), 401)
        self.assertEqual(self.api.get("/api/v1/foods", headers=other).status_code, 200)
        self.sent.assert_not_called()

    def test_cloud_fails_closed(self):
        self.assertEqual(self.scan("legacy-test"), 403)
        body = {"user": "guest", "items": ["香菇"], "query": "确认"}
        self.assertEqual(self.api.post("/api/v1/chat", json=body, headers=self.headers(self.first)).status_code, 403)
        with patch.dict(os.environ, {"SHIGUANG_CLOUD_DAILY_LIMIT": ""}):
            self.assertEqual(self.scan(self.first), 503)
        self.db.unlink()
        self.assertEqual(self.scan(self.first), 503)
        self.clients["other"]["token"] = self.first
        os.environ["SHIGUANG_WORKFLOW_CLIENTS"] = json.dumps(self.clients)
        self.assertEqual(self.scan(self.first), 503)
        self.sent.assert_not_called()

    def test_timeout_consumes_one_reservation(self):
        self.sent.side_effect = httpx.ReadTimeout("timeout")
        self.assertEqual(self.scan(self.first), 504)
        self.assertEqual(self.scan(self.first), 429)
        self.sent.assert_awaited_once()

    def test_atomic_project_and_total_limits(self):
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(self.scan, [self.first, self.first])), [200, 429])
        self.api = TestClient(workflow.app)
        self.assertEqual(self.scan(self.first), 429)
        self.assertEqual(self.scan(self.second), 200)
        self.assertEqual(self.scan(self.second), 429)
        self.assertEqual(self.sent.await_count, 2)
        body = {"items": [{"food": 1, "grams": 200}], "percent": 50}
        reply = self.api.post("/api/v1/meal", json=body, headers=self.headers(self.first))
        self.assertEqual(reply.json()["nutrition"]["kcal"], 130)
