# 把食光接到其他项目

安卓小食调用学校平台的[对话流](ANDROID.md#手机联网识图)。以下接口供外部应用调用食光后端，两者的地址与密钥不能混用。

食光 0.5.15 提供六个工作流接口。查表、看图和计算按次处理，连续对话和清除会话仅在独立服务开放。所有接口均不写入家庭菜谱、点单或日记。

## 接口速查

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/v1/foods` | 获取食物编号和数据来源 |
| POST | `/api/v1/scan` | 上传照片，返回需要核对的食物与估计重量 |
| POST | `/api/v1/pantry` | 看冰箱或手边食材，只返回名称与不确定项 |
| POST | `/api/v1/meal` | 按确认的份量计算营养，可选生成做法 |
| POST | `/api/v1/chat` | 核对食材、换菜和逐步跟做 |
| DELETE | `/api/v1/chat/{conversation_id}` | 用同一匿名用户标识结束会话 |

只想看计算结果，可使用下方本机示例。对接智能体请看[独立服务](#对接外部服务)和[连续对话](#用一份清单连续对话)。公网接入另见[部署指南](DEPLOY.md)。

## 先用 30 秒试算一次

按 [README](../README.md) 启动食光。日常界面不展示开发者入口。请在另一个 PowerShell 运行以下命令，营养计算不需要安装模型。

~~~powershell
$body = '{"items":[{"food":1,"grams":200}],"percent":50}'
$result = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/v1/meal -ContentType application/json -Body $body
$result.nutrition
~~~

整盘 200 g 熟白米饭，吃一半。预期 `consumed_g` 为 100，能量 130 kcal，蛋白质 2.69 g、碳水 28.2 g、脂肪 0.28 g、膳食纤维 0.4 g、钠 1 mg。`guidance` 返回指南版本、原文与全天参考。`dish` 默认是 null。

## 对接外部服务

**8000 仅限本机家庭应用。禁止把该端口或模型端口 18089 对外转发。** 同机脚本可以直接调用 8000，浏览器仅允许本站发起写操作。对接其他应用请另开 8010 独立服务，它只注册六个业务接口，要求 Bearer 令牌，不挂载家庭数据库路由。

在项目目录的另一个 PowerShell 窗口中运行以下命令。只计算营养时可以单独启动 8010。需要本机识图或做法时，先启动主程序以加载本机模型。

~~~powershell
$env:SHIGUANG_WORKFLOW_TOKEN = & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
$headers = @{Authorization = "Bearer $env:SHIGUANG_WORKFLOW_TOKEN"}
$api = Start-Process -FilePath .\.venv\Scripts\python.exe -ArgumentList '-m','uvicorn','backend.workflow:app','--host','127.0.0.1','--port','8010','--no-access-log' -WindowStyle Hidden -PassThru
~~~

等待约两秒，在同一窗口运行以下命令。用完后按下文关闭。

~~~powershell
$body = '{"items":[{"food":1,"grams":200}],"percent":50}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8010/api/v1/meal -Headers $headers -ContentType application/json -Body $body
~~~

[导出独立服务的 OpenAPI](http://127.0.0.1:8000/api/v1/openapi.json) 或读取 [8010 上的相同定义](http://127.0.0.1:8010/openapi.json)。描述文件可公开读取，不含令牌。导入工具后指定目标服务根地址，鉴权选 Bearer，令牌只放服务端环境变量或平台的密钥管理中。与模型平台和学校工作流的密钥分开使用。

`127.0.0.1` 指调用程序所在的机器。学校云端平台无法直连个人电脑的回环地址。跨机器部署还需要受信任的 HTTPS 网关、访问控制、请求大小限制、并发和限流。本版没有发布公网地址。小程序或浏览器前端通过自己的后端转发，避免把令牌放进前端。不要在学校 HTTP 演示页输入令牌或上传私人照片。

## 给各个项目分配凭证

独立服务使用 Bearer。原来的 `SHIGUANG_WORKFLOW_TOKEN` 保留给可信本机联调，可用食物表、营养计算、内置做法和可用的本机模型。**从接口 1.3.0 起，旧令牌不能调用供应商云模型。** 本机家庭应用 8000 的手动模型选择不受影响。

学校智能体和其他项目分别持有一个随机令牌。服务端在密钥管理中设置 `SHIGUANG_WORKFLOW_CLIENTS`。以下 PowerShell 在当前窗口生成两个示例项目，默认不开放云模型，不会显示令牌。在启动服务前运行。

~~~powershell
$schoolToken = python -c "import secrets; print(secrets.token_urlsafe(32))"
$familyToken = python -c "import secrets; print(secrets.token_urlsafe(32))"
$env:SHIGUANG_WORKFLOW_CLIENTS = @{
  school = @{token = $schoolToken}
  family = @{token = $familyToken}
} | ConvertTo-Json -Depth 4 -Compress
~~~

- 项目名仅用英文字母、数字、下划线或短横线，最多 48 个字符。保留名 `legacy` 不可用。每个令牌用至少 32 字节随机值生成，不可复用。没有配置或配置有误时停止授权。移除项目或更换令牌并重启服务后旧令牌失效。重启会清空短会话。
- 各项目后端只保管自己的令牌。即使匿名用户编号相同，项目之间也无法续聊或删除对方的会话。每个项目仍要在自己的后端核验用户身份和会话归属。
- 只有核实供应商授权、定价、隐私和硬性上限后才能开放云模型。需同时配置项目的 `models`、`daily_limit`、全局限额及独立计数文件，详见[部署指南](DEPLOY.md#限制云模型调用)。未授权返回 403，额度耗尽返回 429，计数不可用返回 503。以上情况均不转发照片给其他平台。

## 检查接入

[检查脚本](../tools/check_workflow.py)读取当前进程的 `SHIGUANG_WORKFLOW_TOKEN`。请在调用方单独的 PowerShell 窗口设置要检查的单个项目令牌。默认只请求 127.0.0.1:8010，运行前应已启动独立服务。使用真实域名时，先确认归属和 HTTPS 证书，再传 `--base` 指定服务根地址。

~~~powershell
.\.venv\Scripts\python.exe tools/check_workflow.py
~~~

检查覆盖未授权访问、100 克熟米饭、用户隔离、番茄炒蛋、跟做和清除临时会话。全程使用内置数据。不要将服务端整份配置传给调用方，检查结束后移除窗口内的临时凭证。

## 用一份清单连续对话

在独立服务的同一个 PowerShell 窗口执行。番茄搭配鸡蛋或土豆有四道内置做法，断开模型也能演示。其余组合由服务端环境变量 `SHIGUANG_CHAT_MODEL` 选择模型，开发环境默认 local，容器默认 off。核对用料表失败时，先前的清单与步数保留。

~~~powershell
$base = 'http://127.0.0.1:8010'
$body = @{user = 'demo-01'}
foreach ($q in '我有番茄、鸡蛋、土豆','去掉鸡蛋，确认','换一道','开始做菜','下一步','暂停','继续','下一步','完成') {
    $body.query = $q
    $json = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Compress))
    $reply = Invoke-RestMethod -Uri "$base/api/v1/chat" -Headers $headers -Method Post -ContentType 'application/json; charset=utf-8' -Body $json
    $body.conversation_id = $reply.conversation_id
    $reply.answer
}
Invoke-RestMethod -Uri "$base/api/v1/chat/$($body.conversation_id)?user=demo-01" -Headers $headers -Method Delete
~~~

| 操作 | 调用方处理 |
| --- | --- |
| POST `/api/v1/chat` | 首轮传匿名 `user` 与 `query`，后续同时传回原 `conversation_id`。在后端按登录用户隔离，禁止共用一个编号。用服务端生成的匿名标识，避免姓名、手机号进入 URL |
| 核对与修改 | 可直接传 `{"user":"demo-01","items":["番茄","鸡蛋"]}` 替换整个清单。这里是 1–16 个名称，和营养计算的克数对象不同。默认只核对，回复「加上土豆」「去掉鸡蛋」「只用番茄和土豆」「确认」 |
| 显示与语音 | 展示或朗读 `answer`。状态依次可为 review、ready、cooking、paused、completed。显示 `items`、`dish`、从 1 开始的 `step`。来源 builtin 为内置，model 为模型草稿。换菜重新生成，翻步无需模型。最后一步说「完成」 |
| DELETE `/api/v1/chat/{conversation_id}?user=…` | 使用相同匿名用户清除本轮。错误用户、过期或已删除均返回 404。清除后移除调用端缓存 |

当前解析常用中文指令，语音转文字、朗读和点击按钮由调用方完成。不能据对话推断过敏安全。模型可能在步骤中遗漏或增加食材，请核对用料、步骤和火候。食光的接口与学校对话流协议不同，在 HTTP 节点映射字段即可。学校端尚未联调。

会话在单进程内存中保留，闲置 30 分钟失效，下次对话清理，最多 256 个。部署和重启会中断会话。并发修改返回 409。每进程已授权请求共享每分钟 60 次上限。POST 需要 Content-Length，普通请求最多 64 KiB，识图表单最多 6 MiB。缺长度返回 411。见 [国内 HTTPS 部署](DEPLOY.md)。

## 拍冰箱选菜

1. 用户点「识别食材」后，用 multipart 表单把 `photo` 发给 `POST /api/v1/pantry`。单张 JPG、PNG 或 WebP，最多 5 MiB，默认模型为 `local`。显式选择云模型前先说明照片去向。此接口不读写会话、不估算摄入量，不生成菜谱。
2. 接口返回 `{"status":"needs_review","items":["番茄","鸡蛋"],"uncertain":["青椒"]}`。这是字段示例，每次识图可能不同。最多 16 个名称。让用户勾选、删除或补充，`uncertain` 中的候选默认不选。即使没有不确定项，也要人工核对。
3. 只在用户确认后，把最终食材名数组传给独立服务的 `POST /api/v1/chat`。例如 `{"user":"demo-01","items":["番茄","鸡蛋"],"query":"确认"}`。响应中的 `conversation_id` 用于后续换菜或跟做。新照片建议开启新会话。
4. 未看清可返回 422，保留原清单，允许手填。清单不代表库存足量、食物可食用或不含过敏原。只有成品记餐才走下方估重和营养计算。

## 智能体如何串起三个节点

| 节点 | 调用 | 用法 |
| --- | --- | --- |
| 1 查表 | GET `/api/v1/foods` | 返回编号 `food`、中文名 `name`、USDA 编号 `fdc_id`。已有食材编号可跳过 |
| 2 看图 | POST `/api/v1/scan` | multipart 表单字段 `photo`，单张不超过 5 MB。可选 `model`，默认 local。返回 `needs_review`、`title` 和 `foods`，每项含识别名、估重、编号和候选编号 |
| 用户核对 | 在调用端展示清单 | 按照片核对名称、生熟、整盘克数和配料。`food` 为 null 时让用户从 `choices` 或完整表中选择。避免同时统计整份炒饭及其中的配料 |
| 3 计算与做法 | POST `/api/v1/meal` | 仅提取每行 `food` 和 `grams` 放入 `items`。默认计算六项营养，设 `recipe` 为 true 时额外请求文字模型生成 `dish` 草稿 |

**套餐核对**　食物表共 171 项，编号 0–170。调用端升级时刷新食物表。照片返回的 `grams` 仅供核对。禽腿可能对应带皮或去皮的鸡腿、鸭肉，主食可能对应米饭、蛋面、米粉。卤蛋只有一个水煮蛋候选时也需本人确认。不要把候选列表第一项当作识别结论。没有候选时可搜索改选或移除。整份饭的重量不能直接填给其中一种肉。

本机 `local` 记餐识图长边上限为 896 像素，云模型仍为 640。独立 APK 使用随包离线模型，不调用该接口。

`items` 为 1–60 项，每项 0.1–10000 g。`percent` 为 1–100 的整数，默认 100。比例只用于摄入，做法按整盘组织。重复编号或炒饭与其他条目同列时会暂停，确认各项独立后才传 `separate: true`。`title`、`preference`、`model` 可选。模型默认本机，选云端时需在实际运行该服务的进程配置对应平台，见 [模型说明](MODELS.md)。两次请求独立选择模型，步骤 3 只发送核对后的文字，不再上传图片。

以下 Python 示例在同一环境中运行，需要已启动的 8010 和本机模型。示例先展示内置照片的识别候选，再用固定的人工核对样例单独测试做法。接入真实产品时用用户核对后的条目替换样例。

~~~python
import os
from pathlib import Path
import httpx

headers = {"Authorization": "Bearer " + os.environ["SHIGUANG_WORKFLOW_TOKEN"]}
with httpx.Client(base_url="http://127.0.0.1:8010/api/v1/", headers=headers, timeout=150, trust_env=False) as client:
    names = {r["food"]: r["name"] for r in client.get("foods").raise_for_status().json()}
    photo = ("rice.webp", Path("frontend/rice.webp").read_bytes(), "image/webp")
    scan = client.post("scan", files={"photo": photo}).raise_for_status().json()
    for row in scan["foods"]:
        print(row["name"], row["grams"], names.get(row["food"]), [names[i] for i in row["choices"]])
    items = [{"food": 1, "grams": 200}, {"food": 34, "grams": 50}, {"food": 46, "grams": 30}]
    result = client.post("meal", json={"items": items, "percent": 50, "recipe": True,
                                       "title": "豌豆蛋炒饭"}).raise_for_status().json()
    print(result["nutrition"], result["dish"]["steps"])
~~~

停止独立服务并清除本窗口临时配置。

~~~powershell
if (!$api.HasExited) { Stop-Process -InputObject $api }
Remove-Item Env:SHIGUANG_WORKFLOW_TOKEN
Remove-Variable headers
~~~

## 出错时如何处理

- 401 检查独立服务令牌。503 检查令牌是否已配置、模型是否启动、平台是否可用。
- 409 返回核对页，处理重叠食材。413 缩小图片，415 换有效图片，422 检查单位、编号、字段类型或重新拍照。
- 429、502、504 保留已核对清单，稍后只重试失败步骤。想先拿到营养时传 `recipe: false`，无需重复识图。
- 食物克数和做法都需人工确认。[中国居民膳食指南（2022）](http://dg.cnsoc.org/article/04/J4-AsD_DR3OLQMnHG0-jZA.html)用于一般膳食建议，无法推断照片里的油盐或生熟。六项营养取自食物表，按实际摄入重量估算。
