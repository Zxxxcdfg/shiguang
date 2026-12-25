# 食光 Android 测试版

## 两种启动方式

1. **独立模式**　安装 ShiGuang-debug.apk 后，未连接电脑时自动使用 APK 内置页面。可手动录菜、点菜、查营养、计算目标和运动、用按钮做饭。数据存在该应用内，卸载会删除。独立模式中不内置推理模型或云端密钥。
2. **连接模式**　电脑上先启动食光，Android 通过 USB 调试及 ADB reverse 转发 8000 端口。重新打开应用后，与电脑共用家庭数据，可用相机、语音、视频和模型选择。照片和语音会先去电脑，是否由电脑发往云平台取决于本页选择。手机的个人目标与日志单独保存。两种模式的记录互不迁移。

这是 WebView 测试包，适合课堂和受信任的开发设备。没有公网服务，不需要把家庭数据库暴露到局域网。请更新 Android System WebView，有相机或麦克风需求时才授权。若权限被拒绝，仍可用相册和按钮。

## 在手机上设置温馨提醒

在**独立模式**打开「我的厨房 → 温馨提醒」。先点时段查看示例，点「换一句」不会消耗正式通知的文案。选中需要的时段，调整起止时间、星期和免打扰，再点「保存提醒」。Android 13 起首次启用时申请系统通知权限。拒绝后仍可正常记餐，可从「系统设置」恢复。

| 时段 | 默认时间 | 本地文案 |
| --- | --- | --- |
| 早餐 | 07:30–09:00 | 60 句 |
| 午餐 | 11:30–12:30 | 60 句 |
| 午后休息 | 14:30–15:30 | 60 句，可另加 30 句咖啡文案 |
| 晚餐 | 17:30–19:00 | 60 句 |

- 默认全部关闭。每个启用时段每天随机安排一次，在同一个文案池中用完再换一轮。默认 22:00–07:00 免打扰。用餐时段同日且至少 20 分钟，避开免打扰后至少连续留出 10 分钟。
- 正餐通知可选「记一餐」或「去点菜」，午后直接打开手动记录。记餐时选定对应餐次后当天不再提醒。「今天跳过」或「吃过了」只取消提醒，不生成摄入记录。时间充足时可延后约 10 分钟一次。
- 无需日历或精确闹钟权限。系统可能延迟，超过时段就丢弃。强制停止、厂商省电策略可能阻止提醒，重新打开应用后检查设置。连接电脑的页面没有提醒入口，点通知会进入本地模式。鸿蒙 7 浏览器与小程序尚无此功能。

## 构建与安装

推荐 Windows x64、Python 3.12、JDK 16 或 17，确保 java、javac 和 keytool 可用。Android 8.0 以上，目标 Android 15 / API 35。先按 README 安装 Python 依赖。在项目根目录运行以下命令。

~~~powershell
.\.venv\Scripts\python.exe android/build_android.py
.\.runtime\android\sdk\platform-tools\adb.exe devices
~~~

脚本下载并校验 Google Android SDK Platform 35、Build Tools 35.0.0 和 Platform Tools，保存在 .runtime/android/sdk，不改系统 PATH。使用 aapt2、javac、D8、zipalign 和 apksigner 编译、打包、签名、验证。结果在 .runtime/android/ShiGuang-debug.apk。若 Google 更新了 latest 包导致校验失败，核对官方版本与校验值后再更新脚本，不要跳过校验。

只在自己的测试设备上开启 USB 调试，核对授权电脑。将下例设备编号换成 adb devices 中要使用的序列号。

~~~powershell
.\.venv\Scripts\python.exe android/build_android.py --install emulator-5564
~~~

如果已安装同一构建的 APK，只需要连接服务，则执行以下命令。数据线断开或手机重启后需重新转发。

~~~powershell
.\.runtime\android\sdk\platform-tools\adb.exe -s emulator-5564 reverse tcp:8000 tcp:8000
~~~

关闭后重新启动食光，点「用这道菜试试识别」验证。断开测试时执行 adb -s 设备编号 reverse --remove tcp:8000，并按需关闭 USB 调试。请勿把设备的 8000 端口转给不可信服务。

此前已在 Android 15 x86_64 模拟器验证签名安装、独立模式、连接模式、虚拟相机预览和示例图片识别。未验证实际手机摄像头、不同厂商系统权限和真实厨房语音。调试签名只用于测试，勿用于商店发布。保留 .runtime/android/debug.keystore 才能覆盖安装同签名测试版。
