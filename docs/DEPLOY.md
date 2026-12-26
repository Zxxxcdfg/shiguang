# 把食光 API 部署到国内 HTTPS 服务

本版附可独立部署的容器配置和 OpenAPI 描述。当前存在体验环境，尚未部署独立服务，没有可供远程调用的地址。部署范围仅含 [六个工作流接口](WORKFLOW.md)。APK 不会自动连接该地址。

## 选择服务与费用边界

优先在腾讯云 CloudBase 核对「云托管」的可用地域、配额和网络访问能力。[云托管概述](https://docs.cloudbase.net/run/quick-start/introduce) 和 [Python 部署示例](https://docs.cloudbase.net/run/quick-start/dockerize-python) 提供了对应入口。

- 2026-12-26 控制台可见体验版、云托管、文档型数据库、云函数和 HTTP 网关。入口和默认域名不能证明正式 HTTPS 免费。先核对网关、默认域名用途和有效期。微信端采用[关联环境的云函数](WECHAT.md)，与本容器分开。
- [计费说明](https://docs.cloudbase.net/run/faq/fee)区分微信云托管和云开发中的云托管。先核对构建、CPU、内存、外网流量、镜像、网关、日志和超额扣费。遇到收费、自动续费、需要充值或无法关闭按量付费时，暂停并由负责人确认。预算告警未必能阻止扣费。
- 仅有云函数时，不要直接上传这个 Docker 包到云函数。可先完成下方本地验收，再选择支持 Docker 和 HTTPS 的托管服务。

## 在本机验证部署包

如已安装 Docker，可解压交付包中的 `ShiGuang-0.5.6-API.zip`，在含 Dockerfile 的目录执行以下 PowerShell 命令。也可直接使用源码根目录。没有 Docker 时按 [独立服务示例](WORKFLOW.md) 在本机验证相同的 Python 入口。

~~~powershell
docker build -t shiguang-api:0.5.6 .
$env:SHIGUANG_WORKFLOW_TOKEN = python -c "import secrets; print(secrets.token_urlsafe(32))"
docker run --rm -d --name shiguang-check -p 127.0.0.1:8010:8080 -e SHIGUANG_WORKFLOW_TOKEN shiguang-api:0.5.6
$base = 'http://127.0.0.1:8010'
$headers = @{Authorization = "Bearer $env:SHIGUANG_WORKFLOW_TOKEN"}
Invoke-RestMethod "$base/openapi.json" | Select-Object info
(Invoke-RestMethod "$base/api/v1/foods" -Headers $headers).Count
~~~

预期接口版本 1.3.0，共 148 项食物。继续按 [对话示例](WORKFLOW.md) 核对换菜与翻步。结束后执行 `docker stop shiguang-check`、`Remove-Item Env:SHIGUANG_WORKFLOW_TOKEN` 和 `Remove-Variable headers`。本地示例令牌无需保存。

## 控制台设置

1. 账号负责人自行登录、实名并核对费用。确认环境支持云托管后，新建服务 `shiguang-api`，选 Dockerfile 构建，上传上述 API 压缩包或使用其解压目录。若控制台仅支持仓库构建，选择对应仓库根目录。勿上传整个组内包、家庭数据、模型或本机配置文本。
2. 监听端口填 8080，健康检查选 TCP 8080 或 GET `/openapi.json`。保留镜像启动命令和单进程，最多一个实例。缩容至零、更新版本和重启都会清空短会话。客户端应保留确认过的食材并在 404 时重建会话。
3. 在平台的密钥管理里单独生成至少 32 字节随机凭证，注入 `SHIGUANG_WORKFLOW_TOKEN`。仅发给受信任的调用方后端。公开的 OpenAPI 描述不含凭证。停用请求体、请求头和会话路径的明文日志，网关保留 Authorization 并限制并发、频率及请求大小。
4. 镜像默认 `SHIGUANG_CHAT_MODEL=off`。无需模型即可查表、计算营养以及演示番茄配鸡蛋或土豆的对话。不会下载本机大模型、语音权重或视频组件。容器内没有本机推理服务，默认 local 的识图和生成请求不可用。
5. 需要云模型时，先按[项目凭证](WORKFLOW.md#给各个项目分配凭证)和下方调用限制分配权限。仅配置供应商密钥不开放外部访问。
6. 在 HTTP 网关把服务根路径映射到 HTTPS，保留原路径。默认域名只作开发验证，正式使用前确认[自定义域名、证书](https://docs.cloudbase.net/run/deploy/networking/custom-domains)和大陆备案要求。不要开放家庭服务 8000 或本机模型 18089。

## 限制云模型调用

不启用云模型时可以跳过本节。启用前须确认供应商允许对外提供服务，并设置供应商侧硬性额度。下表仅解释配置，默认不授予任何项目云模型权限。

| 配置 | 生效条件 |
| --- | --- |
| `SHIGUANG_WORKFLOW_CLIENTS` | 每个获准项目除 `token` 外，增加具体模型 ID 数组 `models` 和整数 `daily_limit`。例如只允许指定模型时，配置 `"models":["glm-4.6v-flash"],"daily_limit":5`。省略或填 0 时不授权 |
| `SHIGUANG_CLOUD_DAILY_LIMIT` | 正整数，所有项目共用的每日云调用次数上限。无配置就不调用 |
| `SHIGUANG_USAGE_DB` | 事先在持久化存储中创建独立的空文件，例如 `/usage/cloud.sqlite3`，传容器内绝对路径。进程用户 10001 需要文件及父目录读写权。禁止复用家庭数据库或放进源码、镜像和交付包 |
| 供应商凭证 | 只在独立服务配置批准的平台。对话由 `SHIGUANG_CHAT_MODEL` 选择，识图与做法由调用方显式选择获准的模型 ID |

以北京时间自然日计次。发送前在同一 SQLite 事务中核对总量和项目额度并预扣一次，供应商报错或超时也计入，避免重复扣费风险。只写日期、项目代号和计数，不写令牌、照片、提示词或个人记录。切换日期后首次成功预扣清理旧计数。更换令牌时保留项目代号可延续计数。

**调用次数不能保证费用为零。** 单次收费可能因模型、图片和用量变化。此方案只适合单实例、稳定持久卷、可信项目后端。无法保证持久化、供应商限额或免费条款时，保持云模型关闭。删除、替换或回滚计数库会丢失用量。容器默认并发上限 12，每进程共享每分钟 60 次已授权请求。云端 HTTP 超时设置为 100 秒，无自动重试。尚无账号级用量、分布式限额和金额结算。

## 远程验收与回退

从另一网络通过受信任的后端发请求。将示例根地址换为控制台提供的 HTTPS 地址，禁止把凭证放入聊天框、网页、APK、URL、截图或公开仓库。

| 检查 | 通过条件 |
| --- | --- |
| 入口 | GET `/openapi.json` 显示六个路径。无令牌访问 `/api/v1/foods` 返回 401，授权后返回 148 项 |
| 营养 | 200 g 熟白米饭吃一半返回 100 g 和 130 kcal |
| 隔离 | 另一用户续聊或删除他人会话返回 404，`/api/book` 、`/api/tickets` 和 `/api/account/journal` 返回 404 |
| 恢复 | 记下食材，重启服务，旧会话返回 404。按清单新开会话可以重新确认 |
| 联调 | 电脑关机后学校智能体仍可完成核对、换菜、跟做。平台支持安全保管凭证后才接入 |

若出现意外费用、权限异常或响应泄露，立即关停网关入口和模型调用，轮换相关凭证，检查用量后回滚上一版镜像。测试结束后删除不再使用的服务、构建产物和计费资源，确认账单。
