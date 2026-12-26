"""由用户按任务选择服务商。固定 HTTPS 地址，禁止由请求指定地址或令牌。"""
import json
import os

import httpx
from fastapi import HTTPException
from starlette.concurrency import run_in_threadpool

from backend import access

SERVICES = {
    "智谱": ("https://open.bigmodel.cn/api/paas/v4/chat/completions", "ZHIPU_API_KEY"),
    "Agnes": ("https://api.agnes-ai.cn/v1/chat/completions", "AGNES_API_KEY"),
    "魔搭": ("https://api-inference.modelscope.cn/v1/chat/completions", "MODELSCOPE_API_TOKEN"),
}
# 模型 ID、平台和是否有图片输入能力。套餐与服务端支持以账号为准。
MODELS = {
    "glm-4-flash-250414": ("智谱", False),
    "glm-4.7-flash": ("智谱", False),
    "glm-4.6v-flash": ("智谱", True),
    "glm-4v-flash": ("智谱", True),
    "agnes-3.0-flash": ("Agnes", False),
    "deepseek-ai/DeepSeek-V4.1-Flash-1017": ("魔搭", True),
    "deepseek-ai/DeepSeek-V4.1-Flash-1214": ("魔搭", True),
    "Qwen/Qwen3.8-Flash-Next": ("魔搭", True),
}


def supports_video(model):
    # 视频按多帧处理，当前的 4V 适配仅支持单张照片。
    return model in MODELS and MODELS[model][1] and model != "glm-4v-flash"


def options():
    return [{"id": key, "provider": provider, "vision": vision, "video": supports_video(key),
             "configured": bool(os.getenv(SERVICES[provider][1], "").strip())}
            for key, (provider, vision) in MODELS.items()]


async def complete(model, system, content, schema, tokens, think):
    access.check_model(model)
    if model not in MODELS:
        raise HTTPException(422, "没有这个模型，请重新选择。")
    provider, vision = MODELS[model]
    if not vision and len(content) > 1:
        raise HTTPException(422, "请选一个支持图片的模型。")
    url, env = SERVICES[provider]
    token = os.getenv(env, "").strip()
    if not token:
        raise HTTPException(503, f"{provider} 尚未配置，请在电脑端设置 {env} 或切换回本机。")
    prompt = system + "\n严格按下面的 JSON Schema 返回单个对象，不要 Markdown 或思考过程。\n" + json.dumps(schema, ensure_ascii=False)
    body = {"model": model, "max_tokens": max(tokens, 4096),
            "messages": [{"role": "system", "content": prompt},
                         {"role": "user", "content": content if len(content) > 1 else content[0]["text"]}]}
    if model == "glm-4v-flash":
        # 4V 的 4K 上下文接口只接受用户消息。长视频保留给本机或长上下文视觉模型。
        if len(content) > 2:
            raise HTTPException(422, "GLM-4V-Flash 只用于单张照片，请切换本机分析视频。")
        body["max_tokens"] = min(tokens, 1350)
        text = {"type": "text", "text": prompt + "\n" + content[-1]["text"]}
        body["messages"] = [{"role": "user", "content": [*content[:-1], text] if len(content)>1 else text["text"]}]
    if model in ("glm-4.7-flash", "glm-4.6v-flash"):
        body["thinking"] = {"type": "enabled" if think else "disabled"}
    await run_in_threadpool(access.reserve_call)
    try:
        async with httpx.AsyncClient(timeout=100, trust_env=False, follow_redirects=False) as client:
            r = await client.post(url, json=body, headers={"Authorization": "Bearer " + token})
        if r.status_code in (401, 403):
            raise HTTPException(502, f"{provider} 未授权，请检查凭证和模型权限。")
        if r.status_code == 429 and provider == "智谱":
            try:
                code = str(r.json()["error"]["code"])
            except (KeyError, ValueError, TypeError):
                code = ""
            if code == "1305":
                raise HTTPException(429, "智谱当前访问量过大（1305），请稍后再试，或在模型设置切换回本机。")
        if r.status_code in (402, 429):
            raise HTTPException(429, f"{provider} 额度或频率受限，请检查套餐，或切回本机。")
        answer = r.raise_for_status().json()["choices"][0]["message"]["content"]
        if not isinstance(answer, str):
            raise ValueError
        value = json.loads(answer.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip())
        if not isinstance(value, dict):
            raise ValueError
        return value
    except httpx.TimeoutException:
        raise HTTPException(504, f"{provider} 响应超时，未自动重试。") from None
    except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError):
        raise HTTPException(502, f"{provider} 未返回可用的结果，请检查模型权限或切回本机。") from None
