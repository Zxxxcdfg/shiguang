# 把食光 API 部署到国内 HTTPS 服务

本版附可独立部署的容器配置和 OpenAPI 描述。尚未购买或开通云环境，没有可供远程调用的地址。部署范围仅含 [五个工作流接口](WORKFLOW.md)。APK 不会自动连接该地址。

## 选择服务与费用边界

优先在腾讯云 CloudBase 核对「云托管」的可用地域、配额和网络访问能力。[云托管概述](https://docs.cloudbase.net/run/quick-start/introduce) 和 [Python 部署示例](https://docs.cloudbase.net/run/quick-start/dockerize-python) 提供了对应入口。

- 2026-12-25 选购页显示免费体验版需兑换码，6 个月、3000 资源点、总额 0 元。卡片列出云函数等能力，无法据此确认包含本项目所需的容器托管。价格和权益以自己的订单及控制台为准。
- [计费说明](https://docs.cloudbase.net/run/faq/fee)区分微信云托管和云开发中的云托管。先核对构建、CPU、内存、外网流量、镜像、网关、日志和超额扣费。遇到收费、自动续费、需要充值或无法关闭按量付费时，暂停并由负责人确认。预算告警未必能阻止扣费。
- 仅有云函数时，不要直接上传这个 Docker 包到云函数。可先完成下方本地验收，再选择支持 Docker 和 HTTPS 的托管服务。

## 在本机验证部署包

如已安装 Docker，可解压交付包中的 `ShiGuang-0.4.4-API.zip`，在含 Dockerfile 的目录执行以下 PowerShell 命令。也可直接使用源码根目录。没有 Docker 时按 [独立服务示例](WORKFLOW.md) 在本机验证相同的 Python 入口。

~~~powershell
docker build -t shiguang-api:0.4.4 .
$env:SHIGUANG_WORKFLOW_TOKEN = python -c "import secrets; print(secrets.token_urlsafe(32))"
docker run --rm -d --name shiguang-check -p 127.0.0.1:8010:8080 -e SHIGUANG_WORKFLOW_TOKEN shiguang-api:0.4.4
$base = 'http://127.0.0.1:8010'
$headers = @{Authorization = "Bearer $env:SHIGUANG_WORKFLOW_TOKEN"}
Invoke-RestMethod "$base/openapi.json" | Select-Object info
(Invoke-RestMethod "$base/api/v1/foods" -Headers $headers).Count
~~~

预期接口版本 1.1.0，共 148 项食物。继续按 [对话示例](WORKFLOW.md) 核对换菜与翻步。结束后执行 `docker stop shiguang-check`、`Remove-Item Env:SHIGUANG_WORKFLOW_TOKEN` 和 `Remove-Variable headers`。本地示例令牌无需保存。

## 控制台设置

1. 账号负责人自行登录、实名并核对费用。确认环境支持云托管后，新建服务 `shiguang-api`，选 Dockerfile 构建，上传上述 API 压缩包或使用其解压目录。若控制台仅支持仓库构建，选择对应仓库根目录。勿上传整个组内包、家庭数据、模型或本机配置文本。
2. 监听端口填 8080，健康检查选 TCP 8080 或 GET `/openapi.json`。保留镜像启动命令和单进程，最多一个实例。缩容至零、更新版本和重启都会清空短会话。客户端应保留确认过的食材并在 404 时重建会话。
3. 在平台的密钥管理里单独生成至少 32 字节随机凭证，注入 `SHIGUANG_WORKFLOW_TOKEN`。仅发给受信任的调用方后端。公开的 OpenAPI 描述不含凭证。停用请求体、请求头和会话路径的明文日志，网关保留 Authorization 并限制并发、频率及请求大小。
4. 镜像默认 `SHIGUANG_CHAT_MODEL=off`。无需模型即可查表、计算营养以及演示番茄配鸡蛋或土豆的对话。不会下载本机大模型、语音权重或视频组件。容器内没有本机推理服务，默认 local 的识图和生成请求不可用。
5. 需要 AI 时先确认供应商允许服务端转供、个人数据处理规则、预算和硬性限额。按 [模型清单](MODELS.md) 仅配置批准的平台。例如设置 `ZHIPU_API_KEY`，对话选择 `SHIGUANG_CHAT_MODEL=glm-4.7-flash`，识图表单明确传 `model=glm-4.6v-flash`，做法请求传文字模型 ID。免费额度会变，接口令牌持有者可以请求已配置平台所支持的模型。未做分用户授权前仅限受信任的小组测试。
6. 在 HTTP 网关把服务根路径映射到 HTTPS，保留原路径。默认域名只作开发验证，正式使用前确认[自定义域名、证书](https://docs.cloudbase.net/run/deploy/networking/custom-domains)和大陆备案要求。不要开放家庭服务 8000 或本机模型 18089。

## 远程验收与回退

从另一网络通过受信任的后端发请求。将示例根地址换为控制台提供的 HTTPS 地址，禁止把凭证放入聊天框、网页、APK、URL、截图或公开仓库。

| 检查 | 通过条件 |
| --- | --- |
| 入口 | GET `/openapi.json` 显示五个路径。无令牌访问 `/api/v1/foods` 返回 401，授权后返回 148 项 |
| 营养 | 200 g 熟白米饭吃一半返回 100 g 和 130 kcal |
| 隔离 | 另一用户续聊或删除他人会话返回 404，`/api/book` 和 `/api/tickets` 返回 404 |
| 恢复 | 记下食材，重启服务，旧会话返回 404。按清单新开会话可以重新确认 |
| 联调 | 电脑关机后学校智能体仍可完成核对、换菜、跟做。平台支持安全保管凭证后才接入 |

若出现意外费用、权限异常或响应泄露，立即关停网关入口和模型调用，轮换相关凭证，检查用量后回滚上一版镜像。测试结束后删除不再使用的服务、构建产物和计费资源，确认账单。
