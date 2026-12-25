"""本地验证对话、隔离和故障恢复。不会请求外部服务。"""
import os
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import ai
from backend import conversation
from backend import workflow


class ConversationTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(workflow.app)
        self.enterContext(patch.dict(os.environ, {"SHIGUANG_WORKFLOW_TOKEN": "unit-only",
                                                 "SHIGUANG_CHAT_MODEL": "off"}))
        self.enterContext(patch.dict(conversation.sessions, {}, clear=True))
        self.enterContext(patch.object(workflow, "request_times", workflow.deque()))
        self.client.headers["Authorization"] = "Bearer unit-only"
        self.cid = None

    def message(self, query="", status=200, **updates):
        data = {"user": "guest", "query": query, "conversation_id": self.cid, **updates}
        res = self.client.post("/api/v1/chat", json=data)
        self.assertEqual(res.status_code, status, res.text)
        if status == 200:
            self.cid = res.json()["conversation_id"]
        return res.json()

    def test_review_and_follow(self):
        r = self.message("我有番茄、西红柿、鸡蛋和土豆")
        self.assertEqual(r["items"], ["番茄", "鸡蛋", "土豆"])
        self.assertIsNone(r["dish"])
        self.message("下一步", 409)
        self.message("，", 422)
        r = self.message("小食光，去掉鸡蛋，确认只用番茄和土豆。")
        self.assertEqual(r["source"], "builtin")
        self.assertNotIn("鸡蛋", str(r))
        self.assertNotEqual(self.message("换一道")["dish"]["name"], r["dish"]["name"])
        for msg, expected in [("开始做菜",1), ("下一步",2), ("暂停",2), ("下一步",2),
                              ("继续",2), ("重复",2), ("上一步",1), ("下一步",2), ("下一步",3)]:
            self.assertEqual(self.message(msg)["step"], expected)
        self.assertEqual(self.message("完成")["status"], "completed")
        self.assertEqual(self.message("开始做")["step"], 1)
        self.message("完成", 409)
        self.assertEqual(self.message("重复一下")["step"], 1)

    def test_session_boundaries(self):
        self.message(items=["土豆","番茄"])
        self.message("确认", 404, user="other")
        url = "/api/v1/chat/" + self.cid
        self.assertEqual(self.client.delete(url, params={"user":"other"}).status_code, 404)
        self.assertEqual(self.client.delete(url, params={"user":"guest"}).status_code, 200)
        self.message("确认", 404)
        self.cid = None
        self.message("番茄和鸡蛋")
        conversation.sessions[self.cid].expires = time.monotonic() - 1
        self.message("确认", 404)

    def test_retry_does_not_mutate_list(self):
        self.message("我有番茄和鸡蛋")
        self.message("加上青椒，确认", 503)
        self.message("去掉牛肉", 409)
        self.assertEqual(self.message("确认")["dish"]["name"], "番茄炒蛋")
        self.assertIsNone(self.message("只用鸡蛋")["dish"])
        os.environ["SHIGUANG_CHAT_MODEL"] = "local"
        with patch.object(ai, "generate", return_value={"dish": conversation.builtin(["番茄","鸡蛋"], "")}):
            self.message("确认", 502)

    def test_service_boundary(self):
        with patch.dict(os.environ, {"SHIGUANG_WORKFLOW_TOKEN": ""}):
            self.message("番茄", 503)
        self.assertEqual(self.client.post("/api/v1/chat", content=b"x" * 65537).status_code, 413)
        self.assertEqual(self.client.get("/api/book").status_code, 404)
        self.assertEqual(self.client.get("/api/tickets").status_code, 404)
        self.client.headers.pop("Authorization")
        self.message("番茄和鸡蛋", 401)
        self.client.headers["Authorization"] = "Bearer unit-only"
        workflow.request_times.extend([time.monotonic()] * 60)
        self.message("番茄", 429)

    def test_reminder_copy(self):
        groups = (Path(__file__).resolve().parents[1] / "android/reminders.txt").read_text(encoding="utf8").strip().split("\n\n")
        self.assertEqual([len(g.splitlines()) for g in groups], [80,80,80,80,40])
        lines = []
        for group in groups:
            tones = {"温柔": 0, "俏皮": 0, "简短": 0}
            for line in group.splitlines():
                tone, copy = line.split("|")
                self.assertTrue(copy.strip())
                tones[tone] += 1
                if tone == "简短":
                    self.assertLessEqual(len(copy), 10)
                lines.append(copy)
            self.assertGreaterEqual(min(tones.values()), 10)
        self.assertEqual(len(set(lines)), 360)
        self.assertNotIn("咖啡", "".join(groups[:4]))
