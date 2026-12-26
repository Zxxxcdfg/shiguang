# ![食光 ShiGuang · 给自己记一餐，给家人点道菜。](docs/images/cover.webp)

<p align="center">
  <a href="docs/ANDROID.md"><strong>Android</strong></a> ·
  <a href="docs/WECHAT.md"><strong>微信小程序</strong></a> ·
  <a href="#快速开始"><strong>运行</strong></a> ·
  <a href="docs/WORKFLOW.md"><strong>API</strong></a> ·
  <a href="docs/README.md">指南</a> ·
  <a href="docs/README.en.md">English</a>
</p>

**食光 ShiGuang** 帮你记下吃了什么，也让家人知道你想吃什么。现阶段优先完善安卓应用。微信小程序和鸿蒙原生端暂缓。

![Android 15 模拟器中的首页、食物核对和小食菜谱](docs/images/mobile-v5.webp)

## 试用 0.5.15

**[问小食，换个做法](docs/ANDROID.md#小食-ai)**　打字或说一句，确认后联网提问。展开不同做法，核对后存进菜谱本。可以听回答、听做法，做饭时逐步朗读。健康问答仅供科普。朗读需设备已安装离线中文语音。

**拍一份套餐，分项看营养。** 每张新照片都会先询问是否发送给小食。选「本机识别」即可离线查看。食材或份量不确定时，先核对再计算。

**课堂联网**　[小食对话流](docs/ANDROID.md#手机联网识图)使用学校 LumoSight.AI，需独立的应用测试密钥。当前接口为明文 HTTP，仅用公开样例。请勿输入个人健康资料或上传私人照片。

- **[Android](docs/ANDROID.md)**　8.0 及以上可用。系统支持时可选 HEIC。拖动选框重新识别局部，或说“我吃了两个水煮蛋”。菜谱本内置 56 道菜，可按地区筛选。在首页点「供能比」切换克数与供能占比。做饭时说“下一步”就能翻步。在[我的 → 外观](docs/ANDROID.md#外观)搭配两种颜色、设置相册壁纸或从壁纸取色。以上操作可离线完成，访客无需注册。
- **[微信小程序](docs/WECHAT.md)**　选菜、写口味、接单、喊开饭、给掌勺的人留句话。提供开发版源码和本机演示，云端联调暂缓，尚未发布。
- **[连接电脑](docs/README.md#个人账号)**　可选登录，同一电脑上的账号支持跨设备刷新。配置模型后可识图、拍食材选菜和语音跟做。
- **[工作流 API](docs/WORKFLOW.md)**　按项目授权，供外部应用查食物、算营养、核对食材、换菜和逐步跟做。

> [!TIP]
> 点[下一餐](docs/README.md#下一餐怎么吃)，看近 7 天记过的食物。选手边食材，开启「少重复」换个搭配，点「记一份」核对份量。想回看最近一周或一个月，在「记录」打开[趋势](docs/README.md#饮食与运动趋势)。

## 快速开始

在 Windows x64 上安装 Python 3.12，用 PowerShell 进入仓库根目录。以下命令启动本机应用，无需下载模型。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m backend.start
```

打开 [本机首页](http://127.0.0.1:8000/)，点击「看做法」，检查推荐菜的食材与营养。按 `Ctrl+C` 停止服务。下次只需运行最后一行。

安卓离线识图和普通话短句识别随 APK 安装。电脑端可选择[安装本机模型](docs/README.md#启用拍照与语音)或[配置云端模型](docs/MODELS.md)。手机端使用视频整理、拍食材选菜或账号同步时需连接电脑。当前没有公共云服务，家庭应用和本机模型端口请勿对外开放。

## 文档与开发

- **使用食光** · [个人账号与数据](docs/README.md#个人账号) · [家庭点菜](docs/WECHAT.md) · [营养计算与适用范围](docs/NUTRITION.md) · [鸿蒙 7 浏览器联调](docs/HARMONY.md)
- **开发接入** · [代码目录](docs/README.md#代码目录) · [模型与隐私](docs/MODELS.md) · [HTTPS 部署](docs/DEPLOY.md) · [改进清单](docs/IMPROVEMENTS.md)

代码采用 [MIT 许可证](LICENSE)。营养结果仅供估算，请核对重量、配料和过敏原。[图片来源](docs/ACCEPTANCE.md#图片来源)
