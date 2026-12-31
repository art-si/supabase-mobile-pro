# 独立应用接入与升级

开发时请遵循[移动端源码目录与命名](mobile-source-layout.md)。文档列出了组件分类、页面私有模块、资源分发和构建检查的约定。

Pro 维护公共布局、控件、交互、主题变量、工具链和设计规则。业务端维护品牌、路由、文案、数据、接口和权限。不要把某个应用的密钥、包名或者整套皮肤移进公共库。已经有对应组件时，先组合现有组件，不为一次性页面新建通用抽象。

在 Pro 工作区打开 `modules/<应用>/src/pages` 时，文件由对应的 Git 子仓跟踪。例如司机端的入场资格、预约状态和申请操作由司机子仓维护。登录页使用 Pro 的 `MobileLogin`，由子仓核验司机身份并决定登录后的路由。外观设置页也采用这个分工：Pro 提供 `MobileAppearanceSettings`，子仓配置入口和返回位置。

跨应用复用的手写源码在 `packages/mobile-core/src` 维护，消费端通过 `@mobile-core` 引用。子仓内的 `src/_mobile-core` 由构建工具同步。业务验收随业务源码维护，使用真实账号从该应用配置的后端读取数据。仓库只保存验收步骤，不保存密码、令牌或个人业务记录。通用控件和纯逻辑单测可以使用隔离的输入值。

在 Pro 根目录运行 pnpm audit:live 前，设置 MOBILE_AUDIT_URL 为目标应用无凭据的页面地址，MOBILE_AUDIT_API_ORIGIN 为实际 Supabase 项目地址，MOBILE_AUDIT_READ_PATH 为该页面业务列表或详情的准确 API 路径。分发多个操作的只读 RPC 或 Edge Function 另设 MOBILE_AUDIT_READ_ACTION，选择该页面的读取操作。默认打开临时 Chrome 供手动登录；设置 MOBILE_AUDIT_CDP 可连接本机已授权的调试端口并监听唯一匹配页面。请在该页完成身份验证并打开目标业务。命令区分读取成功、拒绝和未观察到目标读取。

## 从零建项目

从 Pro 检出执行下面的命令，把示例 SHA 替换成已发布的 **40 位提交**。当前线上分发是 Gitee 源码包，通过 pnpm 安装，并不要求发布到公共 npm registry。

```sh
node scripts/mobile-cli.mjs init ../my-mobile-app --pro https://gitee.com/art-si/supabase-mobile-pro/repository/archive/<SHA>.tar.gz
cd ../my-mobile-app
pnpm install
pnpm exec mobile-pro design
pnpm dev:h5
```

目录必须不存在；模板没有环境变量、远端账号或真机配置。微信导入前填自己的 AppID，原生端按各自的签名和权限配置。将首次安装生成的 pnpm 锁文件提交，CI 使用 `pnpm install --frozen-lockfile`。模板包含一个不调用网络的页面，可先核对公共工作区、可访问操作和加载状态。

## 已有应用迁移

使用提供 `check-scaffold` 的固定 Pro 版本后，在应用根目录执行 `pnpm exec mobile-pro check-scaffold`，即可校验 Pro 安装源、Vapor 配置、主包和分包页面的唯一性及源码路径。需要检查应用自己的包名、依赖白名单、目录字段或业务权限时，子仓的检查脚本可从 `supabase-mobile-pro/scripts/mobile-scaffold.mjs` 导入 `checkMobileScaffold(root)`，再用返回的 `pkg`、`recipe` 和 `pages` 完成本地断言。

子仓检查脚本通过 `loadMobilePro(root)` 读取与编译器相同的 Pro，再调用 `checkMobileScaffold(root, { bundleName, dependencies })`。包名和依赖白名单由子仓提供。旧版安装包尚未包含这个方法及新的公共表单。独立验收时安装包含这些能力的 Pro 归档，联调可以通过 `MOBILE_PRO_ROOT` 指向本地 Pro。

1. 对照 Pro 的 README 中列出的公共能力，盘点本地样式和组件。先迁移同语义同交互的部分，保留业务规则和品牌差异。
2. 发布并验证指定 Pro 提交；在业务仓更新 `supabase-mobile-pro` 安装源和锁文件。首次验收必须独立检出，不设置 `MOBILE_PRO_ROOT`，以免本地源码遮盖分发缺件。联调再使用该变量或 Pro 的 `modules/`；CLI 的 `design` 始终跟随提供命令的包版本。
3. 执行 `pnpm typecheck`、项目已有单测、`pnpm build:h5` 和 `pnpm build:mp-weixin`。H5 默认目录以各应用的 `build:h5` 为准（当前起步模板使用 `docs/`，但不是所有仓都如此）。临时验收必须设置 `UNI_OUTPUT_DIR` 指向独立目录，避免覆盖业务文档或发布文件。主仓可用 `pnpm build:h5 <应用> --outDir <目录>`。批量时用各应用内互不重叠的相对目录（如 `dist/qa-h5`），不要共用绝对路径。Android 与鸿蒙分别导出 Vapor 资源并进行真机验收。
4. Fishing 首验重点：加载/登录、表单/确认弹层、深浅色与大字、跨标签切换账号与迟到响应。设计入口验证可用后，在同次变更把 Fishing AGENTS.md 改为公共入口并删除旧 Skills 副本。司机端、货主端与 SMIS 随后分别更新，不用一次升级掩盖回归。

## Android 和鸿蒙原生构建

Pro 提供 H5、微信和类型检查共用的 npm 工具链。DCloud Vue 3 稳定版的 `uni-app` 和 `vite-plugin-uni` 分别固定 `@dcloudio/types`、Vite 的版本。升级时同时核对这两组 peer 依赖。Vite 5.2 的样式编译使用 Sass 1.x 的 `render`，当前 `vue-tsc` 和 Vapor 源码转换使用 TypeScript 6.x 的 JavaScript 编译器 API。

Fishing 的 iOS 同样使用 Vapor，在 Fishing 目录运行 `pnpm build:x:app-ios` 导出原生资源。签名 IPA 和真机验收分别在对应的 iOS 打包环境与设备上完成。Note 在自己的仓库管理原生依赖。

Android 与鸿蒙默认使用 uni-app x Vapor。配置 `HBUILDERX_ROOT` 并安装匹配的编译插件。主仓命令每次指定一个应用别名，独立应用使用自己锁定的 Pro。

| 目标 | 主仓示例 | 消费应用 | 原生资源回执 |
| --- | --- | --- | --- |
| Android | `pnpm build:native:android fishing` | `pnpm build:native:android` | `dist/uni-app-x/app-android-last-build.json` |
| 鸿蒙 | `pnpm build:native:harmony fishing` | `pnpm build:native:harmony` | `dist/uni-app-x/app-harmony-last-build.json` |

主仓复用应用的 `build:x:app-android` 和 `build:x:app-harmony`。迁移已有应用时，在 `mobile-x.json` 声明相应目标，把两套命令分别指向 `mobile-pro x build app-android` 和 `mobile-pro x build app-harmony`。缺少目标或编译失败时直接报错，禁止回退到 H5 或复用上轮回执。

成功后核对本轮回执的 `compiler.mode` 为 `Vapor`、`views.target` 为 `bytecode`。使用对应 SDK 将 `directory` 中的资源和插件装入应用自己的原生宿主，分别核验 APK、HAP 的包名、签名和字节码。导出命令不安装应用。以同一场景的 H5 为基准，分别在两端真机核对页面、卡片、按钮、玻璃材质及动画。

除时光记事 Note 外，Android 和鸿蒙统一使用 uni-app x Vapor。主仓和消费仓的 `build:native:android`、`build:native:harmony` 均导出原生资源。消费仓的 `build:android` 和 `build:harmony` 为对应的快捷命令。主仓 `android:sync <应用>` 生成 Android Studio 原生调试工程，`build:android <应用>` 进一步组装调试 APK。`build:harmony <应用>` 导出供 DevEco 构建的资源。编译或宿主校验失败时终止。H5、微信及 iOS 沿用各自流程。

每次验收都要记录应用标识、目标平台、编译器、原生插件和实际运行的版本。旧 WebView 安装包仅作为历史记录。禁止把 H5 预览、资源导出或调试包生成当成设备验收。模拟器结果和真机结果分开记录。

### Android Studio 调试工程

主仓使用与 HBuilderX 编译器匹配的 Android uni-app x Vapor 离线 SDK。设置 `UNI_APP_X_ANDROID_SDK` 指向包含 `SDK/libs`、`plugins`、`xvnativeproject` 的根目录。设置 `JAVA_HOME` 和 `ANDROID_HOME`，使用 SDK 配套 Gradle 或指定 `GRADLE_HOME`。主仓开发依赖包含 `adm-zip`，用于处理 Android SDK 资源和核对 APK。

每个应用通过自身 `mobile-x.json` 的 `androidDebug` 指定 `bundle`、可选的 `icon`、`authScheme` 和 `location`。图标为本应用仓库内的 PNG。调试导出缺少 AppID 时，打包脚本根据本应用包名生成独立本地标识，并在回执中记录 `localId: true`。这些调试标识不能用于发布。正式签名、正式 AppID 和应用市场提交需要单独配置并核验。

钓友集的 Android 地图需要与包名和调试证书匹配的 `AMAP_ANDROID_API_KEY` 及 `AMAP_ANDROID_SDK_JAR`，后者指向 `com.amap.api:3dmap-location-search:11.2.100_loc11.2.100_sea9.8.1` 合包。脚本在本机校验摘要、提取 ARM64 原生库与地图资源。请勿将密钥、签名、生成工程或原始构建日志提交至仓库。

工作台若使用定制清单，执行 `pnpm build:workspace android workspace-plan.json`。指定离线 SDK 后可打开本次输出中的 `host` 工程继续组装。直接运行 `pnpm build:android workspace` 会从默认工作台重新编译。鸿蒙用 `pnpm build:workspace harmony workspace-plan.json`。核对 `queries` 和 `unbundledClients` 后再验收原生查询、外部跳转及返回。

## 公共技能与审查流程

技能源文件只在 Pro 的 `.agents/skills` 维护，来源和固定提交记录在 `skills-lock.json`。业务仓的 `.agents/skills` 是指向已安装 Pro 包的目录链接（Windows 使用 junction），不是复制目录；`pnpm install` 的 `postinstall: mobile-pro design --link` 创建或更新入口。普通本地技能目录会报错保留，不能在安装时被覆盖。首次迁移先备份、核对宿主业务约束，再删除已经迁入 Pro 的副本，并将该目录加入 `.gitignore`、移除旧的副本锁文件。CI 禁用安装脚本时，可显式执行 `pnpm exec mobile-pro design --link`。

| 工作 | 使用技能 | 重点 |
| --- | --- | --- |
| 工程实现 | `mobile-platform`、`project-code-quality`、`ponytail`、`uniapp` | 公共归属、跨端 API、Wot 版本、Vapor 编译约束和最小实现 |
| 设计 | `apple-design`、`impeccable`、`professional-ui-quality` | 内容层级、字号、触控目标、主题和平台惯例 |
| 数据边界验收 | `break-ui` | 中文长文本、空/单条/分页、缺图、大数、加载和失败状态 |
| 手机体验验收 | `mobile-native` | 触控反馈、键盘、滚动、安全区、视口与真实设备 |

先读 Pro 适配入口，再按需读原作者参考。浏览器规则仅用于 H5/WebView；小程序、uni-app x/Vapor 使用目标平台支持的能力。数据夹具留在测试/开发工具中，不进入生产流程，不冒充真实接口验收。已授权修复继续执行，不重复等待技能原文里的二次授权。

消费仓升级 Pro pin 和锁文件后才能获得新技能；安装依赖关系本身不会自动继承技能。当前范围为 Fishing、司机端、货主端和 SMIS，Note 不纳入。新增技能在重新发现技能后的下一轮任务可用；这不代表已经运行了每个业务页面的全面 UI 验收。

## Android 和鸿蒙原生高德地图

在业务仓的 `mobile-x.json` 用 `"nativeMap": { "app-android": "amap", "app-harmony": "amap" }` 选择两端高德。只接入一端时只配置相应平台。把从 DCloud 插件市场导入的官方 `uni-map-amap` 1.5.1 保存在本机共享目录，构建时用 `MOBILE_AMAP_PLUGIN_DIR` 指向其包含 `package.json` 的目录。插件仍可由 Pro 的共享插件目录提供。

Android 构建从进程环境读取 `AMAP_ANDROID_API_KEY`，只在导出工程的 `uni_modules/uni-map-amap/utssdk/app-android/AndroidManifest.xml` 写入 `com.amap.api.v2.apikey`。离线宿主必须合并该元数据，按插件配置装配 SDK、地图资源和目标架构的原生库。构建缺少 Key 会停止。请按应用包名和实际安装证书的 SHA-1 分别核对调试与发布配置，避免将调试签名用于上架。发布前验证最终 APK 清单、签名、真机底图、搜索和点选。SDK Key 随 APK 分发，切勿在这里使用服务端密钥。

用 `AMAP_HARMONY_API_KEY` 传入高德鸿蒙 SDK Key，须匹配实际安装包的包名与签名。构建将它写入生成项目的 `harmony-configs/entry/src/main/module.json5` 中的 `AMAP_API_KEY`，保留已有权限与其他元数据。不设置该变量时，构建读取已经配置在宿主本地文件中的 `AMAP_API_KEY`。Key 保存在本机私有配置。鸿蒙高德构建找不到插件或 Key 时会报告缺项。

## 高德 Web 服务（仅后端）

`packages/mobile-server/amap.ts` 是逆地理编码、周边与关键词 POI 的唯一实现，运行在 Node/Deno 服务端。业务应用通过 `createAmapWebService({ apiKey })` 注入本应用已获授权的 Web 服务 Key；不要共用 Key、提交凭证、将变量改成 `VITE_` 前缀，或从 `src`、`@mobile-core` 等客户端入口导入。鸿蒙 SDK Key 和 Web 服务 Key 不互换。Node 开发服务器可通过 `loadMobilePro(appRoot)` 返回的 `loadMobileAmapWebService()` 加载固定 Pro 包（主仓联调使用父仓源码）。

Supabase Edge 应用在其项目根运行 `node node_modules/supabase-mobile-pro/scripts/prepare-amap-edge.mjs`。以 Pro 子仓开发时可运行 `node ../../scripts/prepare-amap-edge.mjs`，使用父仓的当前源码。脚本把固定包中的同一文件准备到 `supabase/functions/_shared/mobile-pro/amap.ts`；应用忽略这个生成文件，入口按普通相对路径导入，不把 `node_modules` 或私有仓库地址交给 Deno 运行时。每次函数验收/发布先刷新生成文件，再在本地运行 `deno check` 并验证打包；不手改或提交生成文件。

Pro 仅管理 API 调用边界、超时和数据响应校验。应用自行维护许可、服务器密钥、坐标来源、位置授权、目标项目、类别筛选、限流、来源标识和真实数据验收。公用的是代码，不是凭证、数据或共享代理。


## 可选目录主题：公共配色与最近浏览

与其他消费端相同，在应用 App.vue 中从 `@mobile-core/styles` 导入 Sass 模块；不复制 Pro 文件。顶部加入 `@use '@mobile-core/styles/directory.scss' as directory;`，在 `workspace.apply()` 之后调用 `@include directory.apply();`。仅在选择采用这套样式的 MobileWorkspace 的 `container-class` 上增加 `mobile-directory`，其他应用默认不变。

- 历史/选择列表：容器 `mobile-directory-history`，每行 MobileAction 使用 `mobile-directory-row`，图标容器、主文案、辅助信息和行尾分别用 `mobile-directory-row__icon`、`__title`、`__meta`、`__end`。可选清空动作用 `mobile-directory-clear`；确认、空态及数据归宿主。
- 历史图标应继承对应行的语义色，不独立建立另一套色板。字段字号复用 `--mobile-type-*`；间距 `--mobile-directory-space-1…6` 依次为 4、8、12、16、20、24px。选中色、紧急色和对应前景分别由 `--mobile-directory-accent-fill/on-accent`、`--mobile-directory-danger-fill/on-danger` 定义。自动网页深色和显式 `mobile-directory--dark` 使用相同对比色。

子仓在主仓中运行时自动解析父仓；独立检出或发布前仍须更新已发布的 Pro 依赖与锁文件。主题只负责呈现，不包含业务分类、定位权限、存储或数据源。

## H5 与 Vapor 的字体和图标

使用 Pro 默认 H5 字体的应用在 `mobile-x.json` 设置 `"nativeTypography": "tms-sc"`。Android 和鸿蒙从同一份 TMS Sans SC 网页字体生成的九个固定字重中选取对应字形。新项目模板已启用。钓友集的 H5 使用系统字体栈，保留 `noto-sc`，Android 使用系统字体，鸿蒙加载 Pro SC。时光记事 Note 维持原配置。字库外的字符和表情可能由系统字体补齐。

在应用启动入口调用一次 `useNativeIconFont()`。使用 `usePendingHome()` 的入口已经调用。H5 和两端原生包使用相同的 Mobile Pro Icons 和 Wot 图标文件。业务页面复用组件，避免用另一种图标加线条拼出清除、密码显隐等标记。原生文字的字号和字重应写在文字节点上。

如果同一组文字共用字号和颜色，可在组件的 scoped 样式里写 `.legend, .legend text { font-size: var(--mobile-type-caption); color: var(--mobile-workspace-muted); }`。Pro 会把静态后代选择器转到实际文字节点。布局属性只放在外层。跨插槽、动态类和同组不同色的文字需各自声明。图标通过 `MobileIcon` 的 `tone` 或 `color` 指定颜色，保留其图标字体。

Pro 的 Android 宿主打包时会校验 APK 内的字体。已有的调试 APK 和 HAP 也可在 Pro 主仓运行 `node scripts/check-native-fonts.mjs <应用目录> <安装包路径> <原生应用的DCloud标识>`。命令会比对该应用运行目录中每个本地字体与 Pro 源文件的摘要，返回安装包摘要和字体清单。安装包签名、设备版本和实际绘制结果需要分开核对。

原生导出会检查已启用配置的字体注册代码和资源。字库、字重或 Wot 版本调整后，在 Pro 主仓运行 `node scripts/build-tms-sc-fonts.mjs --check` 和 `node --test scripts/tests/icon-font-parity.test.mjs scripts/tests/mobile-x.test.mjs scripts/tests/mobile-x-assets.test.mjs`。如需更新字体，请先按 [字体说明](../packages/mobile-core/assets/fonts/README.md) 重新生成。

在已授权的 H5 页面用浏览器开发工具检查底栏文字实际绘制的字体，再在原生端使用相同主题、文字缩放和逻辑宽度检查字形、基线、折行、截断、按压与切页过程。分别记录浏览器和设备上实际检查过的状态。

原生底栏像素对照所用的四个标签、目标路由、包名和构建输入由消费仓的 scripts/render-review.json 提供。运行 pnpm prepare:render 时若多个应用提供该配置，用 MOBILE_RENDER_CONFIG 指向本次要核对的配置文件。

## 公共字号和间距

- 新项目在全局样式引入 `@mobile-core/styles/typography.scss` 并调用 `typography.apply()`；旧项目按页面验收后接入，避免改动已上线的视觉。
- 标题、正文、输入、按钮和注释分别走 `--mobile-type-title/body/input/action/caption`；同类控件同字号，不在业务页用视口或 `rpx` 放大字号。微信保留系统字体设置，H5 保留浏览器缩放。
- 公共间距用 `--mobile-space-1/2/3/4/5/6/8`（4/8/12/16/20/24/32px）。搜索复用 `MobileSearch`，默认输入即查，右侧只保留清除图标（有关键词时）；不再给关键词另设「查询／搜索」文字按钮。本地列表直接根据 `v-model` 过滤；远程列表使用 `@search` 接收防抖后的关键词（默认 350ms，清空立即触发），复用最新请求校验，翻页只使用当前已生效的关键词。不要另外用 `@submit` 或 `@clear` 重复调用同一查询。

## 悬浮底栏与弹层手势

新应用由起步模板统一启用液态玻璃，`mobile-pro init` 根据项目目录名生成独立存储键。已有应用升级固定 Pro 依赖后，在 `main.ts` 使用 `installMobilePlugins(app, { glassStorage: 'my-app.display.v1' })`，已有外观设置应复用原键。沿用 `workspace.apply` 和 `MobileWorkspace`，无需单独引入样式。详见[控件映射及验收](../.agents/skills/mobile-liquid-glass/references/pro-controls.md)。

工作台、钓友集和业务子应用用 `MobileAppearanceSettings` 共享整页外观，包括显示模式、暗色背景、主题色、配色风格、底栏、选项卡动画、液态玻璃、前缀图标、字体和字号。页面把 `theme.preset` 传给 `MobileWorkspace` 的 `workbench-preset`，并把 `theme.selectPreset` 传给设置组件。不同应用的预设名称可能不同，用亮色下的六位色值识别预设，暗色预览可另外提供 `seed`。另一应用没有对应预设时显示选中色值。重置配色清除自定义色和配色风格，恢复系统字号只重置字号，恢复默认显示选项保留显示模式和选中的预设。

通过 `installMobilePlugins` 接入的应用把访客外观与个人外观分开。登录后用 Supabase 项目地址和用户 ID 标识本机缓存和待同步修改。新账号从默认值开始，不导入旧设备的公共偏好。独立应用通过 `useBusinessAppearance` 或 `connectAppearanceAccount` 绑定会话，回到前台时调用 `refreshAppearance`。同一项目和账号共享移动端外观，Web 界面工作室独立保存布局和主题。时光记事保留自己的外观。

工作台从平台参数 `mobile.workspace_icons` 读取移动端入口图片。每个 `items` 元素只使用 `code` 和 HTTPS `iconUrl`。只有已授权目录和已有快捷入口可以使用这些图片。缺失配置时使用目录或本地图片，图片加载失败时继续走原有回退逻辑。

同源 H5 只响应当前身份的存储事件。本地预览的 `workspace.localhost` 和子域按端口共享访客外观 Cookie。打包时设置 `VITE_MOBILE_WORKSPACE_ORIGIN` 为工作台来源，保留 `enableManagedWorkspaceAppearance()` 或 `useBusinessAppearance()`。只有同一工作台会话的内嵌应用可在校验窗口和来源后共享外观。独立登录页保留返回通道，自行读取账号偏好。直接跳转不在地址中传递个人外观。

### 底栏切页

Pro 底栏默认按可见入口顺序滑动。点右侧入口，新内容从右侧进入，点左侧则相反。跳过多个入口仍然只滑一屏。底栏固定在原位，重复点按当前页、打开助手等 `action` 操作不会启动切页。外观里已保存的「淡入」和工作台传入的选择继续生效，重置显示选项后恢复「滑动」。切页独立于玻璃强度与悬浮、固定样式，无需为每个应用加开关。

新建底栏页时，沿用 `MobileWorkspace`，从 Starter 的两栏示例开始。用 `useTabPanels` 统一控制同页正文的可见性和位移，底栏及固定操作放入 `#overlay`。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useTabPanels } from '@mobile-core/native-motion'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'
import MobileBottomNav from '@mobile-core/components/MobileBottomNav.vue'

const tabs = [
  { key: 'home', label: '工作台', icon: 'home' },
  { key: 'mine', label: '我的', icon: 'user' }
]
const active = ref('home')
const panels = useTabPanels(() => active.value, tabs.map(item => item.key), { header: true })
</script>

<template>
  <MobileWorkspace container-class="mobile-page" scroll-body-id="home-body" reserve-bottom-nav>
    <view class="mobile-tab-body" role="main" style="position: relative">
      <view v-if="panels.home.visible" :style="panels.home.style" :aria-hidden="panels.home.leaving">
        <slot name="home" />
      </view>
      <view v-if="panels.mine.visible" :style="panels.mine.style" :aria-hidden="panels.mine.leaving">
        <slot name="mine" />
      </view>
    </view>
    <template #overlay>
      <MobileBottomNav :items="tabs" :active="active" in-place liquid @navigate="active = $event" />
    </template>
  </MobileWorkspace>
</template>
```

微信和 Vapor 同页切换时，新旧面板同步滑动一屏或交叉淡入。离开的面板不参与布局和触摸，动画结束、切换被打断或页面隐藏时释放。若共用页面滚动并在切换时恢复各自位置，第三个参数传入 `{ scroll: key => positions[key] ?? 0 }`，用切换前已记录的滚动高度对齐旧面板。

Vapor 同页切换设置 `header: true` 后，普通顶栏会用切换前的文字、标记和菜单图标随旧正文退出。标题有自定义布局时，可以用 `#departing-title="{ title }"` 显示同样的只读内容。这里不绑定交互，也不重复注册返回处理。面板外层有水平内边距时，请让相对定位的容器允许内容在横移时越过内边距。

独立路由只对目标页绑定 `useSceneMotion(() => 'mine', { header: true })`，其中 `mine` 是目标底栏的 `key`。同页和独立路由均可传 `header: true`，让面板外的 `MobileTopBar` 和正文同步入场。面板内的顶栏已经跟随面板，无需再开启。业务层继续处理权限、导航和数据。自定义导航调用前用 `tabNavigationFailed(key)` 获取本次失败回调，在最后一次路由尝试失败时调用，避免下次打开误播。

支持 View Transition 的 H5 只为离开的页面保留转场快照，进入的页面可立即操作。旧 WebView 直接移动正文。验收时要在首次更新前快速点按“首页 → 我的 → 首页”，在动画中反向切换、触摸新页面、立即下拉刷新，并检查减少动态效果、关闭玻璃和跨标签跳转。

在 Pro 根目录将 `MOBILE_RENDER_H5` 指向钓友集离线 H5 构建目录，运行 `node scripts/audit-tab-transition.mjs fishing` 检查快速切换和举报入口往返。将 `TMS_AUDIT_BUILD` 指向带离线夹具配置的司机端 H5 构建目录，以 `driver` 参数检查司机端。以 `appearance` 参数运行钓友集访客外观流程，检查明暗切换、颜色输入与拖动、取消、保存后刷新及分项重置。省略参数会在同一个浏览器进程内按顺序运行三项检查。报告和截图按次写入 `artifacts/tab-transition/`。

`node --test scripts/tests/appearance-interaction.test.mjs scripts/tests/tab-transition.test.mjs` 验证组件分支和切页逻辑。组件测试模拟微信和 Vapor 的宿主回调，H5 外观脚本用缩小视口模拟键盘遮挡。实际渲染、系统输入法、返回手势和窗口避让仍需在对应平台验收。

### 选择与阅读

公用 `MobileSelect` 在选项就绪后定位当前选择，用户开始搜索或滑动后停止自动定位。目录、下拉选择和树形选择共用 `searchTerms`，空格分隔的词可以分别匹配组名、标题或别名。只在业务已授权的集合内搜索。空结果使用 `MobileEmptyState`，弹层与嵌入区使用 `density="compact"`，已有品牌插图保留 `#illustration`。

公用字号控制用 `MobileGlassSlider` 拖动预览，松手后写入偏好，取消手势回到原值。新页面使用 `--mobile-type-*` 字号变量。长文复用 `MobileDocument` 的摘要和编号章节，避免将整篇文字放入实时模糊层。

### 底栏镜片

使用 `installMobilePlugins(app, { glassStorage })` 和 `MobileBottomNav liquid` 接入 Pro 的 `travel` 镜片。Android 和鸿蒙 Vapor 默认打包原生玻璃。鸿蒙自动注册镜片、背景和字号，保留应用自己的请求和上传实现。需要自定义渲染的宿主可在 `mobile-x.json` 设置 `"nativeGlass": false` 并避免在应用入口显式安装原生视觉服务。

`travel` 使用 [GlassTabBar 的运动模型](https://github.com/bilalgursen/liquid-glass/blob/2107a389cc0afecacc98e94c3ebb935123eea4d9/src/components/liquid-glass/glass-tab-bar-motion.ts)。镜片在按压和移动时放大，停下后恢复选中色。按钮热区保持不变，标记为 `action` 的入口只接受点按或键盘激活。鸿蒙由 `mobile-pro-harmony` 在 TaskPool 中计算镜片，微信沿用静态选中样式。移动端复用 Pro 的弹簧、滤镜和原生插件，无需安装 React 依赖。

普通阅读卡片可在 `mobile-x.json` 设置 `"nativePanelClass": "panel"`，类名与 `workspace.glass-panels` 的面板选择器对应，省略开头的点。构建安卓和鸿蒙时，Pro 为使用 `script setup` 的静态 `view` 和 `MobileAction variant="card"` 添加不拦截触摸的背景光。已有光效、循环列表和标记 `data-glass-skip` 的面板保留原有材质。H5 继续使用主题里的卡片选择器。

页面背景由 `MobileWorkspaceWash` 按可用区域的物理像素计算渐变，复用同一套主题和光源参数。高密度位图最多包含 4,194,304 个像素。超过上限、原生插件不可用或窗口尺寸无法确认时，组件保留逻辑像素或画布渐变路径。修改 Android 插件或鸿蒙 C++ 模块后需要重新构建原生包。

Pro 在 Android 构建时引入 `mobile-pro-glass` UTS 插件。新增或升级此插件后须重建原生安装包。Android 13 及以上使用 AGSL 在底栏图层内折射图标与文字。H5 在开启玻璃且设备支持时按需加载上游 MIT 授权的 WebGL2 引擎，为单行分类、底栏和主操作绘制镜片。分类与底栏只重绘自身文字和图标。浏览器不支持时使用 CSS，底栏在可用时使用 SVG 位移。H5 尊重减少透明度、减少动态效果和高对比度偏好。「体验液态玻璃组件」只在 Pro 工作台（Workspace）的外观设置中提供。业务应用复用显示模式、主题和玻璃开关。参考[官方组件与 Pro 接口对照](../.agents/skills/mobile-liquid-glass/references/kit.md)。详见[公共控件与验收](../.agents/skills/mobile-liquid-glass/references/pro-controls.md)。

横向拖动预览目标，松手后提交一次切换。普通底部弹层的标题区可以下拉，短拉回弹，长拉或快速下拉关闭。正文保留滚动，输入法占用视口时、忙碌状态、锚定菜单和全屏面板不启用下拉。验收时覆盖中途改向、拖到边界、系统取消、标题标签点击和关闭后列表继续滚动。

Android Vapor 中，已放在 `MobileWorkspace` 的 `#overlay` 插槽里的常用面板，可以为 `MobileBottomSheet` 开启 `native-hosted`。让组件随页面常驻，用 `v-model` 控制开合，避免跨页返回时动态插入固定层失败。正文在关闭后卸载。列表项通过页面传入目标数据，不要给每个列表项都创建常驻容器。滚动内容内部的普通面板沿用默认挂载方式。

## 发布验收

- `pnpm test:platform`：无需安装业务端，检查独立/混合版本 CLI、创建模板、生成目录归属及重复同步。
- `pnpm test:starter`：打包本地 Pro，模拟新项目真实安装，跑类型检查、H5、微信构建并检查产物。需要网络和 Node/pnpm；不发布、不使用业务账号。可用 `--pack-only` 仅验证打包、解包、模板和同步。
- 本地打包验收不能代替真实 Gitee 归档安装，也不能代替真机验收。公共 UI 交付另看 320/375/440、横屏、宽屏、深色、大字、键盘/焦点、减少动效和错误恢复。误回滚时只恢复业务仓包 pin 与对应锁文件。
