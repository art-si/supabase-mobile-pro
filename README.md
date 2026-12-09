# supabase-mobile-pro

司机端、货主端、SMIS 和民生路标共用 Pro 移动端基础。主仓维护样式、主题状态、字体、通用组件和构建脚本；各 Git 子仓维护品牌、业务页面、数据、权限、路由和应用发布配置。

## 新业务接入

新项目从 [独立接入与升级指南](docs/mobile-consumer.md) 开始，直接引用 Pro 包而不是复制 `mobile-core`。模板使用公共组件和主题，不带项目账号、API、权限或地图配置。开发规范通过 `pnpm exec mobile-pro design` 读取当前包版本，包含 Apple Design、UI UX Pro Max、Ponytail 的统一来源。

## 开发

使用 Node.js 22.13 或更新版本，并按主仓 `package.json` 中的版本使用 pnpm。

```sh
git clone --recurse-submodules https://gitee.com/art-si/supabase-mobile-pro.git
cd supabase-mobile-pro
pnpm modules:install
pnpm dev:h5:driver
```

已有主仓检出可用 `pnpm modules:init` 初始化或同步到主仓记录的子仓版本。用 `pnpm modules:pull` 则会快进主仓当前分支，再逐个拉取子仓，切到 `master` 并快进至 `origin/master`。如果子仓的最新提交与主仓记录的版本不同，主仓会显示子仓指针变更，可用 `pnpm modules:status` 查看。

各应用使用自己的依赖目录、锁文件和环境配置。环境配置参见对应应用的 README。

| 应用参数 | Git 子仓 |
| --- | --- |
| `driver` | `modules/supabase-mobile-tms-driver` |
| `shipper` | `modules/supabase-mobile-tms-shipper` |
| `smis` | `modules/supabase-mobile-smis` |
| `civic` | `modules/art-supabase-civic-guide` |
| `note` | `modules/supabase-mobile-note` |

在主仓运行 `npm run dev:h5:driver` 启动司机端、`npm run dev:h5:shipper` 启动货主端，或 `npm run dev:h5:smis` 启动 SMIS。这些命令也可以用 `pnpm run` 执行。

运行 `pnpm dev:h5:civic` 启动民生路标；只安装该子仓依赖可用 `pnpm modules:dispatch install civic`。

用 `pnpm dev:mp-weixin <应用>` 启动指定端的小程序；`pnpm modules:install`、`pnpm modules:check` 会处理所有登记的应用，包括 Note。可在命令后加应用名，只安装或检查一个子仓。

运行 `pnpm dev:h5:note` 启动时光记事；先安装时可用 `pnpm modules:install note`。以终端显示的实际地址为准；端口被占用时 Note 会自动换端口。Note 不参与默认批量构建，可显式运行 `pnpm build:h5 note`，生成到子仓 `dist/build/h5`，不覆盖发布用的 `docs`。依赖、主题和鸿蒙发布仍由 Note 自己维护。

## 构建与发布 GitHub Pages

在主仓运行 `pnpm modules:build`，先构建完各子仓的 H5 静态站，再构建微信小程序：

| 产物 | 各子仓的输出目录 | 只构建这一套 |
| --- | --- | --- |
| H5 静态站（GitHub Pages） | `docs/` | `pnpm build:h5` |
| 微信小程序 | `dist/build/mp-weixin/` | `pnpm build:mp-weixin` |

上述命令可以加 `driver`、`shipper`、`smis`、`civic` 或 `note`，只构建对应子仓；不指定应用时不构建 Note。H5 包包含 `index.html`、`.nojekyll` 和相对路径的静态资源，可直接部署到 GitHub Pages 的仓库子路径。货主端未接入真实服务时，可在构建前设置 `VITE_ENABLE_DEMO=true`，生成带演示入口的 H5 包。

小程序打包后，在装有微信开发者工具的机器上用 `node scripts/check-weixin-wxss.mjs --compiler "<wcsc.exe 路径>" <小程序输出目录>` 检查原生 WXSS 编译，再打开模拟器走业务流程。该脚本可以一次检查多个输出目录。

1. 在每个子仓把源码改动和更新后的 `docs/` 一起提交。用 `git add -A -- docs/` 纳入新增资源以及已经被新构建替换的旧文件。
2. 先推送各子仓，再提交、推送主仓中的子仓指针。若 GitHub 远程名为 `github`，在各子仓用 `git push github master`。主仓的子仓地址指向 Gitee 时，也要先把对应提交推到 Gitee。
3. 在各 GitHub 子仓的 **Settings → Pages** 选择 **Deploy from a branch → `master` → `/docs`**。之后推送该分支时会发布对应的静态包。[GitHub Pages 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Android 调试包

司机端和货主端沿用 Note 项目的 Capacitor 8 方案。Android 应用从包内加载各自的 Uni-app H5 产物，使用子仓的 H5 环境配置。请使用 HTTPS 服务地址。调试包使用本机 Gradle 默认调试证书。

安装 JDK 21、Android SDK Platform 36 和 Build-Tools 35.0.0，然后设置 `JAVA_HOME` 和 `ANDROID_HOME`。在主仓执行：

```sh
pnpm modules:install
pnpm build:android driver
pnpm build:android shipper
```

也可以直接运行 `pnpm build:android` 构建两个应用。调试 APK 分别写入 `artifacts/android/driver/` 和 `artifacts/android/shipper/`，包名分别为 `com.artsi.tms.driver.debug` 和 `com.artsi.tms.shipper.debug`。APK 版本取自各子仓的 `src/manifest.json`。

默认使用生成工程的 Gradle Wrapper。如果下载 Gradle 受限，可把 `GRADLE_HOME` 指向本机已安装的同版本 Gradle（当前为 8.14.3）。

如需在 Android Studio 中调试，运行 `pnpm android:sync driver` 或 `pnpm android:sync shipper`，再打开相应子仓的 `dist/mobile-pro-android/android`。工程由主仓脚本生成，共用原生资源维护在 `scripts/android/`。

## 公共样式

在 `packages/mobile-core/src` 修改公共实现。三端从同一套 Sass 样式获取主题色、字体、卡片、按钮和表单控件样式。主题选择沿用各自的缓存键，图标字体沿用各自的图标集。业务页面的专有样式放在所在子仓。

皮肤预览可复用 `MobileThemeCards`：应用传入选中值和包含 `id`、`name`、`description`、`preview` 的选项，预览颜色使用 `background`、`surface`、`ink`、`accent`。组件通过 `update:modelValue` 通知选择；皮肤配置、明暗模式及保存逻辑由应用管理。

三个子仓的登录路由统一渲染 `packages/mobile-core/src/components/MobileLogin.vue`。登录布局、校验、加载状态和账号记忆由主仓维护。子仓提供品牌文案、账号规则、认证回调和登录后的跳转。其他可复用的页面和组件也按这条边界组织。

顶部栏、底部导航、图标和字库、指标卡、状态标签也使用主仓组件。子仓传递各自的导航入口、指标数据和业务状态。应用初始化、启动时加载数据和图片选择的公共实现位于 `packages/mobile-core/src`。

日期选择使用 `MobileCalendarDate`，通过 `v-model` 传入本地时间戳、`v-model:visible` 控制面板。默认只选择日期；设置 `show-time` 后可在同一面板选择小时和分钟，确认时返回精确到分钟的时间戳。`trigger-id` 用于关闭后恢复焦点，`disable-future` 可限制未来日期和时间。

危险操作使用 `MobileConfirmDialog`，设置卡片底部的退出入口使用 `.mobile-row--danger`，空列表和搜索无结果使用 `MobileEmptyState`。各端提供文案和操作回调；取消确认、焦点恢复、状态版式和样式由主仓维护。

自定义弹层使用 `useOverlayFocus` 管理焦点范围和关闭后的归还；多字段表单可用 `revealControl` 定位首个需修正的字段。读取失败使用 `MobileLoadError` 说明问题并提供重试入口。

开发、构建和类型检查会先把公共源码同步到各子仓的 `src/_mobile-core/`，再通过 `@mobile-core/` 引用。微信小程序编译器需要在应用自己的输入目录内解析组件，因此生成目录由脚本管理并受 Git 忽略。运行中的开发服务重新启动后会同步新的公共代码。

单独检出的业务仓通过 `pnpm install` 下载锁定提交的 Gitee 主仓源码包。在主仓的 `modules/` 中开发时直接使用主仓源码，也可用 `MOBILE_PRO_ROOT` 指定联调目录。字体生成需要可编辑的主仓检出，使用和授权说明见 [TMS Sans SC](packages/mobile-core/assets/fonts/README.md)。

Vue、Pinia、Wot UI、Uni-app 和构建检查工具的版本在主仓 `package.json` 中统一维护。业务仓的 `mobile-pro` 命令使用已锁定的源码包及其依赖。升级时先验证并发布主仓提交，再让所有业务仓锁定同一提交，刷新各自的 pnpm 锁文件。

原生端共享的 Capacitor 平台、CLI 和插件版本也在主仓维护。各端通过 `includePlugins` 选择实际要同步到原生工程的插件。

用 `pnpm modules:status` 查看主仓锁定的版本。
