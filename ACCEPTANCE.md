# 食光 Web 版验收记录

适合课堂使用。演示前先打开 [本机食光](http://127.0.0.1:8000)，确认页脚的模型状态，按下面的流程验证。麦克风授权要由现场使用者选择。学校工作流演示用虚构需求，避免在明文网页上传家庭隐私。

## 三分钟演示

| 时间 | 操作 | 观察 |
| --- | --- | --- |
| 0:00–0:30 | 输入“只有番茄、鸡蛋、油和盐，做两人份”，点生成 | 检查两人份、原料和做法。生成时有状态提示，草稿可改。 |
| 0:30–1:00 | 修改克数、匹配生熟，保存菜谱，点加入计划 | 选择今天晚餐和下厨人。采购清单能勾选，刷新后还在。 |
| 1:00–1:40 | 开始烹饪并允许麦克风。依次说“下一步”“上一步”“开始计时”“暂停” | 观察听到的文字、步骤编号、倒计时。说“关闭麦克风”，浏览器录音指示应消失。 |
| 1:40–2:00 | 完成做饭，写下“下次番茄多一点”，保存记忆 | 查看用餐记录。再次打开菜谱可编辑。 |
| 2:00–2:30 | 营养分析中载入示例，再把份数改成 2 | 每份从 471 千卡变为 236 千卡。删除一个重量，显示仅已知项。 |
| 2:30–3:00 | 上传仓库内的 salmon.webp 或自摄食物照片 | 核对原图、主料、烹饪步骤。分享链接只供跳转，可另演示授权短视频。 |

## 已执行检查

- 在 Windows x64、Python 3.12、RTX 4070 Laptop、Chrome 上运行。干净虚拟环境执行下列命令，8 项测试通过。没有本机 Vosk 模型时静音测试会跳过。
- Chrome 独立临时数据库实测录入、封面、编辑、删除、收藏、计划、采购、刷新、倒计时、键盘翻步、记忆、拒绝麦克风和营养示例。检查 320 到 1280 像素的多档视口，另看了 1440 像素桌面截图。未用真实手机验证。
- 使用真实本机 Qwen 推理完成文字、三文鱼照片及 4 秒无声炒饭测试视频的草稿、保存和进入烹饪。无声片段由单张照片制成，只能验证视频抽帧及无旁白的回退路径。不能据此推断长视频还原准确率。图像建议包含推测，模型偶尔会重复动作、引入其他食材或提出不合理盐量。
- 使用 [WeNet 的 AISHELL 普通话测试录音](https://github.com/wenet-e2e/wenet/blob/main/test/resources/aishell-BAC009S0724W0121.wav) 完成模拟麦克风到网页回填和视频音轨转写。识别结果一致。语音翻页控制使用模拟“下一步”返回，验证了第 1 步切到第 2 步及关闭后音轨停止。真人厨房环境的指令识别率、口音和油烟机噪声影响待现场测试。测试录音不随仓库分发。
- 学校智能体已用文字及自制食材文字卡验证两个分支。独立 HTTPS 工作流适配器使用模拟请求测试，未用学校真实密钥。

~~~powershell
.\.venv\Scripts\python.exe -m unittest -v
~~~

## 本机接口

| 方法 | 路径 | 输入与结果 |
| --- | --- | --- |
| GET | /api/status | 返回图文服务可用状态和中文语音模型目录状态 |
| GET、PUT | /api/book | 获取或按 version 保存整份家庭数据。并发保存旧版本返回 409，封面保存时重新编码为 JPEG |
| GET | /api/photos/{key} | 取出本机保存的封面 |
| POST | /api/suggest | 表单 request、可选 media。返回 dish、seen、frames、transcript 和视频缩略图 previews |
| POST | /api/listen | 表单 audio，16 kHz 单声道 16 位小端 PCM，最长 30 秒，返回 text |
| POST | /api/recipes | 可选 HTTPS 工作流适配。表单 request 和 photo，先上传图片再运行工作流，返回 result |

模型未就绪时先查看 .runtime/model.log，确认显卡 Vulkan 驱动和端口 18089。若缺模型，关停后重新运行 install_models.py。语音无响应请确认网站麦克风权限、系统输入设备和 .runtime/vosk-model-small-cn-0.22。请从项目根目录启动，避免 Windows 原生库处理中文绝对路径时出错。

## 图片来源

首页及预置菜谱的摆盘配图来自 [Unsplash](https://unsplash.com/license)，已裁切并压缩为 WebP。实际份量以用户称量为准。食材配色图、图标和食光标志为网页内 SVG。

- [bowl.webp 原图](https://images.unsplash.com/photo-1512621776951-a57141f2eefd)
- [salmon.webp 原图](https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2)
- [rice.webp 原图](https://images.unsplash.com/photo-1603133872878-684f208fb84b)
- [egg.webp 原图](https://images.unsplash.com/photo-1525351484163-7529414344d8)
- [chicken.webp 原图](https://images.unsplash.com/photo-1532550907401-a500c9a57435)
- [tomato.webp 原图](https://images.unsplash.com/photo-1473093295043-cdd812d0e601)
- [fruit.webp 原图](https://images.unsplash.com/photo-1517673400267-0251440c45dc)
- [veggie.webp 原图](https://images.unsplash.com/photo-1547592180-85f173990554)
