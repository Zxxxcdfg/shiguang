# 模型选择与调用验证

## 语音识别

| 方案 | 适合场景 | 使用条件 |
| --- | --- | --- |
| 手机端 sherpa-ncnn + Zipformer 中文 14M | 普通话短句记餐和烹饪口令 | 已随安卓独立 APK 提供。通用包增加约 36 MB，不需要账号和网络 |
| 电脑端 Vosk | 电脑模式下听写、翻步和视频旁白 | 保留现有实现，需要电脑安装语音组件 |
| [讯飞流式听写](https://www.xfyun.cn/doc/asr/voicedictation/API.html) | 有联网条件时对比短句听写和自定义热词 | 备选。查阅时官方文档标注创建应用默认每日 500 次，实际服务以控制台为准 |
| [讯飞听写大模型 V2.0](https://www.xfyun.cn/doc/spark/spark_zh_iat_new.html) | 重点对比方言、噪声和菜名 | 备选。单段不超过 60 秒，需单独核对可用额度、期限及费用 |

讯飞服务尚未启用。上线前先核实对应应用的免费额度与超额处理方式。由受信任的服务端保管 AppID、APIKey 和 APISecret，使用官方 WSS 接口。只有用户选择云端并知晓音频去向后才可发送，额度耗尽或费用不明时停止调用。手机端不得内嵌平台密钥。当前没有讯飞与本机模型在同一批真人样本上的对比结果。

## 手机独立模式

0.5.14 起，[小食 AI](ANDROID.md#小食-ai)使用智谱 GLM-4-Flash-250414 处理文字。菜谱按菜名、分类、份数、用时、食材、克数和步骤读取，缺少必要字段的做法不提供导入。语音转写在本机完成，文字确认后才发送。朗读调用 Android TextToSpeech，只选择设备提供的非联网中文音色，不额外打包语音合成模型。[系统 TTS 接口](https://developer.android.com/reference/android/speech/tts/TextToSpeech)

0.5.13 起可按次选择[手机联网识图](ANDROID.md#手机联网识图)。手机通过原生 HTTPS 直连智谱，无需连接电脑、部署服务或把平台密钥放入 APK。本次使用项目公开三文鱼样图从电脑调用 GLM-4.6V-Flash 成功，测试结果见[验收记录](ACCEPTANCE.md)。下方历史调用记录与电脑模式仍保留。

## 日常使用

启动食光后，点网页右上角「模型」。可以分别设置文字菜谱与下一餐建议、照片与视频。连接电脑的 Android 版也支持这个入口。默认使用本机 Qwen3.5‑4B，刷新页面后恢复本机。选择云端前需要确认发送内容与套餐。当前界面显示配置状态，可用性还取决于平台。

建议课堂第一次演示先用本机。需要云端时，文字可试魔搭 DeepSeek V4.1 Flash 1214，视觉可试魔搭 Qwen3.8 Flash Next。智谱 GLM‑4V‑Flash 是单张图片的备选。比较两款模型时，尽量使用同一张图或同一条文字，保留相同的份量和食材条件。

标为「仅单图」的视觉模型不能用于多帧视频。连接模式在发送前检查模型能力，保留原输入与附件，可点「切换模型」手动选择。后端收到不支持的视频请求时，在抽帧、语音转写和模型调用前返回 422。能力标记表示当前适配方式，不能保证账户额度、接口可用性或平台费用。

## 启动配置

在项目根目录运行下面其中一条，避免重复占用 8000 端口。第一条交互输入，第二条读取上一层目录中用户自行管理的 UTF-8 文本。不要把配置文件放进仓库。

~~~powershell
.\.venv\Scripts\python.exe -m backend.run_cloud
.\.venv\Scripts\python.exe -m backend.run_cloud --config ..\API.txt
~~~

文本每段第一行用「智谱」「Agnes」或「魔搭社区」，下一行用「密钥：」加该平台凭证，文本中的网址不会作为请求目标。也可在启动前由受信任环境设置 ZHIPU_API_KEY、AGNES_API_KEY、MODELSCOPE_API_TOKEN。后端只访问程序固定的官方 HTTPS 地址，不跟随重定向。更新配置后重启服务。

## 本次验证

下表记录 2026-12-24 的实际结果，单次样例不代表稳定速度或准确率。用量和价格以账号当前政策为准。

| 平台 | 模型 ID | 实际结果 |
| --- | --- | --- |
| 本机 | Qwen3.5-4B-Q4_K_M | 视觉、菜谱、短推理选餐通过。照片使用快速模式，选餐校验候选编号和建议。 |
| 智谱 | glm-4-flash-250414 | 两人份番茄炒蛋通过 |
| 智谱 | glm-4.7-flash | 初次限流，之后两人份菜谱通过 |
| 智谱 | glm-4.6v-flash | 请求返回 429 / 1305，平台繁忙，本轮未成功识图 |
| 智谱 | glm-4v-flash | 单图识别三文鱼通过。多帧视频禁用此模型 |
| Agnes | agnes-3.0-flash | 两人份番茄炒蛋通过 |
| 魔搭 | deepseek-ai/DeepSeek-V4.1-Flash-1017 | 两人份菜谱通过 |
| 魔搭 | deepseek-ai/DeepSeek-V4.1-Flash-1214 | 两人份菜谱、增肌选餐通过 |
| 魔搭 | Qwen/Qwen3.8-Flash-Next | 接口识别三文鱼、网页识别炒饭通过 |

魔搭两版 DeepSeek 的模型卡包含图像能力，当前只验证了文字请求。没有对所有模型逐项交叉验证视频、图片和复杂指令。Agnes 2.5 Flash 未在当前官方文本目录确认，未列为可选项。界面不会自动向其他平台重发失败的请求。

## 费用和隐私

- [智谱定价](https://docs.bigmodel.cn/cn/guide/start/pricing) 列有上述 Flash 的免费档，仍可能限流。[错误码 1305](https://docs.bigmodel.cn/cn/api/api-code) 指模型访问量过大。
- [Agnes 定价](https://www.agnes-ai.cn/zh-Hans/docs/pricing) 说明默认试用账户的阶段性优惠，订阅用户可能计费。文本平台使用 [官方兼容接口](https://www.agnes-ai.cn/zh-Hans/docs/overview)。
- [魔搭模型清单](https://api-inference.modelscope.cn/v1/models) 与 [使用限制](https://modelscope.cn/docs/model-service/API-Inference/limits) 说明实名认证、账户绑定、魔粒和动态限额。体验服务不承诺稳定性。
- 云端只发送任务所需输入。文字包含输入、家庭口味或候选菜与营养参考量。图像包含压缩图，视频包含抽样画面和旁白文本。语音原始录音由电脑本地识别。个人身高、年龄、体重和全天目标在浏览器计算。请避免用私人照片或病历测试。
- 学校托管工作流使用独立入口。只有两个环境变量 SHIGUANG_API_BASE、SHIGUANG_API_KEY 都已配置且前者为可信 HTTPS 地址时，才启用直接提交表单。
