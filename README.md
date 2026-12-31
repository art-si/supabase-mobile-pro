# Supabase Mobile Pro

**简体中文** · [English](README.en.md)　|　[工作台](https://art-si.github.io/supabase-mobile-pro/) · [组件体验](https://art-si.github.io/supabase-mobile-pro/demo/) · [部署记录](https://github.com/art-si/supabase-mobile-pro/actions/workflows/pages.yml) · [Gitee](https://gitee.com/art-si/supabase-mobile-pro) · [GitHub](https://github.com/art-si/supabase-mobile-pro)

[![uni-app](https://img.shields.io/badge/uni--app-Vue_3-27845f)](https://uniapp.dcloud.net.cn/)
[![Vapor](https://img.shields.io/badge/uni--app_x-Vapor-5746bb)](templates/starter/mobile-x.json)
[![Wot UI](https://img.shields.io/badge/Wot_UI-2-1668bf)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6)](package.json)
[![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-H5-24292f?logo=github)](.github/workflows/pages.yml)

用 **uni-app、Vue 3、TypeScript 和 Wot UI** 开发跨端业务应用。你可以从一个独立模板起步，也可以把已有应用接入同一套登录、导航、表单和主题组件。配套移动工作台通过 Supabase 读取应用目录，按当前账号的权限展示入口。

标准 uni-app 构建用于 H5 和微信小程序。除时光记事 Note 外，Android 和鸿蒙使用 **uni-app x 蒸汽模式（Vapor）**，通过独立构建命令和 HBuilderX 工具链导出。

## 钓友集三端渲染验收

完整的 `pnpm check:cross-platform` 在预览构建和样式检查后运行 `pnpm check:render`。直接给 `scripts/check-mobile-css.mjs` 传编译日志时仅检查日志。原生采集只接受明确指定的本地模拟器，不自动安装应用、同意隐私条款或授予权限。

1. 安装钓友集依赖，配置 `HBUILDERX_ROOT` 和 `MOBILE_AMAP_PLUGIN_DIR`，运行 `pnpm prepare:render`。它在 `artifacts/render-check/build-*` 生成独立的访客 H5 和两份 Vapor 构建。将输出中的 `MOBILE_RENDER_H5` 路径设为同名环境变量。
2. 用与编译器匹配的 SDK 将本次产物装入禁用网络的独立 QA 宿主。Android 使用 `local.review.vapor.fishingqa`，包含 `uni-canvas-dom2` 与 `uni-canvas-component`。HarmonyOS 使用 `com.diaoyouji.fishing.renderqa`。启动后停在浅色、默认字号的「钓友圈」访客页。检查包名和前台状态无法证明宿主内的代码版本，换版本时需重新打包。
3. 确保 Chrome、`adb` 和 `hdc` 可用。设置 `MOBILE_RENDER_ANDROID`（如 `emulator-5580`）、`MOBILE_RENDER_HARMONY`（如 `127.0.0.1:5555`）和 `MOBILE_RENDER_HARMONY_DPI`（该模拟器实际逻辑密度，如 560）。运行 `pnpm check:render`。若内存不足，使用 `pnpm check:render --sequential` 先测鸿蒙，收到提示后关闭鸿蒙并启动安卓，按提示在本轮目录创建 `android.ready` 空文件。加 `--android-first` 可先测安卓，再按提示创建 `harmony.ready`。交接默认等待 10 分钟，冷启动较慢时可设置 `MOBILE_RENDER_HANDOFF_MINUTES` 为 1 至 60 的整数。它只影响模拟器交接，不改变动画采样和判定时限。若第二台启动失败，用同名的 `.failed` 文件代替 `.ready`，保留第一台的采集结果并将本轮标记为失败。

也可以用 `--sequential --android-first` 先测安卓，再按提示创建 `harmony.ready`。两个参数同样适用于 `pnpm check:cross-platform`。模拟器长按时容易断开，可用 `pnpm check:render --tabs-first` 先采集切页。切页异常会停止该端的后续操作。缺少手势时仍保留已采集的静态原图比对，验收继续判失败。

鸿蒙本地导出会把镜片的 C++ 源码、CMake 配置和 Node-API 类型声明放入 `mobile-pro-harmony` 模块。同步模块后在 DevEco 宿主安装本地依赖，再构建 HAP。检查包内目标架构的 `libs/<abi>/libmobile_pro_dock.so`。计算只读取底栏的透明图文层，在 TaskPool 中运行，页面和触摸仍由原生 Vapor 处理。直接使用 UTS 插件的工程保留同一算法的 ArkTS 实现。

每台模拟器各采集 5 张静态图和 4 张底栏手势图。两台共 18 项，缺帧和重复帧分别列在 `missing` 和 `duplicates` 中。手势前的两张原图保存为 `*-before-gesture-*.png`。松手复位时在逻辑像素之外，还直接比较原生底栏的物理像素，结果写入 `motion[].changes.frame.physicalFromInitial`。同一渲染器复位和跨平台一致是两项独立检查。

正式验收以模拟器实际密度下的 H5 为基准。浏览器按完整内容区尺寸渲染，按本轮触摸间隔回放手势。原图保留不足一个逻辑像素的边缘。脚本先逐通道比对物理原图，再将这对原图按相同边界、原点和滤镜缩至逻辑尺寸比对。`physical.coverage` 和 `scaled.coverage` 各须 18 项零差异，任何一个通道相差 1 都会失败。查看 `physical/report.json` 的 `stats`、`scaled.stats` 与 `physical/*-h5.png` 可核查每一帧。

旧版曾同时要求同密度 H5 直比和另一份独立 DPR 1 H5 比对全过。两份 H5 的视口取整、文字栅格和采样可能不同。现在保留独立 DPR 1 截图、三联图、`results`、`motion`、`coverage` 及完整的旧判定 `legacy.passed`。旧版有差异仍显示失败。独立 DPR 1 的跨端像素差只作诊断，不再替代同一对原图的缩放结果。缺图、执行异常、时序无效、缺少触摸或折射证据、同端复位失败仍阻断正式验收。

横向切页单独统计在 `tabTransitions` 中。安卓和鸿蒙各检查钓友圈到找钓位、反向返回、连续点击找钓位和我的、从我的跨栏返回钓友圈、快速切到找钓位再点回钓友圈、进入独立举报页以及从举报页返回。每场在切换前、切换中和稳定后采图，并在同密度 H5 重放。每张图都要求物理原图和同源缩放零差异。连续点击的两次抬手间隔须小于 300 毫秒。中间图须在末次抬手后 300 毫秒内发起，两端采样偏移相差不得超过一个 60 Hz 帧周期。单张中间图不能证明逐帧一致。

通常正文必须在两个相邻阶段间都有变化。快速原路返回还要求各端起止整页零差异。若 H5 的第一次切页已排队、第二次点按前仍选中原页且点按后确实取消切页，则单独标记“入场前取消”，两端正文都必须保持不变。缺少实际触摸回调仍会失败。`report.json` 的 `passed` 要求原 18 项同源验收及新增 14 场切页均通过。

必须将同一次 `prepare:render` 的产物配套使用。独立 QA 包在松手后记录本次构建编号和底栏收到、应用触摸事件的时间，不记录坐标。生产构建不启用该记录。验收核对前台进程、构建编号和事件顺序。缺少有效记录时保留图片用于排查，手势验收失败。浏览器按模拟器收到的触摸间隔和取帧偏移回放。查看 `report.json` 的 `gestures` 可核对注入命令、应用事件和浏览器时间。鸿蒙静态截图遇到明确的文件写入错误时，最多重试两次并记录在 `snapshotRetries`。手势中途不重拍。

按住、有效拖动和松手三个阶段分别记录首次原生折射提交时间 `gestures[平台].input.submitted`。安卓记录着色器请求被原生桥接收的时刻，鸿蒙记录工作线程的折射纹理写入画布的时刻。若截图开始时仍未提交，或只有备用矢量动画，该帧失败。最终画面仍由系统截图逐像素核对。

Chrome 验收进程关闭局部栅格复用，避免回到同一页面时沿用上一帧的局部图块。各区域的 `histogram` 按像素最大通道差统计，`bounds` 是差异像素的包围框。额外的 `diagnostics` 将原有缩放结果与物理像素中心采样对照，帮助定位缩放造成的差异。中心采样不能抵消任何原图或缩放差异。

钓友集在 `mobile-x.json` 选择 `"nativeTypography": "noto-sc"`。Pro 为鸿蒙打包 [Pro SC 的 400、500 和 700 三个静态字重](packages/mobile-core/assets/fonts/README.md#pro-sc)，Android 使用系统中文字体，H5 保留原有字体选择。使用 TMS Sans SC 的应用和启动模板选择 `"nativeTypography": "tms-sc"`，两个原生端都使用从 H5 字库生成的九个静态字重。正文和图标的映射由 Pro 统一维护。

启用外观设置的页面会将衬线体和等宽体的选择传给原生正文、输入框和分段动画。选择系统默认时恢复应用自己的字体。设备对中文、生僻字和表情可能使用不同的后备字体。验收时在相同字号、宽度、数据和主题下检查文字预览、图标、分段切换及回弹，再恢复默认确认字重、换行和行高。密码和图标使用各自的字体。

在 Pro 根目录执行 `node scripts/check-native-fonts.mjs <应用目录> <APK或HAP文件> <原生应用ID>`，用该包实际的 uni-app x ID 检查字体目录和内容。H5 导航检查可设置 `NAVIGATION_FONTS=1` 记录浏览器实际绘制底栏文字和图标的字体。单独核对安装包签名、插件、设备运行版本和画面。独立项目通过固定版本安装 Pro，更新到包含这些改动的版本后才会使用相应修正。

脚本按系统栏和密度换算可用视口。从钓友圈开始，依次点击找钓位、举报、我的并返回钓友圈。随后在第一个底栏入口内连续触摸，采集按住、拖动、松手回弹和稳定复位的画面。两端都要验证底栏发生变化并回到初始状态。H5 还会检查 WebGL 玻璃绘制标记。使用 Android 的 `input touchscreen motionevent` 和鸿蒙的 `uinput -T -g`，不依赖鼠标模拟或替换手势逻辑。

每轮在 `artifacts/render-check/run-*` 保存原图、H5 图、三联图（右侧为放大 4 倍的色差）、`index.html` 和 `report.json`。整页及玻璃区域逐像素统计。返回钓友圈时，H5 和原生各自与首次进入的截图再比一次，以区分跨端差异和页面自身的复位差异。十组静态和八组动态样本中，任何像素差异、缺图、时间窗口无效或执行异常均失败。动态样本按手势阶段配对，报告保留两端时间戳和采集耗时。四个采样点不能证明整个动画逐帧一致。当前场景为离线访客，登录态和在线地图需另验。

## 界面预览

| 外观与主题 | 日期选择 · 深色 | 移动工作台 · 账号登录 |
| :---: | :---: | :---: |
| [![显示模式和三种主题色](docs/images/pages/appearance.png)](docs/images/pages/appearance.png) | [![深色模式下的日期选择面板](docs/images/pages/date-picker.png)](docs/images/pages/date-picker.png) | [![移动工作台实际登录界面](docs/images/pages/workspace-login.png)](docs/images/pages/workspace-login.png) |

前两张来自[交互示例](examples/pages/Home.vue)，第三张来自[移动工作台](https://gitee.com/art-si/supabase-mobile-workspace)的未登录页面。均为 H5 浏览器截图。点击图片可查看原图。

**首次访问**　使用组织账号登录[工作台](https://art-si.github.io/supabase-mobile-pro/)，按账号权限打开应用。想先看看界面，可以直接打开[免登录示例](https://art-si.github.io/supabase-mobile-pro/demo/)，切换到暗色和青松绿，刷新检查偏好保存，再试试日期选择和恢复默认设置。

## 本地运行

推荐 Node.js 24。使用 [package.json](package.json) 中 `packageManager` 指定的 pnpm 版本。下面的命令只需要主仓。

~~~sh
git clone https://gitee.com/art-si/supabase-mobile-pro.git
cd supabase-mobile-pro
pnpm install --frozen-lockfile
node scripts/build-pages.mjs
pnpm exec vite preview --outDir artifacts/pages --host 127.0.0.1
~~~

打开终端显示的地址。`artifacts/pages/` 是完整静态站点，可直接交给静态服务器。重新构建会更新这个目录。示例复用起步模板和公共组件，单独替换预览首页，不会改写业务应用的发布目录。

## 选择接入方式

### 新建独立应用

在已发布的 Pro 提交上执行。命令会把当前提交的完整 SHA 写入新应用的依赖地址。目标目录必须尚未创建。

~~~sh
node scripts/mobile-cli.mjs init ../my-mobile-app --pro "https://gitee.com/art-si/supabase-mobile-pro/repository/archive/$(git rev-parse HEAD).tar.gz"
cd ../my-mobile-app
pnpm install
pnpm dev:h5
~~~

提交生成的 `pnpm-lock.yaml`，后续安装使用 `pnpm install --frozen-lockfile`。需要离线传递 Pro 源码包时，可以用 `npm pack --ignore-scripts` 打包，然后给 `--pro` 传入相对新应用的 `file:../包名.tgz`。更多步骤见[独立应用接入与升级](docs/mobile-consumer.md)。

### 运行已有工作台

在 Pro 根目录按需检出工作台。其他业务应用拥有独立仓库和环境配置。

~~~sh
git submodule update --init -- modules/supabase-mobile-workspace
pnpm modules:install workspace
~~~

参考工作台的 [环境变量示例](https://gitee.com/art-si/supabase-mobile-workspace/blob/master/.env.example)，在其目录下创建 `.env.development.local`，填写 `VITE_WORKSPACE_API_URL` 和 `VITE_WORKSPACE_API_PUBLIC_KEY`。回到主仓运行 `pnpm dev:h5:workspace`。使用所属组织提供的账号登录。

| 在主仓执行 | 用途 |
| --- | --- |
| `pnpm modules:list` · `pnpm modules:status` | 查看应用别名、登记状态和检出的版本 |
| `pnpm modules:install workspace platform` | 安装已检出应用的依赖，可按顺序指定多个别名 |
| `pnpm dev:h5 platform` · `pnpm dev:mp-weixin workspace` | 分别启动平台管理 H5 或工作台微信小程序 |
| `pnpm modules:check workspace` | 检查工作台类型 |
| [`pnpm check:quality`](docs/mobile-quality.md) | 检查共享库、模板和全部移动应用源码，校验笔记同步文件并执行平台回归测试 |
| `pnpm build:h5 workspace --outDir dist/qa-h5` | 构建到工作台的独立 H5 验证目录 |
| `pnpm build:mp-weixin workspace --outDir dist/qa-mp-weixin` | 构建后用微信开发者工具导入，使用自己的 AppID |
| `pnpm test:starter` | 打包 Pro，在临时目录安装并编译模板的 H5 和微信小程序 |

<details>
<summary>多应用联调、版本与产物管理</summary>

- 工作台、平台管理、运输管理和车辆管理分别使用 `workspace`、`platform`、`tms`、`vms`。司机端、货主端、安全生产管理和时光记事分别使用 `driver`、`shipper`、`smis`、`note`。具体可用应用以 `pnpm modules:list` 为准。时光记事需要显式指定。
- `pnpm modules:init` 检出主仓记录的全部子模块，需要每个仓库的访问权限。`pnpm modules:pull` 会快进主仓和各子仓的分支，可能产生子仓指针变更。复现某个版本时使用 `git submodule update --init -- <子仓路径>`。
- H5 端口以终端输出为准，可追加 `--port 5180`，要求端口被占用时退出可加 `--strictPort`。启动命令一次接受一个应用。安装、检查和构建可以指定多个别名，可加 `--dry-run` 预览计划。
- `pnpm modules:build` 先构建 H5，再构建微信小程序。各应用的 `build:h5` 决定正式输出目录。批量验证请分别运行单平台命令，使用各子仓内互不重叠的相对路径，避免覆盖 `docs/`。可用 `node scripts/check-weixin-wxss.mjs --compiler "<wcsc.exe 路径>" <小程序目录>` 检查 WXSS。
- 部分联调版本另有 `dev:h5:workspace:local`、`dev:h5:workbench`、`modules:check-auth` 和 `check:cross-platform`。仅在 `pnpm run` 列出相应脚本时使用。需要独立登录的应用沿用自己的会话。

</details>

## 平台与构建

| 目标 | 路线 | 准备工作 |
| --- | --- | --- |
| H5 / 微信小程序 | uni-app + Vue 3 | 使用常规 `dev:*`、`build:*` 命令。Pages 发布其中的 H5 静态资源 |
| Web / 微信小程序 / Android / iOS / HarmonyOS | uni-app x + Vapor | 查看应用自己的 `mobile-x.json` 和 `build:x:*`，安装 HBuilderX 及编译插件，指定 `HBUILDERX_ROOT` |
| Android 调试 APK | uni-app x Vapor 原生宿主 | 配置 `HBUILDERX_ROOT`、`UNI_APP_X_ANDROID_SDK`（匹配编译器的离线 SDK 根目录）、`JAVA_HOME` 和 `ANDROID_HOME`，安装 Android SDK 36 |

[起步模板](templates/starter/mobile-x.json)已设置 `"uni-app-x": { "vapor": true }`。例如，在已配置对应目标的应用里运行 `pnpm build:x:web`，或在主仓执行 `pnpm modules:dispatch build:x:app-harmony platform`。签名、权限和设备测试随各应用维护。

<details>
<summary>构建 Android 调试包</summary>

除时光记事 Note 外，Android 和鸿蒙统一使用 Vapor。主仓执行 `pnpm build:native:android driver` 或 `pnpm build:native:harmony driver` 导出原生资源。应用别名可用 `pnpm modules:list` 查询。鸿蒙使用本应用的 DevEco 工程和签名。安装包和设备验收分开记录。

运行 `pnpm android:sync driver` 生成 Android Studio 工程，或 `pnpm build:android driver` 直接生成调试 APK。不指定应用时依次处理司机端和货主端。每次构建独立存入 `artifacts/android/<应用>/vapor-*/`，工程位于 `host`。使用本机调试签名。可设置 `GRADLE_HOME` 和 `MOBILE_PRO_GRADLE_OFFLINE=1`。应用身份和权限见各自的 `mobile-x.json` 中的 `androidDebug`。缺少正式 AppID 的应用只使用本地调试标识。[配置与验收](docs/mobile-consumer.md)

</details>

## 用 GitHub Actions 发布 H5

[Mobile H5 Pages](.github/workflows/pages.yml) 在 GitHub 的 `master` 收到推送时自动构建，也支持手动运行。**首次部署成功后**，[在线体验](https://art-si.github.io/supabase-mobile-pro/)才可访问。Fork 的访问地址以部署结果为准。

1. 将 `master` 同步到 GitHub，确认仓库已启用 Actions。
2. 在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。 如果 `github-pages` 环境限制了发布分支，请在 **Settings → Environments → github-pages** 将 `master` 加入允许列表，保留已有规则。
3. 在 **Actions → Mobile H5 Pages → Run workflow** 选择 `master`。发布成功后，从 `github-pages` 环境打开站点。需要自行托管时，在同一次运行的 **Artifacts** 下载 `supabase-mobile-pro-h5`，保留 14 天。

| 站点内容 | GitHub 仓库配置 |
| --- | --- |
| 交互示例（默认） | 无需设置变量。只构建主仓的示例和组件 |
| 工作台、应用目录与组件示例 | 在 **Settings → Secrets and variables → Actions → Variables** 同时设置 `VITE_WORKSPACE_API_URL`（HTTPS 服务根地址）及 `VITE_WORKSPACE_API_PUBLIC_KEY`（`sb_publishable_` 开头），重新运行工作流 |

工作流从 Gitee 检出主仓锁定的 9 个子仓，无需在 GitHub 建立同名仓库。登录[工作台](https://art-si.github.io/supabase-mobile-pro/)一次，即可打开已获授权的应用。平台、[主数据](https://art-si.github.io/supabase-mobile-pro/apps/mdm/)、运输、车辆、安全生产、司机端和货主端在工作台内加载各自的完整客户端。财务、人力、仓储、生产、供应链和设备使用工作台内的模块入口。司机端和货主端还会核验对应的业务身份。

### 工作台和独立 App 怎么发布

在主仓运行 `pnpm dev:h5:workspace:local`，打开终端输出的 `http://workspace.localhost:<端口>/`。主数据等 7 个客户端首次进入时按需编译。工作台会重新读取授权目录并核对应用、来源、端口和服务项目。时光记事、钓友集保持独立账号。

| 交付方式 | 安装要求 | 适用范围 |
| --- | --- | --- |
| 内置页面 | 用户只安装工作台 | 首页、账号和已编入的查询页面。新增原生页面需要重新打包工作台 |
| 在线服务 | 服务需已部署，子应用无需单独上架 | H5 联合站点使用上面的 7 个完整客户端和 6 个查询模块。App 内承载网页时需单独验证登录、返回和权限 |
| 独立 App | 唤起原生客户端需要已安装，并配置应用链接和未安装时的处理 | 需要独立发版或单独申请设备权限的应用 |

进入 **平台管理 → 应用管理 → 配置入口 → 工作台**。Web 和移动端共用同一份设置。运输管理可分别选运输、司机端、货主端。设置只收窄已授权用户的入口范围，不会授予菜单或业务权限。时光记事和钓友集沿用自己的账号和独立入口。

1. 在「客户端入口」配置生产 H5 地址并允许显示和打开。切换到「工作台」，选择内置、在线或独立打开，按需设置支持平台、租户或角色、登录方式和维护状态。独立 App 需要已注册的应用链接，未安装时可选择在线版或应用市场。浏览器打开 HTTPS 应用链接时，未安装的落地页由该链接所属网站提供。
2. Web 点击「导出打包清单」，或在手机端复制已保存的打包清单，保存为 `workspace-plan.json`。清单只包含版本和各系统的内置应用标识，不包含网址、账号或访问凭证。主仓构建时需要已选子仓、依赖以及工作台的生产公开配置。
3. 在主仓按目标导出工作台。选择 Android 或鸿蒙时，校验清单并编译工作台的 Vapor 原生页面。iOS 继续使用原有流程。

```sh
pnpm build:workspace android workspace-plan.json
pnpm build:workspace harmony workspace-plan.json
```

在 `artifacts/workspace-<目标>-vapor-*/workspace-package.json` 中核对已编入的查询页与独立客户端清单。`unbundledClients` 列出需要通过独立应用或线上入口访问的客户端。原生宿主、调试安装和登录返回还需在对应平台核验。GitHub Pages 继续独立发布 H5。

从工作台进入应用后，可通过「返回工作台」回到应用列表。在[独立平台管理](https://art-si.github.io/supabase-mobile-pro/apps/platform/)等独立入口，应用沿用自己的登录流程，不显示该按钮。组件示例保留在 `demo/`。

只填一个参数、使用非 HTTPS 地址或传入服务端密钥都会中止构建。启用找回密码或第三方登录时，按工作台的配置要求设置 `VITE_WORKSPACE_H5_AUTH_REDIRECT_URL` 和 `VITE_WORKSPACE_H5_OAUTH_REDIRECT_URL`，使用包含仓库路径的同源地址，并在认证服务登记回调地址。

**发布边界**　所有 `VITE_*` 客户端配置对访问者可见。只使用浏览器可公开的配置。数据库密码、服务端密钥和个人令牌都不得进入构建。Pages 托管静态前端，工作台需要可访问的服务、有效账号和业务权限。各子仓仍可单独发布各自的应用。

## 代码与设计资源

| 路径 | 维护内容 |
| --- | --- |
| [packages/mobile-core/src](packages/mobile-core/src) | 登录、导航、表单、搜索、日期、弹窗、加载与错误状态，主题、字号、安全区和返回行为 |
| [templates/starter](templates/starter) · [examples/pages](examples/pages) | 独立应用模板和公开预览首页 |
| [scripts](scripts) · [modules](modules) | `mobile-pro` 脚手架、应用调度及独立业务子仓。品牌、数据、路由、权限由业务仓维护 |
| [Mobile Liquid Glass](.agents/skills/mobile-liquid-glass/SKILL.md) · [移动端外观](docs/apple-mobile-appearance.md) | 导航、操作层、深浅色和可读性规范 |
| [组件审查](docs/mobile-component-audit.md) · [树形选择](docs/mobile-tree.md) · [字体与授权](packages/mobile-core/assets/fonts/README.md) | 组件边界、交互细节和字库说明 |

组件从 `@mobile-core/` 引用。开发、类型检查和构建会生成应用的 `src/_mobile-core/`，修改公共实现时请编辑主仓源码。应用内运行 `pnpm exec mobile-pro design` 可查看当前依赖所带的设计规范，禁用安装脚本时可用 `pnpm exec mobile-pro design --link` 建立链接。

**相关项目**　[Art Supabase Pro](https://gitee.com/art-si/art-supabase-pro) · [移动工作台](https://gitee.com/art-si/supabase-mobile-workspace) · [Liquid Glass Skills](https://gitee.com/art-si/liquid-glass-skills)

**搜索关键词**　uni-app x 蒸汽模式 · Wot Design（项目使用 Wot UI 2，`@wot-ui/ui`）· 液态玻璃 · 微信小程序 · 鸿蒙

`uni-app` `uni-app-x` `vapor-mode` `wot-design` `wot-ui` `vue3` `typescript` `pinia` `supabase` `liquid-glass` `mobile-ui` `h5` `wechat-miniprogram` `android` `ios` `harmonyos` `capacitor` `github-pages`
