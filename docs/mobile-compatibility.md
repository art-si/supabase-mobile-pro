# 跨端样式检查

业务页优先使用 `packages/mobile-core/src` 中的标题栏、输入框、搜索、分段选择、登录、导航和弹层。尺寸和主题放在公共样式中。保留项目自己的颜色、文案和数据流。不要改应用构建时生成的 `_mobile-core`、`_wot` 或 `dist`。

## 一次检查五种输出

在 Pro 根目录安装项目依赖，并安装工作台子仓锁定的依赖。预览脚本借用工作台的编译工具，使用单独的起步模板和离线数据。浏览器默认使用本机 Chrome。设置 `PLAYWRIGHT_CHANNEL` 可以改用本地已安装的其他 Chromium 渠道。

在 PowerShell 中设置本机路径。HBuilderX 需要安装 uni-app x 编译插件。微信的 wcsc 来自微信开发者工具。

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

每次运行在 `artifacts/controls` 生成独立项目，终端显示输出目录。浏览器截图和 `geometry.json` 在对应输出目录的同级 `evidence` 文件夹中。不会覆盖应用的 `docs`，也不会向业务项目添加测试路由。

以本轮 H5 为基准。Vapor Web 的搜索框、主按钮、底栏、登录表单和登录按钮都要匹配同尺寸 H5 的位置和大小。检查允许 1 个 CSS 像素的舍入差异，并对比两个主按钮的字号、文字颜色、填充色、圆角以及登录标题字号。微信和原生 App 还要核对实际截图。先让两边使用相同主题和业务状态，按相同内容宽度对齐，单独计算状态栏、胶囊和安全区。遇到白屏、跳转到登录、测试数据报错或缺少截图，保留为待验收。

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
