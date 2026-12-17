# 独立应用接入与升级

Pro 维护公共布局、控件、交互、主题变量、工具链和设计规则。业务端维护品牌、路由、文案、数据、接口和权限。不要把某个应用的密钥、包名或者整套皮肤移进公共库。已经有对应组件时，先组合现有组件，不为一次性页面新建通用抽象。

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

1. 对照 Pro 的 README 中列出的公共能力，盘点本地样式和组件。先迁移同语义同交互的部分，保留业务规则和品牌差异。
2. 发布并验证指定 Pro 提交；在业务仓更新 `supabase-mobile-pro` 安装源和锁文件。首次验收必须独立检出，不设置 `MOBILE_PRO_ROOT`，以免本地源码遮盖分发缺件。联调再使用该变量或 Pro 的 `modules/`；CLI 的 `design` 始终跟随提供命令的包版本。
3. 执行 `pnpm typecheck`、项目已有单测、`pnpm build:h5` 和 `pnpm build:mp-weixin`。H5 默认目录以各应用的 `build:h5` 为准（当前起步模板使用 `docs/`，但不是所有仓都如此）。临时验收必须设置 `UNI_OUTPUT_DIR` 指向独立目录，避免覆盖业务文档或发布文件。主仓可用 `pnpm build:h5 <应用> --outDir <目录>`；批量时用各应用内互不重叠的相对目录（如 `dist/qa-h5`），不要共用绝对路径。有原生端的项目独立做 Capacitor 同步及真机冒烟，并核查旧包可回退。
4. Fishing 首验重点：加载/登录、表单/确认弹层、深浅色与大字、跨标签切换账号与迟到响应。设计入口验证可用后，在同次变更把 Fishing AGENTS.md 改为公共入口并删除旧 Skills 副本。司机端、货主端与 SMIS 随后分别更新，不用一次升级掩盖回归。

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

## 鸿蒙原生高德地图

在业务仓的 `mobile-x.json` 用 `"nativeMap": { "app-harmony": "amap" }` 选择鸿蒙高德。把从 DCloud 插件市场导入的官方 `uni-map-amap` 1.5.1 保存在本机共享目录，构建时用 `MOBILE_AMAP_PLUGIN_DIR` 指向其包含 `package.json` 的目录。插件仍可由 Pro 的共享插件目录提供。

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

## 公共字号和间距

- 新项目在全局样式引入 `@mobile-core/styles/typography.scss` 并调用 `typography.apply()`；旧项目按页面验收后接入，避免改动已上线的视觉。
- 标题、正文、输入、按钮和注释分别走 `--mobile-type-title/body/input/action/caption`；同类控件同字号，不在业务页用视口或 `rpx` 放大字号。微信保留系统字体设置，H5 保留浏览器缩放。
- 公共间距用 `--mobile-space-1/2/3/4/5/6/8`（4/8/12/16/20/24/32px）。搜索复用 `MobileSearch`，默认输入即查，右侧只保留清除图标（有关键词时）；不再给关键词另设「查询／搜索」文字按钮。本地列表直接根据 `v-model` 过滤；远程列表使用 `@search` 接收防抖后的关键词（默认 350ms，清空立即触发），复用最新请求校验，翻页只使用当前已生效的关键词。不要另外用 `@submit` 或 `@clear` 重复调用同一查询。

## 发布验收

- `pnpm test:platform`：无需安装业务端，检查独立/混合版本 CLI、创建模板、生成目录归属及重复同步。
- `pnpm test:starter`：打包本地 Pro，模拟新项目真实安装，跑类型检查、H5、微信构建并检查产物。需要网络和 Node/pnpm；不发布、不使用业务账号。可用 `--pack-only` 仅验证打包、解包、模板和同步。
- 本地打包验收不能代替真实 Gitee 归档安装，也不能代替真机验收。公共 UI 交付另看 320/375/440、横屏、宽屏、深色、大字、键盘/焦点、减少动效和错误恢复。误回滚时只恢复业务仓包 pin 与对应锁文件。
