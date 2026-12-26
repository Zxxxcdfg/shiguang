# 食光产品与工程改进清单

本次对照了 2026 年 12 月 26 日 [GitHub Trending 中文 · 本月](https://github.com/trending?since=monthly&spoken_language_code=zh) 的十个项目。榜单会变化，表内链接固定到查阅时的提交。阅读范围包括界面组件、数据写入、测试、配置和文档，未运行第三方程序或引入其代码与素材。表中的建议按食光的使用场景重新设计。

## 先看一顿饭如何记完

从打开手机到放下手机，最重要的是用户知道选中了什么、吃了多少、有没有保存。一次搜索、一张照片或一句话最终都应进入同一张核对单。不要把模型推测的重量当成称重结果。营养来自可复核的数据表，识别错误能改，取消后不写入。做饭时则优先保证双手不方便触屏也能暂停、重复和翻步。

## 参考项目与具体取舍

| 参照与源码 | 看到了什么 | 对食光的具体影响 |
| --- | --- | --- |
| [MusicFree 的背景编辑](https://github.com/maotoumao/MusicFree/blob/9d06b9144ee234d49da0b88581d4185d9d38a73d/src/pages/themeEditor/hooks/useBackgroundEditor.ts) · [强调色](https://github.com/maotoumao/MusicFree/blob/9d06b9144ee234d49da0b88581d4185d9d38a73d/src/pages/themeEditor/lib/wallpaperAccent.ts) · [颜色推导](https://github.com/maotoumao/MusicFree/blob/9d06b9144ee234d49da0b88581d4185d9d38a73d/src/design/resolveThemeColors.ts) | 背景编辑、主题角色和对比度分别处理 | **已用**。壁纸解码与取色放在 wallpaper.js，配色、预览与确认放在 theme.js。允许单独换壁纸，取色由用户触发。营养图例保持固定 |
| [思绪思维导图的主题面板](https://github.com/wanglin2/mind-map/blob/5ee941de4aa135057383af47f08b4e1b7e172c26/web/src/pages/Edit/components/Theme.vue) · [搜索](https://github.com/wanglin2/mind-map/blob/5ee941de4aa135057383af47f08b4e1b7e172c26/web/src/pages/Edit/components/Search.vue) | 按组呈现选项，关闭搜索时重置结果 | **已用**。配色和壁纸分面板。无结果提供重新搜索，输入改变时回到列表首项，保留已加入的食物 |
| [Halo 的空状态](https://github.com/halo-dev/halo/blob/fa2493a8eb2808a69d678b67101bd1fc1d8fd7b5/ui/packages/components/src/components/empty/Empty.vue) · [未保存变更](https://github.com/halo-dev/halo/blob/fa2493a8eb2808a69d678b67101bd1fc1d8fd7b5/ui/console-src/composables/use-unsaved-changes-guard.ts) | 空状态有行动入口。保存成功后才建立新基准 | **已用**。壁纸读取失败仍能继续选，已保存的壁纸不变。**待做**。记餐误关时仅对已修改的内容提供恢复，避免每次都弹确认 |
| [LangBot 的端到端流程](https://github.com/langbot-app/LangBot/blob/4cebaa954fad7621dcec7597e77f588a14b5afc0/tests/integration/pipeline/test_full_flow.py) · [窄屏测试](https://github.com/langbot-app/LangBot/blob/4cebaa954fad7621dcec7597e77f588a14b5afc0/web/tests/e2e/guide-appearance.spec.ts) | 用可控结果代替外部服务，检查流程是否正确停止。窄屏单独检查 | **已用**。测试只支持单图的模型遇到视频时不进入抽帧与生成；核对浏览器保留文字和附件。**待做**。工作流重试不得产生重复记账 |
| [Kirara AI 的适配器注册](https://github.com/lss233/kirara-ai/blob/36249e4a0aa8e3d8930acdfe4e14ec2be6484f63/kirara_ai/llm/llm_registry.py) · [请求类型](https://github.com/lss233/kirara-ai/blob/36249e4a0aa8e3d8930acdfe4e14ec2be6484f63/kirara_ai/llm/format/request.py) | 适配器和配置集中管理，请求有明确类型 | **已用**。服务端声明照片和多帧能力，前端按能力显示限制。保留小型映射表，不为几个模型引入插件系统 |
| [HelloGitHub 的项目提交表](https://github.com/521xueweihan/HelloGitHub/blob/10518f58df8ff9af85faab422975f7e124e310d9/.github/ISSUE_TEMPLATE/submit-cn.yaml) | 先交代用途和亮点，再给例子和画面 | **已用**。首页放应用实图和短路径。提交问题时用模拟餐食复现。课堂演示继续单独打包 |
| [雾凇拼音的词库层次](https://github.com/iDvel/rime-ice/blob/1b6b7d8f02889df9a7fb17e6597bcb4b3835c8f9/rime_ice.dict.yaml) · [自定义短语](https://github.com/iDvel/rime-ice/blob/1b6b7d8f02889df9a7fb17e6597bcb4b3835c8f9/custom_phrase.txt) | 字表、常用词与个人短语各有边界 | **已用**。先统一全半角，再处理口语和单位，最后按食物编号核算。**待做**。逐步统一手机与工作流的别名样例，保留生熟、整菜与食材差异 |
| [Bili23 的进度组件](https://github.com/ScottSloan/Bili23-Downloader/blob/e9e9442b267f034438537d3533e7d252746dcd2d/src/gui/component/widget/progress_tip.py) · [问题表单](https://github.com/ScottSloan/Bili23-Downloader/blob/e9e9442b267f034438537d3533e7d252746dcd2d/.github/ISSUE_TEMPLATE/bug-report.yml) | 耗时任务显示状态并提供停止操作，反馈中区分运行环境 | **已用**。选图过程中给出状态，允许关闭，晚到结果不能覆盖新页面。**待做**。视频分析中支持中止与进度，不能把关闭界面说成云端已停止计费 |
| [CowAgent 的重试与编辑测试](https://github.com/zhayujie/CowAgent/blob/d174b6c5be77666b5433b650ad324803958062ca/mobile/__tests__/chatRetryEdit.test.ts) · [写入失败测试](https://github.com/zhayujie/CowAgent/blob/d174b6c5be77666b5433b650ad324803958062ca/tests/test_chat_persist_failure_retry.py) | 将发送、编辑、持久化的失败分开验证 | **已用**。模型不匹配时沿用附件与输入，禁止自动改投。**待做**。账号同步冲突时明确展示本机待保存与服务器版本 |
| [科技爱好者周刊的归档](https://github.com/ruanyf/weekly/blob/cdd7d92fb693740b3ba86c3270add148c6e7ef2d/README.md) | 用日期和短标题串联长期内容 | **已用**。保留逐版中文日志，当前任务看路线图。**待做**。饮食小知识按主题、依据和核对日期管理，旧条目可追溯 |

## 按实际问题安排后续

| 顺序和场景 | 现在的风险 | 下一步和通过条件 |
| --- | --- | --- |
| 1 · 拍照、相册 | 把盘子中心当主体，配菜或油盐易漏 | 在 ARM 安卓机断网拍单品、混合餐和非食物，比较居中和点选。记下误认、未匹配和耗时。未确认前日记不变，改选后只记一次 |
| 1 · 语音、打字、核对 | 一句“改成一百克”可能命中多行；半碗没有统一重量 | 同一组口述和键入样例对照候选编号、重量和能量。多行歧义不得自动改动。手动修改要使旧识别结果失效 |
| 1 · 日记、账号、隐私 | 断网、锁屏或切账号容易让人不确定是否保存 | 保存中防连点，失败仍有原输入。切账号不展示前一用户的健康数据。换设备只同步本人确认的数据，壁纸与提醒留在本机 |
| 1 · 可读性和性能 | 深色照片、大字号、键盘与悬浮按钮可能相互遮挡 | 低端机检查长列表滚动、键盘收起和大字号。亮白及纯黑壁纸下仍能看清总量、单位和按钮；降低透明度时主要操作可用 |
| 2 · 热量、运动、趋势 | 未记被看成零摄入；运动既进活动系数又进额外消耗 | 日历区分未记与已记零值。给出实际记录天数，解释运动估算依据，核对同一次运动不重复计算。推荐只使用适用人群范围内的目标 |
| 2 · 菜谱、下一餐、跟做 | 食材相同不意味着适合过敏人群；厨房噪声可能误触 | 忌口优先于喜好，没把握时要求确认。听错指令不跳步，计时不中断。换菜保留所选食材和份量 |
| 2 · 温馨提醒和知识 | 锁屏通知可能延迟，文案可能与当天记录矛盾 | 真机验证已记餐、稍后提醒、跨日、拒绝权限。过期不补发，通知不暴露个人热量。知识区注明依据，区分日常建议和个体医疗建议 |
| 2 · 模型、视频和工作流 | 不支持的任务浪费流量，限额用完时用户失去输入 | 单图和多帧分别标明；超时、限流或失败保留可修改内容。不自动外发给其他平台。用模拟服务验证识别、人工确认、营养计算、跟做、结束会话 |
| 3 · 部署和多端 | 免费额度、公网成本与家庭共享边界仍未确认 | 付费前确认。部署后验证手机脱离电脑可用、项目额度与家庭隔离。微信只做点菜留言，单独验证双人接单。鸿蒙 HAP 另行适配 |

## 每次修改如何落地

- **先复现**。记录版本、模式、屏宽与最少操作。用模拟数据，留一个能证明原问题的断言。一次只改变一条业务规则。
- **按职责改代码**。界面负责展示与输入；Android 管系统能力与本机事务；后端检查请求和模型适配。多端保持食物编号、克数、份量和单位一致。未填写与零值分开。
- **按影响面验证**。外观检查重启、取消、坏图和旧设置；营养检查整盘与实际摄入；接口检查失败分支和是否调用外部服务。命令见[使用指南](README.md#代码目录)和[安卓指南](ANDROID.md#构建与安装)。
- **发布**。同步版本、日志、使用说明和实测截图。检查 APK、源码、API 部署包与示例是否同一提交，保留上版备份。公开材料只使用模拟记录和已获授权的图片。

[路线图](ROADMAP.md) · [更新日志](../CHANGELOG.md)
