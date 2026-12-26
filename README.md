# ![食光 ShiGuang · 给自己记一餐，给家人点道菜。](docs/images/cover.webp)

<p align="center">
  <a href="docs/ANDROID.md"><strong>Android</strong></a> ·
  <a href="docs/WECHAT.md"><strong>微信小程序</strong></a> ·
  <a href="#快速开始"><strong>运行</strong></a> ·
  <a href="docs/WORKFLOW.md"><strong>API</strong></a> ·
  <a href="docs/README.md">指南</a> ·
  <a href="docs/README.en.md">English</a>
</p>

**食光 ShiGuang** 帮你记下吃了什么，也让家人知道你想吃什么。Android 负责饮食与营养，微信小程序负责点菜和留言。

![安卓首页、离线识图与营养明细，来自 Android 15 模拟器](docs/images/mobile-v5.webp)

## 试用 0.5.2

- **[Android](docs/ANDROID.md)**　8.0 及以上可用。点「拍照看营养」，离线识别部分常见食物。选对食物、填克数和食用比例，保存后看全天热量与三大营养素。访客无需注册或下载模型。
- **[微信小程序](docs/WECHAT.md)**　选菜、写口味、接单、喊开饭、给掌勺的人留句话。提供开发版源码和本机演示，云端联调暂缓，尚未发布。
- **[连接电脑](docs/README.md#个人账号)**　可选登录，同一电脑上的账号支持跨设备刷新。配置模型后可识图、拍食材选菜和语音跟做。
- **[工作流 API](docs/WORKFLOW.md)**　按项目授权，供外部应用查食物、算营养、核对食材、换菜和逐步跟做。

> [!TIP]
> 点[下一餐](docs/README.md#下一餐怎么吃)，选手边食材就能挑菜。想回看最近一周或一个月，在「营养健身」打开[趋势](docs/README.md#饮食与运动趋势)。

## 快速开始

在 Windows x64 上安装 Python 3.12，用 PowerShell 进入仓库根目录。以下命令启动本机应用，无需下载模型。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m backend.start
```

打开 [本机首页](http://127.0.0.1:8000/)，点击「看做法」，检查推荐菜的食材与营养。按 `Ctrl+C` 停止服务。下次只需运行最后一行。

安卓离线记餐直接用 APK。要在电脑上识图、拍食材选菜或用语音翻步，可选择[安装本机模型](docs/README.md#启用拍照与语音)或[配置云端模型](docs/MODELS.md)。手机使用这些扩展功能时需连接电脑。当前没有公共云服务，家庭应用和本机模型端口请勿对外开放。

## 文档与开发

- **使用食光** · [个人账号与数据](docs/README.md#个人账号) · [家庭点菜](docs/WECHAT.md) · [营养计算与适用范围](docs/NUTRITION.md) · [鸿蒙 7 浏览器联调](docs/HARMONY.md)
- **开发接入** · [代码目录](docs/README.md#代码目录) · [模型与隐私](docs/MODELS.md) · [HTTPS 部署](docs/DEPLOY.md)

代码采用 [MIT 许可证](LICENSE)。营养结果仅供估算，请核对重量、配料和过敏原。[图片来源](docs/ACCEPTANCE.md#图片来源)
