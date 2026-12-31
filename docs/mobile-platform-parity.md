# 钓友集、司机端、Workspace 的跨端核查

**12 月 30 日构建变更**　除 Note 外，Android 和鸿蒙统一使用 uni-app x Vapor。下文的 WebView 调试包、安装截图和签名结果均属历史记录。新版本按[原生构建与验收说明](mobile-consumer.md)重新核对。

本次以三个应用各自的 H5 为基准。**不能签署四端视觉、按钮和动效完全一致，也不能认定所有补丁已经交付。** 下面分别记录源码、编译和交互证据。保留微信胶囊、系统安全区、原生授权和地图供应商差异。

## 字体与图标复用

以各应用实际 H5 为参照。使用 H5 内嵌 TMS Sans SC 的应用和新模板在 `mobile-x.json` 中选择 `"nativeTypography": "tms-sc"`。Pro 用本地 H5 字库生成 9 档 TTF，在 Android 和鸿蒙分别注册。钓友集的 H5 使用系统字体，沿用 `noto-sc` 配置和实机校准。Note 保留原方案。生成方式见[字库说明](../packages/mobile-core/assets/fonts/README.md)。

两个原生端从同一份 Mobile Pro Icons 和 Wot 字体生成图标。H5 也使用本地 Wot 字形。切换主题、显示字号和页面宽度时，应核对普通文字、带文字图标、清除键、返回键、选择器和底栏。滑动分段标签时，同时检查静止文字和玻璃放大层的字重与位置。遇到缺字需核对实际字符、字体覆盖、回退字体和目标设备显示。

验收时记录调试版本、包摘要、系统字号、逻辑宽度、主题和玻璃档位。分开记录未到达、数据不同、字体缺失、布局差异和绘制差异。截图只用于核对对应帧。交互和动画需有该端实际滚动、按下、拖动、取消、回退和恢复的证据。构建回执、字体内容一致或 H5 模拟结果均不能替代这些证据。

## 12 月 27 日复测与交付

本机[截图和检查记录](../artifacts/trio-sync-g4IJok/index.html)包含实际安装包、浏览器逐帧位移、安卓模拟器截图和原生日志。隔离测试使用本地模拟数据，不创建真实租户或运单。初次核查和本轮结果分开记录，旧的页面截图不能作为新包的真机证明。

### 新增租户与抽屉

- 页面路由带有 `id=tenant` 时，这个属性透传到页面根节点。以生成的 overlay ID 查找工作区会得到空值，表单只显示 CSS 阴影。修复前在页面内记录到了查找失败和未绘制的输入框。现在 [MobileWorkspace](../packages/mobile-core/src/components/layouts/MobileWorkspace/index.vue) 在 H5 直接使用自身根元素挂载控件和页面动效，弹到页面外的抽屉继承来源的明暗与表单样式。
- 钓位用 [MobileDateTimeField](../packages/mobile-core/src/components/calendar/MobileDateTimeField/index.vue) 的只选日期模式，租户用 [MobileDateField](../packages/mobile-core/src/components/calendar/MobileDateField/index.vue) 手输或打开日历。保留前者的单清除键和后者的双操作，图标 16px，清除和日历点击区分别为 48px 和 44px。日期顺序、必填、重复编码和权限校验保持有效。
- [MobileBottomSheet](../packages/mobile-core/src/components/overlays/MobileBottomSheet/index.vue) 等玻璃抽屉实例就绪再打开。此前 SDK 将初始即为打开的组件放在最终位置，按条件新建和复用已有实例时效果不同。现在首次加载、重建都从底部进入。原生表情面板也使用公共抽屉。普通关闭时平台编辑器保留至退场完成，外部权限变化仍可立即卸载。全屏页面、锚点菜单、系统授权和系统选择器保持各自的交互。
- Chrome 350 × 755 浅色、320 × 640 深色，实测业务平台首开和重开、租户新增首开和重开、内层日期选择均有中间帧。轮流检查租户编码、名称、启用和到期日期、备注与保存按钮的 `data-glass-paint`。滚到底部确认备注不被固定按钮压住，返回顶部再次检查。减少动态效果按系统偏好走静态路径。强制软件图形渲染的一次压力测试中，日历从起点到终点未采到中间帧，不能据此保证低端机帧率。
- 平台管理在 320、375、440px 通过新增、日历、长期有效、无效日期、重复恢复、权限、字典和身份校验的隔离测试。Pro 的 103 项用例、钓友集 28 项与司机端 8 项通过。四仓均完成冻结锁安装、类型检查与独立 H5 构建。共享工作区里还有其他会话的变更，独立构建使用固定归档核对。

### 安卓交付

| 应用 | 调试 APK 版本 | 模拟器结果 |
| --- | --- | --- |
| 钓友集 | [0.1.2 · 125](../artifacts/trio-sync-g4IJok/apk/钓友集-0.1.2-125.apk) | 首页可启动，钓友圈和我的往返共四次，均测到正文中间位移 |
| 司机端 | [0.1.14 · 115](../artifacts/trio-sync-g4IJok/apk/司机端-0.1.14-115.apk) | 进入登录页，未进行账号登录 |
| Workspace | [0.1.2 · 4](../artifacts/trio-sync-g4IJok/apk/Workspace-0.1.2-4.apk) | 进入登录页，未进行账号登录 |

三个调试包使用 Capacitor 8 兼容宿主和 Android SDK 36，沿用原包包名与签名，未新增权限。构建号仅在独立打包目录递增。逐文件检查打包后的网页资源，校验宿主配置、插件和签名。Workspace 保留原有七个内置业务，平台管理独立部署，本次没有更新远端站点。先前的钓友集 124 已在授权手机覆盖安装并核对 SHA-256，随后无线 ADB 离线。最新三个包完成 API 35 模拟器安装和启动，仍需用户手机复测，未卸载旧应用或清除手机数据。

### 最新固定版本的分端证据

- [钓友集本机入口](http://fishing.workspace.localhost:5173/) 的 8 次鼠标与触摸切页均检测到正文中间位置，标题同向移动，底栏保持原位。隔离包的三应用另外完成 8、6、4 次切页。10 个底栏入口、触摸滚动、末项可见、返回与关闭后的恢复通过。375、320、440、812px 共 12 组布局无横向溢出或底栏点击目标越界。
- 司机端签收分别以浅色和深色检查禁用、按住、松开复位、取消、再次拖动、确认和一次提交。仅调用隔离的运单测试接口。
- 微信三份构建通过。开发者工具 WCC 依次编译钓友集 161、司机端 107、Workspace 95 份 WXML，WCSC 检查 127、99、87 份 WXSS。钓友集本地分包检查通过。开发者工具返回未登录，未完成微信运行态和上传包体检查。
- HBuilderX 5.38 编译安卓和鸿蒙的 Vapor 字节码。钓友集视图 170 / 172，司机端 113 / 115，Workspace 111 / 113。最终六份报告的 `cssDiagnostics` 均为 0、`deviceVerified` 均为 false。Android 最初对 `max-width:100%` 报错，并对直接使用的 `gap` 展开值告警，改为弹性收缩和现有 Pro 间距适配后通过。鸿蒙未连接，地图用离线测试配置。此处统计与上面的 WebView 调试 APK 分开。

## 先确认运行的包

| 目标 | 本次核查的实现 | 验收边界 |
| --- | --- | --- |
| H5 | Vue 3，常规 uni-app CLI 5.39 | 浏览器可运行 DOM、Canvas、媒体查询和 View Transitions。移动 Chrome 的触摸模拟覆盖部分流程。 |
| 微信小程序 | 常规 `build:mp-weixin` 生成 WXML、WXSS 和 JS | 微信组件隔离、异步测量、胶囊和宿主权限仍然生效。另有 `build:x:mp-weixin`，不能把两条构建路径的证据合并。 |
| Android 旧包 | 钓友集 0.1.2-123 APK 和当时的司机调试 APK 内有 Capacitor 配置与 `assets/public/index.html`。工作台当时也使用此类宿主。 | 仅作历史记录。当前 [Android 构建脚本](../scripts/android.mjs)组装原生 Vapor 调试工程。 |
| Android Vapor、HarmonyOS Vapor | 各应用另有 `mobile-x.json` 和 `build:x:app-*`，由 HBuilderX 5.38 生成原生字节码与插件 | 原生资源编译、APK/HAP 安装、真机交互分别计结果。Workspace 鸿蒙的内置查询页和承载网页的服务页也要分开验证。 |

## 哪些适配由 DCloud 提供

| 项目 | 优先采用的官方能力 | 项目仍需负责 |
| --- | --- | --- |
| 控件和点击 | [button 的 disabled、loading、hover-class](https://uniapp.dcloud.net.cn/component/button.html)，[跨端点击态](https://doc.dcloud.net.cn/uni-app-x/css/common/selector.html) | [MobileAction](../packages/mobile-core/src/components/actions/MobileAction/index.vue) 在 H5、微信使用 button，Vapor 分支是带按钮语义的 view。主题、忙碌状态防重入、图标颜色、拖动与取消需要逐个验证。 |
| 几何和滚动 | [组件内节点测量](https://uniapp.dcloud.net.cn/api/ui/nodes-info.html)、[scroll-view 触底](https://uniapp.dcloud.net.cn/component/scroll-view.html)、[窗口安全区](https://doc.dcloud.net.cn/uni-app-x/api/get-window-info.html) | [system-insets](../packages/mobile-core/src/composables/layout/system-insets.ts) 统一读取窗口与胶囊，窗口变化时刷新。宿主已扣除的区域不应再扣。表单弹层、页内滚动和地图覆盖层要分别确认。 |
| 布局 | [uCSS 子集及默认值](https://doc.dcloud.net.cn/uni-app-x/css/)、[小程序样式重置](https://doc.dcloud.net.cn/uni-app-x/mp/)、[Vapor gap](https://doc.dcloud.net.cn/uni-app-x/css/gap.html) | 官方表从 Vapor 5.33 起列出 gap 支持。现有 [native-layout](../packages/mobile-core/src/styles/layout/native-layout.scss) 会在原生分支省略 mixin 里的间距，部分页面已有子项 margin。逐组迁移并删除对应补偿，避免一次全开造成双倍间距。实测 HBuilderX 5.38 对直接写的 gap 展开后给出 row-gap、column-gap 警告。这里按编译结果保留必要的原生分支。 |
| 材质、切页与动效 | [backdrop-filter](https://doc.dcloud.net.cn/uni-app-x/css/backdrop-filter.html) 从 Vapor 5.25 支持基础模糊，[animation](https://doc.dcloud.net.cn/uni-app-x/css/animation.html) 从 5.31 支持，另有 [transition-property](https://doc.dcloud.net.cn/uni-app-x/css/transition-property.html) | 基础模糊不能复现自定义镜片折射。需核对属性值与节点拍平限制。[H5 切页](../packages/mobile-core/src/composables/navigation/web-tab-transition.ts)可截取前后画面，[微信和原生切页](../packages/mobile-core/src/composables/layout/native-motion.ts)用实时视图。两边都设了 300ms 滑动和 220ms 淡入，独立页面只有新页入场，时间相同也无法保证逐帧相同。 |
| 路由、权限和返回 | [uni.redirectTo 等页面路由](https://uniapp.dcloud.net.cn/api/router.html)、[App 生命周期](https://doc.dcloud.net.cn/uni-app-x/collocation/app.html) | 应用决定目标入口及权限。关闭当前层、二次返回退出、普通浏览器历史和微信宿主关闭依照 [Pro 约定](../.agents/skills/uni-app-x-compatibility/references/targets.md)。 |

## 已处理的功能差异

1. 司机端微信签收和收车。旧包没有轨道测量，触摸无法开始拖动。[滑动确认](../packages/mobile-core/src/components/actions/MobileSlideConfirm/index.vue)在当前组件作用域测量自己的轨道，保留等待期间的移动，拒绝取消、卸载或失效后的回调。业务表单等待松手提交，点按继续弹确认框。[签收页](../modules/supabase-mobile-tms-driver/src/components/business/waybill/WaybillSignatureSheet/index.vue)复用 H5 的取消与滑动区域比例。直接使用此控件的业务入口仅在司机端，另有共享组件展示页。
2. 钓友集的 Android 和鸿蒙 Vapor 弹层。[评论](../modules/supabase-mobile-fishing/src/components/discussion/CommentsSheet/index.vue)和[点赞](../modules/supabase-mobile-fishing/src/components/discussion/CommentsSheet/modules/DiscussionLikes.vue)复用 [MobileBottomSheet](../packages/mobile-core/src/components/overlays/MobileBottomSheet/index.vue) 转发的 `scrolltolower`，按当前标签加载下一页。保留加载锁、失败手动重试和短列表按钮。H5 和微信仍用原有列表观察器。
3. Workspace 鸿蒙从内置业务页切换到另一个授权内置模块。[目标页](../modules/supabase-mobile-workspace/src/pages/tools/Query.vue)使用 `uni.redirectTo`，重新读取应用目录校验权限。此前先回首页，只有 H5 会恢复 URL 中的目标。未改变外链、独立应用和登录策略。

4. [公共底栏](../packages/mobile-core/src/components/navigation/MobileBottomNav/index.vue) 将普通字形固定为 20px。原先全是普通标签的悬浮栏默认 28px，混有独立操作时取 20px，造成司机端比 Workspace 大 40%。钓友集只给宽鱼标声明 28px。独立 AI 入口仍为 44px。保留 40 × 28px 普通图标框，文字基线不再取决于是否出现 AI 入口。15 个业务仓和 starter 使用此公共组件。Note 的独立底栏不属于本次变更。此次更新三仓及独立的平台管理锁文件，其他消费者需更新 Pro 后才会独立获得修复。
5. [切换动画](../packages/mobile-core/src/composables/navigation/web-tab-transition.ts) 以标签键计算方向。无法截图、浏览器跳过快照或等待超过 100ms 时，直接驱动目标页标题和正文入场。该时间只限制等待截图的定时器，主线程繁忙仍可能延迟响应。重复点选当前标签不播放切换。减少动态效果时 H5 直接切换，微信视图层通过媒体查询覆盖位置和透明度。
6. 钓友集移除重复的 web-gap 封装，评论操作复用 Pro 按压反馈。浏览器专用的 favicon 和 Apple 触摸图标改由 static/web 分发。司机端删除重复的鸿蒙初始化，签收操作用 Pro 的 native-layout.gap 选择渲染端，删除没有相邻子项的按钮内间距，原生采用单侧间距。Pro 的窗口读取、滑块测量和主题偏好统一维护。

## 仍有差异或风险

| 范围 | 实际差异 | 后续判定 |
| --- | --- | --- |
| 共用底栏 | 微信视图层是否支持系统减少动态查询、原生端是否能读取系统偏好，取决于宿主。Vapor 离开页面与页内双面板的过渡能力不同。 | 分别测系统减少动态、快速反向、滚动后切页、取消和复位。不要用时长常量证明动画一致。 |
| 钓友集 | [讨论操作](../modules/supabase-mobile-fishing/src/components/discussion/DiscussionActions/index.vue)的容器查询仍只在 H5，其他端按可用宽度换行。微信和原生地图与浏览器的地图、访客搜索入口有区别。 | 保留通用按压和宿主定位授权。用长计数、窄卡片与大字检查图文是否挤压，按访客和登录状态分别核对搜索。 |
| 司机端 | 微信手机号按钮、鸿蒙隐私入口、[轨迹节点地图](../modules/supabase-mobile-tms-driver/src/components/business/waybill/WaybillTrajectoryPanel/index.vue)和外部导航流程有平台分支。 | 在真实小程序中再测签收弹层键盘收起、全程拖动、半程回退、取消、收车和一次提交。 |
| Workspace | 微信的资料编辑、字体与部分工具入口和 H5 不同。[人机验证控件](../packages/mobile-core/src/components/auth/MobileHumanCheck/index.vue)只在 H5 完成验证。如果站点开启该验证，非 H5 密码登录可能被阻断。 | 核对实际站点策略，采用平台支持且经服务端认可的认证流程。未关闭或绕过验证。 |

## 独立交付

[consumer.mjs](../scripts/consumer.mjs) 在 `modules/` 内优先读取主仓。本轮独立分支为 [review/trio-motion-20261226-g4ijok](https://gitee.com/art-si/supabase-mobile-pro/tree/review/trio-motion-20261226-g4ijok)，三套应用和平台管理的包清单和锁文件统一固定到 [ad93656](https://gitee.com/art-si/supabase-mobile-pro/commit/ad93656bcacb69ababbadfaded9bbcad5190d24a)，完整性取自该提交的远程归档。没有推送主分支或业务仓。生成的 _mobile-core 由工具维护。

钓友集本机入口 http://fishing.workspace.localhost:5173/ 由 Workspace 的本地预览生成快照。远程 master 与本机提交在核实时一致，旧的 84812f1 已含切页逻辑。浏览器已打开的页面不会自动替换内存中的旧脚本。切页以真实的中间位移和终点验收，切换选中颜色或底栏镜片移动都不能代替正文位移。

## 首轮核查记录（更新锁文件前）

2026-12-26 的本机证据位于 `artifacts/trio-audit-g76UpA/`，可打开其中的 `index.html`。这些文件是隔离构建与本地测试材料，不随发布包交付。主仓基点为 `aca47fa1`，包含当时的未提交修改。没有发布应用、升级锁文件、修改真实权限或调用正式业务接口。

- 扫描排除了生成目录和 vendor。共享层、钓友集、司机端、Workspace 分别有 150、88、32、15 个 Vue 文件。含 H5 条件编译的 Vue、TS 和 SCSS 文件分别为 137、62、14、15 个。计数包含正反向条件和复合表达式，不能当作故障数。
- 三个应用的本地主仓类型检查、H5 和微信快速构建通过。微信官方 wcsc 分别通过钓友集 126、司机端 98、Workspace 86 份 WXSS。司机端修复前后的编译结果在 `matrix/driver` 和 `postfix/driver`，以后一份微信包为准。对照可见新包的作用域查询、四种触摸事件和签收区域列宽。微信工具查询登录时返回未登录，未把样式校验算成开发者工具或手机手势实测。
- 公共层相关测试 100 项、新增微信滑块测试 4 项、钓友集相关测试 23 项通过。Workspace 的 10 个内置模块经过路由函数模拟。以上不涉及真机。
- 微信官方 wcc 编译了钓友集 161、司机端 107、Workspace 95 份 WXML。钓友集额外用项目默认压缩配置复测，主包为 1,841,814 B，低于项目自设的 1,843,200 B 预算 1,386 B。指定 esbuild 的快速构建为 1,847,974 B，超预算 4,774 B。未调高限额，正式构建使用默认配置。微信上传时的实际包体需另测。
- Chrome 159.0.8154.113 使用本地数据和触摸模拟。各应用首页分别检查 375 × 780、320 × 568、440 × 880 深色低动态、812 × 375 横屏低动态。12 组均无横向溢出，底栏按钮高 52 CSS 像素，中心命中。钓友集首屏是离线错误态。未据此判定所有列表、大字和键盘状态通过。
- 350 × 416 短屏触摸模拟点击 10 个底栏入口，验证可见标签、图标、中心命中、滚动、弹层关闭或子页返回。钓友集「我的」、司机端运单、Workspace 账号页的末项距底栏分别为 45.84、76.86、25.25 CSS 像素。三处返回时末项偏移均为 0。司机端继续触底加载后列表变长，回顶部以滚动位置为 0 判断。
- 司机签收 H5 在浅色、深色下均验证禁用、取消、点按弹窗和松手仅触发一次模拟提交。首轮半程释放 1.15 秒后进度仍为 49，另一次拖动等待超时。在最终构建上等弹层位置稳定并确认滑块中心可点击后复测，按住时读到 42 和 100，两种主题在首次复位检查时都回到 0。保留初次失败和复测日志。浏览器调度受机器负载影响，未据此推断真机帧率。
- 复查工作区已有的钓友集 Android Vapor 模拟器与 H5 离线首页样张。按 2.625 倍密度扣除上下各 63 个物理像素，比较 1080 × 2274 内容区。2,455,920 个像素中有 549,735 个不同，其中 352,101 个只差 1 级。可见差异包括右上角按钮边缘、搜索框、错误卡片阴影与底栏图标。该样张属于独立 QA 主机，不能推断正式 APK 或其余应用的差异比例。

### Vapor 资源核验

| 应用 | Android 视图字节码数 | 鸿蒙视图字节码数 | 两端 CSS 诊断数 |
| --- | ---: | ---: | ---: |
| 钓友集 | 170 | 172 | 0 |
| 司机端 | 113 | 115 | 0 |
| Workspace | 111 | 113 | 0 |

六份报告均为 HBuilderX 5.38、Vapor、bytecode，`deviceVerified` 均为 false。钓友集鸿蒙首次未找到 `uni-map-amap`，复用本机 QA 工程里的官方 1.5.1 插件，通过 `MOBILE_AMAP_PLUGIN_DIR` 指定目录后编译通过。使用离线占位地图配置，未联网验收地图。已在钓友集两端编译后的 JS 中复查评论与点赞分页分发，并在 Workspace 鸿蒙的 `assets/pages/tools/Query.js` 中复查目标路由、独立应用判断与失败提示。

微信手机运行、当前 APK 和 HAP 真机手势、软键盘、系统返回、定位权限、系统大字、低端机帧率及三端逐帧对比均未完成。发布前按[各端复测方法](../.agents/skills/uni-app-x-compatibility/references/targets.md)补齐。
