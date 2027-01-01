# 跨端样式检查

业务页优先使用 `packages/mobile-core/src` 中的标题栏、输入框、搜索、分段选择、登录、导航和弹层。尺寸和主题放在公共样式中。保留项目自己的颜色、文案和数据流。不要改应用构建时生成的 `_mobile-core`、`_wot` 或 `dist`。

## 以 H5 为基准复用登录入口

在同一份站点配置、逻辑宽度、主题和字号下先量 H5，再核对各端。按照 DCloud 的[蒸汽模式说明](https://doc.dcloud.net.cn/uni-app-x/app-vapor.html)和[样式隔离规则](https://doc.dcloud.net.cn/uni-app-x/css/common/style-isolation.html)，把尺寸、圆角和对齐写在公共组件自己的单类选择器上。避免依赖页面的后代选择器。只有绘制能力有差异时才在公共组件里分端实现，例如 H5 使用蒙版，Vapor 按同一图标路径上色，微信使用随包图片。

1. 在应用的 `mobile-x.json` 中把 `auth-icons` 加入 `sharedIcons`。页面使用 [MobileAuthProviders](../packages/mobile-core/src/components/auth/MobileAuthProviders/index.vue)，独立业务应用通过 [MobileHuaweiLogin](../packages/mobile-core/src/components/auth/MobileHuaweiLogin/index.vue) 复用同一组件。保留各自的回调、工作台跳转和业务准入。
2. 用 [loginProviderItems](../packages/mobile-core/src/utils/account/login/login-provider-items.ts) 将站点配置和可用性判断转换成展示列表。页面直接传递结果。可用性控制禁用状态，不能用它过滤展示列表。待开通项只用于展示，授权与账号绑定仍按服务端启用配置和应用实际支持范围执行。
3. 用华为、钉钉待开通，普通微信关闭，企业微信、飞书开启的样例复测。四个方框依次为华为、钉钉、企业微信、飞书，外框 44 × 44、圆角 12、图标 24 × 24，单位为逻辑像素。在短屏确认能触摸滚到末项，禁用项不会发起授权，返回后仍能滚动。按[尺寸复测方法](../.agents/skills/uni-app-x-compatibility/references/targets.md#尺寸复测)分别记录浏览器、微信、Android 和 HarmonyOS 的结果。

执行 `node --test scripts/tests/native-auth-visuals.test.mjs scripts/tests/huawei-login.test.mjs scripts/tests/mobile-x-assets.test.mjs` 检查渠道、图标、尺寸和禁用状态。实际设备截图和授权回跳单独验证。

## 五种预览输出与钓友集三端实测

在 Pro 根目录安装项目依赖，并安装工作台子仓锁定的依赖。预览脚本借用工作台的编译工具，使用单独的起步模板和离线数据。浏览器默认使用本机 Chrome。设置 `PLAYWRIGHT_CHANNEL` 可以改用本地已安装的其他 Chromium 渠道。

在 PowerShell 中设置本机路径。HBuilderX 需要安装 uni-app x 编译插件。微信的 wcsc 来自微信开发者工具。全量检查还需先按[钓友集三端渲染验收](../README.md#钓友集三端渲染验收)准备同一构建的离线 QA 包、H5 目录和两个本地模拟器地址。单独执行 `preview:controls` 可定位预览问题。

```powershell
$env:HBUILDERX_ROOT = 'D:\tools\HBuilderX'
$env:WEIXIN_WXSS_COMPILER = 'D:\tools\微信web开发者工具\resources\app.asar.unpacked\node_modules\wcc-exec\wcsc.exe'
pnpm check:cross-platform
```

| 目标 | 自动检查的内容 |
| --- | --- |
| H5、Vapor Web | 分别编译并打开页面。覆盖 320、375、440 像素宽的竖屏和 812 × 375 横屏。检查触控尺寸、导航居中、主题、搜索、长记录、弹窗、登录报错与返回。 |
| 微信小程序 | 编译 WXML 和 WXSS。配置了 `WEIXIN_WXSS_COMPILER` 时再用 wcsc 校验。未配置时输出跳过提示。 |
| 安卓、鸿蒙 | 用 HBuilderX 编译原生 Vapor 资源，检查编译器模式、字节码和原生样式诊断。无效选择器、样式警告和错误会令检查失败。 |
| 钓友集 H5、安卓与鸿蒙 | 运行 `check:render`，实际操作两台模拟器。每台比较 5 组页面和 4 组底栏手势画面，核验手势时序、折射提交与复位。另测每端 7 场横向切页。 |

每次运行在 `artifacts/controls` 生成独立项目，终端显示输出目录。浏览器截图和 `geometry.json` 在对应输出目录的同级 `evidence` 文件夹中。不会覆盖应用的 `docs`，也不会向业务项目添加测试路由。

以本轮 H5 为基准。预览中 Vapor Web 的搜索框、主按钮、底栏、登录表单和登录按钮都要匹配同尺寸 H5 的位置和大小。只有浏览器预览的几何检查允许 1 个 CSS 像素的舍入差异，另对比主按钮的字号、文字颜色、填充色、圆角以及登录标题字号。

钓友集原生截图的判定标准是逐像素零差异。使用相同主题和访客状态，按实际内容视口对齐，单独计算状态栏和安全区。任一通道相差 1 也会失败。报告保存在 `artifacts/render-check/run-*/index.html` 和同目录的 `report.json`。检查原图时将跨端差异、同一端返回首页的差异、手势复位的差异分开看。白屏、误跳转、缺帧、时序无效或缺少模拟器都不能通过。

正式验收以模拟器密度下的 H5 为唯一像素基准。浏览器向上取整得到能覆盖内容区的 CSS 视口，再按完整物理尺寸原样截取。第一组直接比较这张 H5 图和原生内容区。第二组将同一对原图用相同采样方法缩至逻辑尺寸再比。两组各有 10 张静态图和 8 张手势图，各自要求 18 项零差异。原图尺寸、时间戳、区域和缩放差异见 `physical/report.json`。

旧版独立 DPR 1 的 H5 会另行布局，其视口、文字和采样结果可能与高密度 H5 缩图不同。`report.json` 中的 `legacy.passed` 保留旧版判定，`coverage` 和 `results` 保留独立 DPR 1 的完整对照。只有这份独立对照的跨端像素数改作诊断，少图、时序异常、未复位等情况仍会令正式验收失败。

横向切页在 `tabTransitions` 中独立报告。两端各保留正向、反向、连续快切、跨栏返回、快速原路返回、进入及退出独立举报页 7 场的切换前、中、后三组图。每张图都须通过物理原图和同源缩放比对，并核对触摸回调、正文变化及 H5 滑动方向。快速原路返回区分动画中反向与入场前取消，同时验证首尾整页零差异。每场仅有一个中间采样点，不能据此证明整段动画逐帧一致。正式验收要求全部 14 场通过。

排查细边、文字或镜片时，先分别查看两组原图。逻辑像素对照的缩小滤波会混合相邻像素，`diagnostics.onlyResized` 只表示中心点颜色相同，不能据此删除差异。物理像素对照保留整张模拟器截图，页面最下方和最右侧的不足一个 CSS 像素的部分也参与比较。手势按事件和截图发起时间配对，两个渲染器实际呈现的帧可能不同。报告中的时间窗口不能当作显示时间戳。

需要单独复现时可运行以下命令。

```powershell
pnpm preview:controls h5
pnpm preview:controls mp-weixin
pnpm preview:controls app-android
pnpm preview:controls app-harmony
```

业务应用的原生构建报告在应用目录下的 `dist/uni-app-x/*-last-build.json`。其中 `cssDiagnostics` 列出问题位置和原因。也可以将报告中的 `log` 路径传给 `pnpm check:cross-platform`，只检查这些已有日志。使用已完成的构建日志，避免把旧报告当作这次修改的验证结果。

## 如何避免重复修四次

- 用公共字号和间距定义控件尺寸。横屏时检查标题、错误文字和输入框，避免使用随视口放大的 `rem` 定义最小字号。
- 把颜色、选中态和禁用态放到实际显示文字或图标的元素上。外层只传递主题变量。列表文字允许收缩和换行。先看 [DCloud 选择器兼容表](https://doc.dcloud.net.cn/uni-app-x/css/common/selector.html)，再决定是否需要特定平台规则。
- 使用自定义导航时，在 `MobileWorkspace` 上设置 `protect-weixin-capsule`。默认的 `MobileTopBar` 会读取保留空间。仅在页面已自行避让时使用 `capsule="none"`。
- 浏览器专有的装饰效果保留在 H5。给其他端提供实际背景、边框和圆角。已有原生间距的控件避免再加一份 `gap`。平台语法转换维护在 `scripts/mobile-runtime.mjs` 和 `scripts/mobile-weixin-view.mjs`。
- 原生 Wot 图标从依赖自带的字体和名称映射生成。升级 Wot 后检查字体加载、图标名称和弹窗关闭按钮。应用入口应调用 `useNativeIconFont()`，使用 `usePendingHome()` 的应用已调用。

## 设备验收

用微信开发者工具导入预览的 `dist/mp-weixin`。检查标题、胶囊、菜单和搜索框。用各自平台对应的运行基座或测试包打开安卓和鸿蒙原生资源。分别检查浅色与深色、输入和收起键盘、长文本、弹层遮罩及底栏安全区。记录设备、系统、渲染器、编译版本和截图。原生资源编译通过后，报告里的 `deviceVerified` 仍为 `false`。

独立预览用于定位公共组件问题。发布前仍需核对实际应用的页面、数据和权限。使用 H5 容器的 Android 安装包要单独检查 WebView。各子仓引入固定版本的 Pro 时，需要升级其依赖后再打包。
