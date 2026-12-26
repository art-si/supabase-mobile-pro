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

## 悬浮底栏与弹层手势

新应用由起步模板统一启用液态玻璃，`mobile-pro init` 根据项目目录名生成独立存储键。已有应用升级固定 Pro 依赖后，在 `main.ts` 使用 `installMobilePlugins(app, { glassStorage: 'my-app.display.v1' })`，已有外观设置应复用原键。沿用 `workspace.apply` 和 `MobileWorkspace`，无需单独引入样式。详见[控件映射及验收](../.agents/skills/mobile-liquid-glass/references/pro-controls.md)。

工作台和业务子应用使用 `MobileAppearanceSettings` 展示预览、显示模式、配色、图标、字号、底栏和玻璃强度。页面把 `theme.preset` 传给 `MobileWorkspace` 的 `workbench-preset`，并把 `theme.selectPreset` 传给设置组件。模板已按应用存储键隔离主题。

从工作台进入时，受管 H5 子页面在当前页面内继承工作台外观。打包时设置 `VITE_MOBILE_WORKSPACE_ORIGIN` 为工作台来源，保留 `enableManagedWorkspaceAppearance()` 或 `useBusinessAppearance()`。内嵌页只接收指定父窗口和来源的消息。直接跳转的业务页面校验来源后读取一次显示参数并从地址栏移除。嵌入期间的调整不会覆盖独立启动的本机设置。钓友集和时光记事继续使用各自的外观方案。

### 底栏切页

Pro 底栏默认按可见入口顺序滑动。点右侧入口，新内容从右侧进入，点左侧则相反。跳过多个入口仍然只滑一屏。底栏固定在原位，重复点按当前页、打开助手等 `action` 操作不会启动切页。外观里已保存的「淡入」和工作台传入的选择继续生效，重置显示选项后恢复「滑动」。切页独立于玻璃强度与悬浮、固定样式，无需为每个应用加开关。

新建底栏页时，沿用 `MobileWorkspace`，将 `useSceneMotion` 绑定到正文，底栏及固定操作放入 `#overlay`。同页切换的最小示例如下。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useSceneMotion } from '@mobile-core/native-motion'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'
import MobileBottomNav from '@mobile-core/components/MobileBottomNav.vue'

const tabs = [
  { key: 'home', label: '工作台', icon: 'home' },
  { key: 'mine', label: '我的', icon: 'user' }
]
const active = ref('home')
const sceneMotion = useSceneMotion(() => active.value)
</script>

<template>
  <MobileWorkspace container-class="mobile-page" scroll-body-id="home-body" reserve-bottom-nav>
    <view role="main" :style="sceneMotion">
      <slot v-if="active === 'home'" name="home" />
      <slot v-else name="mine" />
    </view>
    <template #overlay>
      <MobileBottomNav :items="tabs" :active="active" in-place liquid @navigate="active = $event" />
    </template>
  </MobileWorkspace>
</template>
```

跨路由时每个目标页返回对应的底栏 `key`，例如 `useSceneMotion(() => 'mine')`。业务层继续处理权限、导航和数据。H5 只为离开的页面保留转场快照，进入的页面可立即操作。旧 WebView 直接移动正文。微信和 Vapor 由同一接口在目标出现时启动入场。不要额外给页面套一层动画。验收时要在动画中反向切换、触摸新页面、立即下拉刷新，并检查减少动态效果、关闭玻璃和跨标签跳转。

### 选择与阅读

公用 `MobileSelect` 在选项就绪后定位当前选择，用户开始搜索或滑动后停止自动定位。目录、下拉选择和树形选择共用 `searchTerms`，空格分隔的词可以分别匹配组名、标题或别名。只在业务已授权的集合内搜索。空结果使用 `MobileEmptyState`，弹层与嵌入区使用 `density="compact"`，已有品牌插图保留 `#illustration`。

公用字号控制用 `MobileGlassSlider` 拖动预览，松手后写入偏好，取消手势回到原值。新页面使用 `--mobile-type-*` 字号变量。长文复用 `MobileDocument` 的摘要和编号章节，避免将整篇文字放入实时模糊层。

### 底栏镜片

使用 `installMobilePlugins(app, { glassStorage })` 和 `MobileBottomNav liquid` 接入 Pro 的 `travel` 镜片。原生玻璃需在 `mobile-x.json` 开启 `"nativeGlass": true`。

`travel` 使用 [GlassTabBar 的运动模型](https://github.com/bilalgursen/liquid-glass/blob/38ed8b9b2792e80cc6878230f395318a9c1d4d61/src/components/liquid-glass/glass-tab-bar-motion.ts)。镜片在按压和移动时放大，停下后恢复选中色。按钮热区保持不变，标记为 `action` 的入口只接受点按或键盘激活。鸿蒙由 `mobile-pro-harmony` 在 TaskPool 中计算镜片，微信沿用静态选中样式。移动端复用 Pro 的弹簧、滤镜和原生插件，无需安装 React 依赖。

普通阅读卡片可在 `mobile-x.json` 设置 `"nativePanelClass": "panel"`，类名与 `workspace.glass-panels` 的面板选择器对应，省略开头的点。构建安卓和鸿蒙时，Pro 为使用 `script setup` 的静态 `view` 和 `MobileAction variant="card"` 添加不拦截触摸的背景光。已有光效、循环列表和标记 `data-glass-skip` 的面板保留原有材质。H5 继续使用主题里的卡片选择器。

页面背景由 `MobileWorkspaceWash` 按可用区域的物理像素计算渐变，复用同一套主题和光源参数。高密度位图最多包含 4,194,304 个像素。超过上限、原生插件不可用或窗口尺寸无法确认时，组件保留逻辑像素或画布渐变路径。修改 Android 插件或鸿蒙 C++ 模块后需要重新构建原生包。

Pro 在 Android 构建时引入 `mobile-pro-glass` UTS 插件。新增或升级此插件后须重建原生安装包。Android 13 及以上使用 AGSL 在底栏图层内折射图标与文字。H5 在开启玻璃且设备支持时按需加载上游 MIT 授权的 WebGL2 引擎，为单行分类、底栏和主操作绘制镜片。分类与底栏只重绘自身文字和图标。浏览器不支持时使用 CSS，底栏在可用时使用 SVG 位移。H5 尊重减少透明度、减少动态效果和高对比度偏好。「体验液态玻璃组件」只在 Pro 工作台（Workspace）的外观设置中提供。业务应用复用显示模式、主题和玻璃开关。参考[官方组件与 Pro 接口对照](../.agents/skills/mobile-liquid-glass/references/kit.md)。详见[公共控件与验收](../.agents/skills/mobile-liquid-glass/references/pro-controls.md)。

横向拖动预览目标，松手后提交一次切换。普通底部弹层的标题区可以下拉，短拉回弹，长拉或快速下拉关闭。正文保留滚动，输入法占用视口时、忙碌状态、锚定菜单和全屏面板不启用下拉。验收时覆盖中途改向、拖到边界、系统取消、标题标签点击和关闭后列表继续滚动。

Android Vapor 中，已放在 `MobileWorkspace` 的 `#overlay` 插槽里的常用面板，可以为 `MobileBottomSheet` 开启 `native-hosted`。让组件随页面常驻，用 `v-model` 控制开合，避免跨页返回时动态插入固定层失败。正文在关闭后卸载。列表项通过页面传入目标数据，不要给每个列表项都创建常驻容器。滚动内容内部的普通面板沿用默认挂载方式。

## 发布验收

- `pnpm test:platform`：无需安装业务端，检查独立/混合版本 CLI、创建模板、生成目录归属及重复同步。
- `pnpm test:starter`：打包本地 Pro，模拟新项目真实安装，跑类型检查、H5、微信构建并检查产物。需要网络和 Node/pnpm；不发布、不使用业务账号。可用 `--pack-only` 仅验证打包、解包、模板和同步。
- 本地打包验收不能代替真实 Gitee 归档安装，也不能代替真机验收。公共 UI 交付另看 320/375/440、横屏、宽屏、深色、大字、键盘/焦点、减少动效和错误恢复。误回滚时只恢复业务仓包 pin 与对应锁文件。
