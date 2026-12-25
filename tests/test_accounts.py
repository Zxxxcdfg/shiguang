"""使用临时数据库验证个人账号，测试不访问现有记录。"""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import accounts, server, workflow


class PersonalJournal(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(accounts, "DB", Path(tmp.name) / "test.sqlite3"))
        self.client = TestClient(server.app, base_url="http://localhost/api/account/")
        self.user = {"name": "小禾", "password": "test-only-1234"}
        self.record = {"version": 0, "diary": [{
            "day": "2025-01-01", "title": "米饭", "percent": 50, "id": "a"*32,
            "items": [{"food": 1, "whole": 200}]}], "work": []}

    def enter(self, name, action="register"):
        response = self.client.post(action, json={**self.user, "name": name})
        self.assertEqual(200, response.status_code)
        self.assertEqual("no-store", response.headers["cache-control"])
        return {"Authorization": "Bearer " + response.json()["token"]}

    def test_isolation_and_version(self):
        a, b = self.enter("小禾"), self.enter("小米")
        result = self.client.put("journal", headers=a, json=self.record)
        self.assertEqual({"version": 1}, result.json())
        self.assertEqual([], self.client.get("journal", headers=b).json()["diary"])
        second = self.enter("小禾", "login")
        self.assertEqual(self.record["diary"], self.client.get("journal", headers=second).json()["diary"])
        self.assertEqual(409, self.client.put("journal", headers=second, json=self.record).status_code)
        self.client.delete("session", headers=a)
        self.assertEqual(401, self.client.get("journal", headers=a).status_code)
        self.assertEqual(200, self.client.get("journal", headers=second).status_code)
        with patch.object(accounts.time, "time", return_value=10**10):
            self.assertEqual(401, self.client.get("journal", headers=second).status_code)

    def test_boundaries(self):
        headers = self.enter("小禾")
        self.assertEqual(409, self.client.post("register", json=self.user).status_code)
        bad = {**self.user, "password": "wrong-password"}
        self.assertEqual(401, self.client.post("login", json=bad).status_code)
        self.assertEqual(401, self.client.put("journal", json=self.record).status_code)
        invalid = {**self.record, "name": "其他账号"}
        self.assertEqual(422, self.client.put("journal", headers=headers, json=invalid).status_code)
        self.assertEqual(422, self.client.put("journal", headers=headers,
                         json={**self.record, "diary": self.record["diary"]*2}).status_code)
        self.assertEqual(404, TestClient(workflow.app).get("/api/account/journal").status_code)
