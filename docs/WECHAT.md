# 食光微信小程序

只做一桌人的事。挑菜、选份数、说口味，家人接单后喊开饭，吃完可以给掌勺的人留句话。没有支付、体重、热量目标和模型配置。

**开发版，云端联调暂停。** 微信开发者工具已验证本机流程。测试环境已创建集合并部署函数，微信登录仍返回 `-501000 INVALID_ENV`。暂未验证云端家庭共享和安卓跳转。公开包使用空配置，不含个人联调信息。

## 先体验点菜

1. 在电脑上安装[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)，用本人微信登录。导入包含 `project.config.json` 的 `wechat` 目录。交付包中请先解压「微信小程序」压缩包。
2. 项目默认使用游客配置 `touristappid`。若工具要求有效 AppID，改用自己的测试号或开发账号。保持 `miniprogram/app.js` 中的 `env` 为空，点「编译」。仅开发者工具本机预览可使用这个模式，体验版和发布版会要求关联环境。
3. 看到「本机演示」后，在「点菜」里选两道菜，点「确认菜单」，选「少放辣」再「保存到本机」。进入「厨房」，依次点「我来做」「喊家人开饭」「吃完了」「今天我洗碗！」「留下感谢」。演示数据保存在当前开发工具的本地缓存，清除缓存会丢失，不会发给家人。

## 恢复联调时

**先核对现有资源。** 当前测试环境已有集合和函数。不要重复创建或转换环境。微信账号绑定、云函数部署、真实微信调用是三个独立的检查点。

1. 在[微信公众平台](https://mp.weixin.qq.com/)确认小程序主体与开发权限。在腾讯云主账号「账号信息 → 登录方式 → 微信公众号（小程序/公众号授权登录）」核对关联。仅在本地副本填写已分配的 AppID 和 `miniprogram/app.js` 的 `env`。不要提交真实配置。
2. 参照[微信小程序使用 PG 环境](https://docs.cloudbase.net/quick-start/pg-in-miniprogram)。PG 环境在[腾讯云 CloudBase 控制台](https://tcb.cloud.tencent.com/dev)管理，微信开发者工具不显示该环境也可能正常。核对账号归属、环境 ID、状态、体验额度与到期时间。涉及付费、续费、修改已有权限或环境转换时，先由负责人确认。
3. 使用文档型数据库的 `sg_kitchen` 集合，客户端权限为「无权限（ADMINONLY）」。读写走云函数服务端的[文档事务](https://docs.cloudbase.net/database/postgresql/pg-doc-usage)。不要开放客户端读写。
4. 本次部署路径为「云函数 / 托管 → 函数管理 → 通过代码包创建 → 普通云函数」。函数名 `kitchen`，入口 `index.main`，Node.js 24.11（公测），启用在线安装依赖。压缩包根目录放 `cloudfunctions/kitchen` 下的 `index.js`、`service.js`、`package.json`，有对应锁文件时一起打包。按[PG SDK 要求](https://docs.cloudbase.net/error-code/SDK_UPGRADE_REQUIRED)使用 `wx-server-sdk` 5.0.1-beta.2。函数环境变量 `WECHAT_APPID` 对应小程序 AppID。无需额外创建公网 HTTP 触发器。
5. 编译并点「微信登录」。若仍报 [INVALID_ENV](https://docs.cloudbase.net/error-code/INVALID_ENV)，核对微信与腾讯云的[绑定关系](https://docs.cloudbase.net/quick-start/create-env#use-existing-tencent-cloud-env-in-miniprogram)，请平台核实当前主体对该环境的访问状态。能创建家庭并在重开后看到原菜单，再测试双机。
6. **两台手机验证。** 编译后 A 点「微信登录」，取一个称呼并创建家庭。点右上角人数，生成一次性邀请，主动私发给 B。B 通过卡片打开、微信登录并加入。A 点菜，B 在厨房刷新后接单，B 喊开饭，A 确认并留言。再让 B 退出，确认不能读到旧菜单，旧邀请无法重复加入。另一个家庭应始终看不到这桌的菜单。若有计费提示或意外扣量，停止测试。
7. **确认上线条件。** 正式开放前还需按小程序后台实际要求完成备案、类目、隐私说明、用户内容安全审核、投诉与删除通道、发布审核。未完成前只用合成数据在受控测试环境验证。不要在 Git 提交真实配置或任何密钥。

## 安卓直达

后台已发布且具备 [URL Link](https://developers.weixin.qq.com/miniprogram/dev/framework/open-ability/url-link.html) 权限后，针对 `pages/home/index` 生成微信官方链接。不要使用家庭邀请链接或在链接中带身份信息。先在手机浏览器验证能打开正确页面，并检查有效期和平台限制。

从仓库根目录，在已具备 Android 构建环境的 PowerShell 中运行以下命令。保持变量为空时不显示入口。

~~~powershell
$env:SHIGUANG_MINIPROGRAM_URL = Read-Host '微信官方 URL Link'
.\.venv\Scripts\python.exe android/build_android.py
Remove-Item Env:SHIGUANG_MINIPROGRAM_URL
~~~

只接受 `https://wxaurl.cn/` 下的单段短链。打开新版 APK 的「我的 → 微信点菜」，系统交给微信或浏览器处理，可能出现微信确认页。链接失效时需更换并重新构建。未取得官方链接前，交付 APK 不显示空按钮。微信身份与安卓账号彼此独立。

## 数据与限制

- 点击登录后通过 `wx.cloud.callFunction` 调用 `kitchen`，云函数从 `getWXContext()` 取可信 AppID 和 OpenID。用户标识摘要用于定位家庭和核对权限，界面只收到称呼与操作权限。客户端不能指定别人的身份或直接查库。
- 每人同时加入一个家庭，最多 12 人，当前成员都能发邀请。一次性链接 10 分钟内有效，生成新邀请会替换旧邀请。任何拿到链接的人都可能先行加入，请私发。加入后可以看见当前家庭保留的菜单和留言。
- 8 道示例菜，单菜最多 9 份。家庭保留最多 16 份进行中的菜单和最近 24 份已完成或撤回的菜单，撤回项不显示。点单、接单和状态更新在数据库事务中完成。网络失败请优先刷新核对，原页面重试同一份未修改菜单沿用原编号。
- 厨房标签在前台每 20 秒刷新，切到后台停止，也可下拉刷新。每次刷新消耗云函数与数据库额度。暂未开通微信订阅通知。开饭状态只在小程序内可见。
- 退出会撤回自己的未完成菜单、释放正在掌勺的菜单并使当前邀请失效。完成记录中的称呼和留言对原家庭继续可见。最后一人退出时删除家庭文档。安卓的个人日记、目标和照片不会进入此集合。
- 在仓库根目录用 Node.js 20+ 执行 `node --test tests/wechat.test.js`，测试使用内存模拟，覆盖家庭隔离、邀请撤销、接单权限和断网重试。云端并发事务、微信身份和正式跳转仍须实测。
