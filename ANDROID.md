# 食光 Android 测试版

## 两种启动方式

1. **独立模式**　安装 ShiGuang-debug.apk 后，未连接电脑时自动使用 APK 内置页面。可手动录菜、点菜、查营养、计算目标和运动、用按钮做饭。数据存在该应用内，卸载会删除。独立模式中不内置推理模型或云端密钥。
2. **连接模式**　电脑上先启动食光，Android 通过 USB 调试及 ADB reverse 转发 8000 端口。重新打开应用后，与电脑共用家庭数据，可用相机、语音、视频和模型选择。照片和语音会先去电脑，是否由电脑发往云平台取决于本页选择。手机的个人目标与日志单独保存。两种模式的记录互不迁移。

这是 WebView 测试包，适合课堂和受信任的开发设备。没有公网服务，不需要把家庭数据库暴露到局域网。请更新 Android System WebView，有相机或麦克风需求时才授权。若权限被拒绝，仍可用相册和按钮。

## 构建与安装

推荐 Windows x64、Python 3.12、JDK 16 或 17，确保 java、javac 和 keytool 可用。Android 8.0 以上，目标 Android 15 / API 35。先按 README 安装 Python 依赖。在项目根目录运行以下命令。

~~~powershell
.\.venv\Scripts\python.exe build_android.py
.\.runtime\android\sdk\platform-tools\adb.exe devices
~~~

脚本下载并校验 Google Android SDK Platform 35、Build Tools 35.0.0 和 Platform Tools，保存在 .runtime/android/sdk，不改系统 PATH。使用 aapt2、javac、D8、zipalign 和 apksigner 编译、打包、签名、验证。结果在 .runtime/android/ShiGuang-debug.apk。若 Google 更新了 latest 包导致校验失败，核对官方版本与校验值后再更新脚本，不要跳过校验。

只在自己的测试设备上开启 USB 调试，核对授权电脑。将下例设备编号换成 adb devices 中要使用的序列号。

~~~powershell
.\.venv\Scripts\python.exe build_android.py --install emulator-5564
~~~

如果已安装同一构建的 APK，只需要连接服务，则执行以下命令。数据线断开或手机重启后需重新转发。

~~~powershell
.\.runtime\android\sdk\platform-tools\adb.exe -s emulator-5564 reverse tcp:8000 tcp:8000
~~~

关闭后重新启动食光，点「用这道菜试试识别」验证。断开测试时执行 adb -s 设备编号 reverse --remove tcp:8000，并按需关闭 USB 调试。请勿把设备的 8000 端口转给不可信服务。

本次已在 Android 15 x86_64 模拟器验证签名安装、独立模式、连接模式、虚拟相机预览和示例图片识别。未验证实际手机摄像头、不同厂商系统权限和真实厨房语音。调试签名只用于测试，勿用于商店发布。保留 .runtime/android/debug.keystore 才能覆盖安装同签名测试版。
