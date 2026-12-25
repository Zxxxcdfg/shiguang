"""Check a running standalone ShiGuang API using only built-in data."""
import argparse
import os
import secrets
from urllib.parse import urlsplit

import httpx


def run(base, token):
    url = urlsplit(base)
    if (not url.hostname or url.username is not None or url.query or url.fragment or
            not (url.scheme == "https" or
                 url.scheme == "http" and url.hostname in ("127.0.0.1", "localhost", "::1"))):
        raise SystemExit("请使用可信的 HTTPS 服务根地址或本机回环地址。")
    if not token:
        raise SystemExit("请先在本窗口设置 SHIGUANG_WORKFLOW_TOKEN。")
    with httpx.Client(base_url=base, timeout=12, follow_redirects=False, trust_env=False) as api:
        def check(ok, label):
            if not ok:
                raise SystemExit("未通过 · " + label)
            print("通过 · " + label)

        def request(method, path, **kwargs):
            result = api.request(method, path, **kwargs)
            if result.status_code != 200:
                raise SystemExit(f"请求失败 · {result.status_code} · {method}")
            return result.json()

        spec = request("GET", "/openapi.json")
        check("/api/v1/pantry" in spec["paths"] and "/api/v1/chat" in spec["paths"], "食材与对话接口")
        check(api.get("/api/v1/foods").status_code == 401, "无令牌拒绝访问")
        api.headers["Authorization"] = "Bearer " + token
        foods = request("GET", "/api/v1/foods")
        rice = next(food for food in foods if food["fdc_id"] == 168878)
        meal = request("POST", "/api/v1/meal", json={
            "items": [{"food": rice["food"], "grams": 200}], "percent": 50})
        check(meal["consumed_g"] == 100 and meal["nutrition"]["kcal"] == 130, "熟米饭半份 100 克、130 千卡")
        user = secrets.token_urlsafe(12)
        chat = "/api/v1/chat"
        reply = request("POST", chat, json={"user": user, "items": ["番茄", "鸡蛋"]})
        cid = reply["conversation_id"]
        try:
            check(reply["status"] == "review" and not reply["dish"], "先核对食材")
            body = {"user": user, "conversation_id": cid}
            other = {**body, "user": "other", "query": "确认"}
            check(api.post(chat, json=other).status_code == 404, "隔离其他用户")
            dish = request("POST", chat, json={**body, "query": "确认"})
            check(dish["source"] == "builtin", "内置菜谱")
            request("POST", chat, json={**body, "query": "开始做菜"})
            step = request("POST", chat, json={**body, "query": "下一步"})
            check(step["step"] == 2, "逐步跟做")
        finally:
            result = request("DELETE", chat + "/" + cid, params={"user": user})
            check(result["status"] == "closed", "结束测试会话")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="食光独立工作流接入检查，不调用外部模型。")
    parser.add_argument("--base", default="http://127.0.0.1:8010", help="已核实的服务根地址")
    args = parser.parse_args()
    try:
        run(args.base, os.getenv("SHIGUANG_WORKFLOW_TOKEN", "").strip())
    except (httpx.HTTPError, KeyError, StopIteration, ValueError, TypeError):
        raise SystemExit("请检查服务地址、网络和接口版本。") from None
