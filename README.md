# ![食光 ShiGuang · 给自己记一餐，给家人点道菜。](docs/images/cover.webp)

<p align="center">
  <a href="docs/ANDROID.md"><strong>Android</strong></a> ·
  <a href="#快速开始"><strong>运行</strong></a> ·
  <a href="docs/WORKFLOW.md"><strong>API</strong></a> ·
  <a href="docs/README.md">指南</a> ·
  <a href="docs/README.en.md">English</a>
</p>

**食光 ShiGuang** 是一款面向个人和家庭的开源饮食助手。用手机记录一餐、估算营养，也可以和家人共用菜谱，点菜、接单、语音跟做。

![左起为连接电脑时的首页、份量核对，以及 Android 独立模式的温馨提醒](docs/images/mobile-v4.webp)

## 试用 0.4.0

- **[Android 独立模式](docs/ANDROID.md)**　Android 8.0 及以上可手动记餐、查营养、在本机点菜和设置用餐提醒。无需账号或模型。
- **[手机连接电脑](docs/README.md#连接手机)**　家人可共用厨房。配置视觉模型后可拍照识别、整理菜谱。安装中文语音模型后可语音跟做。
- **[工作流 API](docs/WORKFLOW.md)**　自行运行独立服务，让其他应用查食物、算营养、核对食材、换菜和逐步跟做。

> [!WARNING]
> 次日新增饮食或运动记录时，0.4.0 可能覆盖同类历史数据。重要记录请另行保存。[查看修复计划](docs/ROADMAP.md)

## 快速开始

在 Windows x64 上安装 Python 3.12，用 PowerShell 进入仓库根目录。以下命令启动本机应用，无需下载模型。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m backend.start
```

打开 [本机首页](http://127.0.0.1:8000/)，点页脚「工作流 API → 运行示例」。熟白米饭 200 克吃一半，结果应为 **100 克、130 千卡**。按 `Ctrl+C` 停止服务。下次只需运行最后一行。

想试拍照识别，可选择[安装本机模型](docs/README.md#启用拍照与语音)或[配置云端模型](docs/MODELS.md)。手机需连接电脑。当前没有公共云服务，家庭应用和本机模型端口请勿对外开放。

## 文档与开发

- **使用食光** · [家庭点菜与用餐计划](docs/README.md#家庭点菜与用餐计划) · [营养计算与适用范围](docs/NUTRITION.md) · [鸿蒙 7 浏览器联调](docs/HARMONY.md)
- **开发接入** · [代码目录](docs/README.md#代码目录) · [模型与隐私](docs/MODELS.md) · [HTTPS 部署](docs/DEPLOY.md)
- **演示与验收** · [三分钟演示](docs/ACCEPTANCE.md#三分钟课堂演示) · [验收记录](docs/ACCEPTANCE.md) · [学校工作流](docs/shiguang.yml) · [更新日志](CHANGELOG.md) · [路线图](docs/ROADMAP.md)

代码采用 [MIT 许可证](LICENSE)。营养结果仅供估算，请核对重量、配料和过敏原。[图片来源](docs/ACCEPTANCE.md#图片来源)
