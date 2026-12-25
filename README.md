# 食光 · ShiGuang 0.4.0

给自己记一餐，给家人点道菜。食光支持拍照估算营养、家庭点菜、运动记录和逐步跟做。家里人可以互相点菜和接单，无需付款。

[Android 安装](ANDROID.md) · [工作流 API](WORKFLOW.md) · [HTTPS 部署](DEPLOY.md) · [更新日志](CHANGELOG.md) · [验收记录](ACCEPTANCE.md) · [手机端计划](ROADMAP.md) · [English](README.en.md)

## 0.4.0 有什么新功能

| 想做什么 | 从这里开始 |
| --- | --- |
| 到饭点有人提醒 | Android 独立模式打开「我的厨房 → 温馨提醒」。选择星期和时段，预览后启用。四个时段共 270 句，支持免打扰、跳过和稍后提醒 |
| 把食光接入其他项目 | 用独立服务 `POST /api/v1/chat`，从「我有番茄、鸡蛋和土豆」开始，试试「去掉鸡蛋，确认」「换一道」「开始做菜」 |
| 不下载模型也能演示 | 直接用 APK 手动记餐、点菜或设置提醒。部署包能独立查表、计算营养、演示四道内置菜。拍照识别和更多做法需要另配模型 |

![连接模式的首页与份量核对，Android 独立模式的温馨提醒](mobile-v4.webp)

0.4.0 尚未部署公网服务。Android 拍照识别仍需连接运行模型的电脑。鸿蒙 7 目前通过浏览器联调，原生 HAP 和微信小程序在计划中。

## 从识图到菜谱

- 打开首页，点「用这道菜试试识别」，核对整盘食物和份量。遇到青豆、彩椒等会提供候选。整份炒饭和配料同时出现时，先删掉重叠项或确认相互独立。
- 点「这道怎么做」，按核对后的整盘清单生成草稿。滑块只影响实际摄入。失败可原地重试，草稿可返回核对。保存菜谱与记入今天分开进行。
- 页脚「工作流 API」可以直接试算、查看 JSON 和下载 [OpenAPI 描述](http://127.0.0.1:8000/api/v1/openapi.json)。[接入文档](WORKFLOW.md) 包括独立服务、鉴权、Python 示例和错误处理。独立服务另提供对话和清除会话，不开放家庭数据接口。

## 手机端

手机底栏中间可以从任一页面打开「拍照」，Android 独立模式为「记一餐」。在「我的厨房」查找菜谱本、用餐计划和家庭偏好。电脑端保留原导航。

首页「今日摄入」汇总本浏览器当天的记录。点卡片查看明细、撤销或记运动。设置适用的目标后，圆环按能量参考区间上限显示进度，点击「下一餐」比较推荐菜。未设置或目标不适用时只显示实际记录。

每项输入整盘克数，再拖动 1%–100% 滑块选取吃下的比例。滑块对所有食物使用同一比例。若只吃了一部分米饭、其他菜全吃完，可逐项填写实际吃下的克数，比例设为全部。热量、营养、总重量和记入后全天热量会即时变化。提示由设备按当前记录计算，不额外请求模型。未匹配项补齐后才能记账。

## 开发与课堂演示

推荐 Windows x64、Python 3.12 和新版 Chrome 或 Edge。在仓库目录打开 PowerShell，首次安装以下依赖。

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe start.py
~~~

打开 [食光本机网页](http://127.0.0.1:8000)。页脚显示「本机 Qwen 在线」后可以识图。以后只执行最后一行。按 Ctrl+C 停止。不能直接双击 HTML 或换成静态文件服务器。

**可选安装本机 AI**　要用本机识图与语音，先停服务，再运行下方命令，完成后重新启动。模型与运行库首次下载约 3.5 GB，建议预留至少 8 GB。安装脚本检查 SHA-256。点菜、手动营养、健身计算和已有菜谱均无需本机模型。中文语音需要 Vosk。

~~~powershell
.\.venv\Scripts\python.exe install_models.py
~~~

要使用智谱、Agnes 或魔搭，先停掉原服务，用以下命令替换最后一行。在终端按提示输入凭证，可跳过不用的平台。也可用 [仓库外的配置文件](MODELS.md)。选择模型前先核实账号额度。

~~~powershell
.\.venv\Scripts\python.exe run_cloud.py
~~~

## 在鸿蒙 7 手机上体验

先启动电脑版，用 USB 数据线连接一台已授权调试的鸿蒙手机。在项目目录另开 PowerShell，运行以下命令。HDC 路径、授权和断开操作见 [鸿蒙 7 真机指南](HARMONY.md)。

~~~powershell
.\.venv\Scripts\python.exe harmony.py
~~~

手机浏览器打开 http://127.0.0.1:8000/ 。鸿蒙 7 真机已验证相机预览、示例图识别、语音翻步、手机点菜与电脑接单。详见 [真机测试记录与限制](HARMONY.md)。此方式依赖电脑服务，使用时请保持 USB 连接，无须安装 APK。

## 从首页开始

- **拍照看营养**　打开相机、选照片，或者点击主图下方的示例。核对识别名称、整盘克数和匹配条目，可增删食物，选实际吃下的比例，再点「记入今天」。点「这道怎么做」可直接转成菜谱草稿。照片只用于估量，不会当作称重结果。
- **家人点菜**　点加号、改份数，写下称呼和备注，送到厨房。「厨房」显示待接单、正在做、开饭和已完成。等待接单时可撤回，点菜名可开始烹饪。连接同一台后端的点菜页每 4 秒刷新进度。点一份指菜谱标示的一人份，开做前请核对菜谱原份数。下单不自动记入个人摄入。
- **营养健身**　点击「设置我的目标」，填年龄、身高、体重和日常活动。运动按项目和分钟计算，额外消耗单独记账。照片记录和手动记录会更新当天摄入。「下一餐怎么吃」先从已知营养完整的菜谱匹配，再按需请小食帮忙比较。
- **家庭厨房**　头像可设置家人口味。首页每次重新加载随机换菜，也可以手动切换。饭桌冷知识可点击换一条。通过打字、语音、单图或短视频整理菜谱，修改配料和步骤后保存。视频限有权处理的 MP4/MOV，最长 120 秒、50 MB，最多采样 6 帧并结合旁白。分享链接仅收藏和跳转，不抓取平台视频或热度。
- **用餐计划**　在菜谱里点「计划」，指定日期、餐次和下厨人。采购清单按同名食材合并，调整计划或配料会清除勾选。烹饪时可以用按钮、方向键或说「下一步」「上一步」「开始计时」「暂停」「继续」「关闭麦克风」。切换步骤重置计时，完成后可以留下一条食光记忆。

## 计算与适用范围

营养数据源为 [USDA FoodData Central SR Legacy](https://fdc.nal.usda.gov/download-datasets)，共 148 条。每项为每 100 克可食部数值 × 克数 ÷ 100，再按份数或吃下的比例换算。未匹配会标记缺项。请主动核对酱料、油盐、可食部和生熟状态。家常菜和数据库参考菜的配方可能不同。数据库不覆盖所有中餐。

一般膳食建议参考中国营养学会发布的 [《中国居民膳食指南（2022）》平衡膳食八准则](http://dg.cnsoc.org/article/04/J4-AsD_DR3OLQMnHG0-jZA.html)。截至 2026-12-25，官网仍列出该版，[新一轮修订处于研究阶段](https://www.cnsoc.org/learnnews/422601200.html)。核对页和 API 均给出一般成年人的全天参考。实际用量优先依据称重、包装标签和食谱。指南没有提供单张照片的克数或健身热量缺口。

基础代谢区域用 Mifflin–St Jeor 公式估计静息能量。体重为 kg、身高为 cm，计算 10 × 体重 + 6.25 × 身高 − 5 × 年龄，男性再加 5，女性再减 161。运动净增量按 (MET − 1) × 3.5 × kg × 分钟 ÷ 200 计算。全天维持估算为静息能量 × 日常系数 + 专项运动净增量。日常活动已包含的运动不要重复录入。

本应用把维持上下 3%、减脂低 10–15%、增肌高 5–10% 作为初步参考。普通饮食蛋白质参考 0.8–1.2 g/kg，规律训练或增肌参考 1.4–1.8 g/kg。系数与区间是产品简化假设。只供 19–59 岁一般健康成人参考，特殊情况不生成个性化目标。请按实际情况和专业意见调整。食物过敏、食用安全和火候需要人工确认。

依据包括 [静息能量公式](https://pubmed.ncbi.nlm.nih.gov/2305711/)、[成人活动汇编](https://pacompendium.com/adult-compendium/)、[运动蛋白质](https://pubmed.ncbi.nlm.nih.gov/28642676/)、[饮食与体成分](https://pubmed.ncbi.nlm.nih.gov/28630601/)、[能量盈余研究](https://pubmed.ncbi.nlm.nih.gov/37914977/) 和 [WHO 健康饮食](https://www.who.int/news-room/fact-sheets/detail/healthy-diet)。

## 项目导航

| 区域 | 文件与用途 |
| --- | --- |
| 首页、菜谱、烹饪 | index.html、app.js、styles.css、recipes.js、voice.js、recorder.js |
| 拍照、点菜、运动 | meals.js、meals.css、wellness.js、foods.js |
| 后端和存储 | server.py、kitchen.py、media.py、workflow.py、conversation.py、[工作流调用](WORKFLOW.md) |
| 模型与启动 | ai.py、cloud.py、start.py、run_cloud.py、install_models.py、requirements.txt |
| Android | MainActivity.java、ReminderPlan.java、Reminders.java、remind.js、remind.css、reminders.txt、AndroidManifest.xml、build_android.py |
| 鸿蒙浏览器联调 | harmony.py、test_harmony.py、[真机指南](HARMONY.md) |
| 验证 | test_server.py、test_kitchen.py、test_meals.py、test_conversation.py、test_harmony.py、check_mobile.py、[验收说明](ACCEPTANCE.md) |
| 运行时文件 | .runtime 下存工具、权重、日志和调试签名，.venv 为 Python 环境，data 为家庭数据。均不提交。 |

SQLite 数据库 data/kitchen.sqlite3 保存共享的家庭菜谱、封面、计划、点菜单和记忆。停止服务后再备份。购物篮、今日记录、运动和个人目标存于当前浏览器或手机的本地存储，不跨设备合并。清除应用或站点数据会删除这些本地记录。

家庭应用仅监听本机，不要对外开放端口。[学校工作流文件](shiguang.yml)可供课程导入。学校 [演示工作流](http://agents.ihuatek.com/workflow/1jyXDUDI2FovZyuX) 使用 HTTP，只试非敏感示例。公开仓库前请审查学校链接、工作流权限和历史提交。
