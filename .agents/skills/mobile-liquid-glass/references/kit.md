# Liquid Glass UI 与 Pro 的组件对应关系

[官网组件目录](https://liquidglass.onemorethink.dev/docs) 对应 [上游源码](https://github.com/bilalgursen/liquid-glass/tree/38ed8b9b2792e80cc6878230f395318a9c1d4d61/src/components/liquid-glass)。阅读 [官方示例](../../liquid-glass/references/components.md) 后，使用主仓 Vue 组件。项目已有的图标、键盘、状态栏、系统返回、权限和服务调用继续由原组件或宿主处理。

仅在 Pro 工作台（Workspace）的外观设置中打开「体验液态玻璃组件」。示例中的行程数据只在当前组件内存在。新页面仅引入需要的组件。组件路径为 `@mobile-core/components/组件名.vue`。

| 官方组件 | Pro 入口 | 体验和验收 |
| --- | --- | --- |
| Button | `MobileAction tone="primary"` | 弹层页打开对话框。按压不移动热区，忙碌时禁止重复触发。 |
| Action Button | `MobileGlassActionButton` | 操作页保存行程。宿主管理 pending、success 与失败重试。H5 右侧水滴合并后显示转圈，成功时画勾、回弹并复位。用 audit-glass-action.mjs 独立比较同状态帧，勿同时点击两个 iframe 后抓图。Sweep 仅在非敏感场景显式传等待的任务，保持业务触发一次。 |
| Tab Bar | H5 示例用 `web-glass-tab-bar.vue`，应用导航用 `MobileBottomNav` | 检查拖过边界后回弹、两种镜片、方向键和独立选中态。 |
| Tabs | `MobileSegmented single-row`、`MobileDirectoryTabs` | 日周月年联动 `MobileGlassCounter`。检查长按、滑动、松开、方向键、快速反向。 |
| Counter | `MobileGlassCounter` | 依次切换日周月年，再在数字停下前反向切换。核对千位分隔符、旧列位置、滚动方向和减少动态效果。 |
| Carousel | `MobileGlassCarousel` | 参照上游 `glass-carousel-basic.tsx` 单独验收，横滑、点相邻卡片、逐个点分页、播放、暂停、方向键和首尾。仅在无敏感信息的静态展示图集开启 bend。检查两侧画布、滑动取消、离开后释放与禁用动效。上游 defaultPage 从 1 开始，Pro 的 v-model 从 0 开始。 |
| Badge | `MobileGlassBadge flow` | 行程卡片或钓友集推荐位的装饰短标签。重要运输状态保留静态 `MobileStatusTag`。 |
| Slide to Confirm | `MobileSlideConfirm` | 每个轨道用独立 ID。H5 通过 `glassRenderer.slide` 接入上游滑动、填色、折射、加载与成功动画。填色默认开启，镜面闹钟显式关闭。业务表单保持松手提交，点按和键盘有二次确认。仅在允许滑到终点即确认的场景显式传入 `direct`。 |
| Card | `MobileGlassCard` | 默认使用与 React 一致的静态 GlassCard 镜片。共享分组和业务容器使用 `mobile-card-surface` 或 `MobileGlassCard`，主题前缀在 `glass-controls.scss` 中统一注册。普通页面仅折射安全的主题背景。显式背景才加 `backdrop`，动画装饰才加 `live`，禁止采集表单、图片和业务文字。镜片是首个子元素，末行不多出分隔线。仅整张可点的卡片提供按压反馈，内部控件独立响应。检查开关、换肤、首帧、暗色与减少动态效果。 |
| Slider | `MobileGlassSlider` | 提前提醒、司机端字号。最小值、最大值、步进、键盘、滑动取消和提交。 |
| Switch | `MobileGlassSwitch` | 出发提醒及玻璃总开关。关闭后仍能重新开启。 |
| Checkbox | `MobileCheckbox` | 输入页重复提醒和登录记住账号。检查圆形和方形勾选。 |
| Select | `MobileSelect`、`MobilePickerTrigger` | 玻璃模式下非紧凑短列表默认使用锚点。可用 `group` 按组名或选项筛选。需搜索、空间不足或显式传入 `:anchored="false"` 时保留面板。核对未选择、禁用项、回填、再次展开、清除和返回。 |
| Button Group | `MobileGlassButtonGroup`、`MobileGlassToolbar` | 同行人数加减、重置。地图应用等同级操作用 `MobileMapChooser` 中的等宽玻璃按钮组。地点摘要复用 `MobilePlaceSummary`，地址可长按复制。复合工具栏包含多个组和菜单时只留一个 Tab 入口，分组共享焦点顺序。 |
| Dropdown Menu | `MobileGlassMenu mode="dropdown"` | 管理行程。执行单个动作后关闭，检查焦点恢复。可勾选的菜单项允许连续切换，退出时再关闭。 |
| Popover | `MobileGlassMenu mode="popover"` | 用 panel-title 固定标题，用 description 或默认插槽补充说明。选中时只更新触发器。锚点浮层支持点击外部、Esc 和系统返回，降级为底部抽屉时保留关闭按钮。 |
| Menu | `MobileGlassMenu mode="menu"` | 更多选项。已有顶部菜单按钮的工作台用 `mode="sheet"` 受控打开底部菜单，复用手柄、菜单项、键盘和焦点恢复，操作由业务端处理。切换勾选、进入城市子菜单及返回。H5 子菜单保留父级和高亮项，靠边时两层一起避让。检查左右方向键、Esc 逐级收起、焦点返回与最后一项。 |
| Search | `MobileGlassSearch`、`MobileSearch` | 同时查城市与站点，点选范围再次筛选。可按层传入 glyph、按条目传入 keywords。H5 补全文字不进入模型，Tab 或光标末端的右方向键接受，中文输入法组词期间不拦截。普通搜索和长列表保留清除键。跨来源数据只用已授权条目。 |
| Input | `MobileField clearable` | 行程名称和自定义主题色。检查校验、清空、焦点和输入法。密码继续走原密码控件。 |
| Dialog | `MobileConfirmDialog` | 打开弹窗的入口可以使用 GlassButton。面板内按 React GlassDialogClose 处理，取消用中性浅底、确认用主题实色、破坏性操作用中性底红字。不要对内层操作重复加镜片、渐变、融合或浮起阴影。高度至少 48px，按下缩至 97%，持续 150ms，减少动态效果时取消缩放。运行 `node scripts/audit-glass-dialog.mjs`，分别检查普通、警告、内联、堆叠四种弹窗的亮暗状态。 |
| Accordion | `MobileGlassAccordion` | H5 由 glass-measure 同步玻璃层位置和分离圆角，只采样明确标记的装饰。用 audit-glass-surfaces.mjs 分别验证胶囊、tiles 和无 WebGL 回退。检查首次关闭不留空、上一项、下一项、关闭、Esc、切换途中反向和列表收起中间帧。 |
| Toast | `MobileGlassToast` | 通知支持 description 和 action-label。单条使用 v-model，连续事件额外传递递增的 sequence，同一编号可更新上传进度。只承载非阻断反馈。当前页保存、选择和校验反馈用 `showMobileNotice`（`@mobile-core/mobile-notice`），`MobileWorkspace` 复用同一通知组件和计时队列，隐藏页面即清空。关闭玻璃或无宿主时回退系统提示。跨页、系统返回和权限提示保留平台处理。检查安全区、关闭按钮、操作、自动隐藏和滑走。 |
| Date Reel | `MobileGlassDateReel` | 日期、时间或组合。检查月底、闰日、方向键、minuteStep 与三个时间预设。原生采用 picker-view。 |
| Sweep | `changeWithSweep` 来自 `@mobile-core/glass-sweep` | 在动效页切换方向，检查过渡结束和降级时状态只更新一次。 |

## 源码和渲染边界

1. 运行 `node scripts/audit-mobile-glass-source.mjs ../liquid-glass`，按已检出的仓库核对 `src/components/liquid-glass`、`controls`、`src/docs/demos` 和 `skills/liquid-glass`。记录版本与本地差异。检查独立文件及实验示例，入口 index.ts 并未导出所有控件。上游代码仅作对照，避免写入它的工作目录。
2. 稳定入口为 Pro 的 Mobile 组件。业务页面持有数据、权限和路由。H5 组件通过 `web-glass-provider.ts` 的 GlassRenderer 接口请求渲染器，禁止跨层导入 vendor、React 或官方示例。原生端不依赖该入口。沿用已有控件的 v-model、事件、焦点、系统返回与销毁约定。
3. 当官方 Vue 版本实际可用，先隔离验证它的挂载和卸载、Vapor 编译、键盘与减少动效，再按功能替换 provider 或 Mobile 组件内部实现。用同一上游版本和业务数据跑相同脚本，保留可回退路径。未验证的 API 不预先写进应用。
4. Lens、Layer、Popup、Gather、Wave 是共享能力。分别在分段切换、输入清除、锚点菜单和 Sweep 中检查，避免把内部工具重复计成独立业务控件。记录未复现的效果，包括原生降级和未覆盖的变体。

## 渲染与暗色

- H5 复用上游 MIT TypeScript 引擎及 controls/glass 控件渲染器，Vue 适配手势和状态。锚定菜单复用上游 createMorph，滚动数字由上游 REEL 驱动，弹层内容、提示、输入和折叠由移动组件管理。保留字形与文字层。H5 的整页 Sweep 在本地临时绘制当前视图，仅用于无敏感内容的展示页。不得在凭据、个人资料、业务详情或地图上启动。普通卡片只读取父容器装饰背景。
- 原生端以可操作、可读、系统返回和安全区为先。Android 支持的底栏沿用 AGSL。开关在可读写画布的 Vapor 环境使用本地镜片，其他控件按平台支持情况选择绘制或原生样式。鸿蒙和小程序不依赖 DOM、WebGL2 或 React。组件与 Web 端的动画可以不同。
- 跟随系统、手动亮色、手动暗色都要检查。暗色用深灰轨道、提亮的选中块和高对比文字。使用宿主的主题色与前景色。检查禁用态、浮层、滚轮、表单光标、清除按钮、勾形和玻璃开关。关闭玻璃、减少动效、减少透明度及缺少 WebGL 时继续提供基本交互。
- 变更后运行控件预览及应用回归。记录环境、尺寸、主题和渲染器。浏览器模拟、工程准备和真机验收分开记录。

## 逐项对照与交互验收

- H5 菜单在根节点弹出后，图标、文字和分隔线按绘制层的 `data-glass-tone` 选色。必须测暗页上的浅色菜单。选项列表在卡片内部留出 6px，测量正文时排除留白，防止缩小两次。运行 `node scripts/audit-glass-variants.mjs dropdown-menu-group menu-options menu-sides dropdown-menu-stretch`，对比菜单及选项位置、尺寸、文字和图标。
- 多组共用工具栏时，最外层用 `MobileGlassToolbar` 设置读屏名称和方向，单组直接用 `MobileGlassButtonGroup`。使用 `size="lg"` 提供 48px 组高。图标按钮保留可访问名称，只有配置 `reveal` 的文字才在指针和键盘聚焦时展开。不要给菜单内层另加玻璃阴影，整个带内边距的外框只绘制一次。
- 对照服务就绪后运行 `node scripts/audit-glass-toolbar.mjs`。验证横向、竖向、跨组和菜单的焦点顺序，逐项测量触摸时的宽度、中间帧、约 1.2 秒停留和收起。减少动态效果下仍能读到文字。验证禁用首尾不可操作、文字展开不裁边，返回页面后再次检查。不把 H5 的键盘、WebGL 结果外推为原生真机结果。


1. 使用文首固定提交，逐个打开官方组件及所用的共享层。Switch、Checkbox、RangeSlider 在 `controls`，输入和搜索共用 `glass-layer.tsx`，菜单、选择器和浮层共用 `glass-popup.tsx`。对照实际示例的尺寸、材质、按压与松开参数。React 示例只在隔离环境运行。不要将 React 或示例依赖引入移动端。
2. 同一屏宽、主题与状态下并排检查官方示例和宿主截图。输入与搜索采用 48px 高度、16px 字号、0.74 覆盖度、3.5px 模糊和外投影，点击只点亮，不膨胀。检查空值、输入、清除水滴、键盘焦点、校验错误和暗色。密码、账号与业务内容不得进入背景采样。
3. 运行 `node scripts/preview-mobile-controls.mjs glass`，另开终端运行 `node scripts/audit-mobile-glass.mjs`。已安装 Chrome 时可设置 `GLASS_CHROME=1`。查看 `artifacts/glass-controls` 下的逐项截图。测试勾选、禁用、重复操作、取消拖动、菜单返回、滑动确认、闰日及减少动效。徽标和卡片是展示组件，检查动态文字与背景，避免虚构点击动作。
4. 在三个应用中复测总开关的按住、横拖、取消、关闭后重新开启和键盘操作。真实工作流还要检查登录清空与记住账号、搜索、业务表单嵌套选择、底栏、返回和恢复滚动。弹层不得在按下与松手之间因焦点变化挪动按钮。测试数据与网络写入使用隔离环境。
5. 无敏感内容的体验页可使用上游 Sweep。业务页只在当前页面叠加折射过渡，不抓取上页画面。前进、返回、原地换页、重建页面和快速反向操作均需检查，减少动态效果时直接切换。保留原生系统返回。
6. H5 的短选择列表、下拉菜单、提醒浮层和更多菜单分别检查 select、stretch、morph 和 grow。核对锚点及弹层两处画布、按下时的折射、展开中间帧、选项依次显现及收回后的清理。检查快速退出再打开、子菜单、减少动态效果和嵌套表单。背景只取颜色，不抓取业务页。原生端验证各自的触摸与浮层实现。
7. 自动化断言通过后仍须逐图检查。记录可见差异和平台限制。未对照的状态、交互或真机不可标记为通过。

### 提醒浮层与分组联想

在两个本地预览均已启动后运行 `node scripts/audit-glass-popover.mjs` 和 `node scripts/audit-glass-completion.mjs`。对照标题、说明、选项与 SVG 的边界，逐项选择再打开。检查窄屏及减少动态效果时的关闭操作，使用 `node scripts/audit-mobile-glass.mjs` 检查中文补全、切换范围和清空。

### 分段切换

H5 的 `MobileSegmented`、目录分类和外观选项由 `web-glass.ts` 绑定 `vendor/liquid-glass/glass-lens.ts`。Vue 维护选中值，镜片只读取直接子项的 `aria-pressed` 和实际尺寸。保留无 WebGL、关闭玻璃和减少动态效果时的静态选中背景。底栏继续使用宿主导航手势。上游 Vue 组件可用后，先在渲染器边界替换，再运行以下两类对照。

- 动态字典默认交给 `MobileSegmented` 根据容器可用宽度、字号和标签长度判断。2 到 5 项能排成一行时启用镜片。窄屏、大字和长标签需要换行时保持逐项点击。检查容器缩小、恢复、修改字典后选中值不变，镜片没有重复挂载。
- 对照截图时将外层 iframe 放在整数坐标，保留控件本身的亚像素坐标。测试时钟只控制 JavaScript 时，另将官方高亮的 Web Animation 定位到相同经过时间，保留原有缓动曲线。分别核对文字变色和 140 ms 背景淡出、取消反向恢复。
- 在双侧预览中运行 `node scripts/audit-glass-tabs-motion.mjs`。逐项核对浅色和暗色、横排和竖排、纯文字和图标。按住未选项 100 ms 后镜片从指尖生长，松手才提交。取消时镜片原地收回。拖动、停稳、快速反向和方向键都要核对选中项、镜片边界、光照及文字。用截图判断观感，并单独报告边界与颜色差异。
- APP 的公共入口是 `useNativeGlassTabs`，由 `glass-tab-model.ts` 负责计时和弹簧，`native-glass-tracks.ts` 负责 Canvas 绘制。只读取控件轨道。按钮继续提供原生文字、选中语义和无画布时的点击。不要把浏览器的 WebGL 或 DOM 依赖带到 Vapor，也不要将底栏或多行布局强制转换成这类分段。
- APP 在测量原生标签后，由 `native-glass-tab-ink.ts` 把本组文字与官方图标绘成覆盖率蒙版。折射时用蒙版参与位移、模糊和分色，落位时恢复清晰文字。原生按钮始终负责操作和读屏。标签换行、缺少路径、量字或绘制能力不足时，镜片放回文字下方。控件尺寸或标签变化后重新生成蒙版，禁止抓取业务页面。
- 分段镜片落位时按官方 GlassLens 的非按钮分支处理。沿切换方向进入目标尺寸的 6% 范围后，使用 GLOW_BRIEF 与选项系数 0.45，按住或取消时不能触发落点亮光。镜片投影随按压强度消退。深浅主题分别按实际前景色生成字形蒙版，主题变化清除缓存。用局部轨道和文字模拟柔和反射，保留与网页环境反射的差异说明。
- 运行 `node scripts/audit-glass-native-tabs.mjs`，再加 `--harmony` 检查两倍密度。对齐官网选项尺寸后，用同一时钟比较长按、拖选、取消和快速反向的选中值及透明度超过 120 的边界。边界容差 1 个逻辑像素。检查真实可见文案和项目图标间距，勿把隐藏的其他语言计入。对预设轨道以外的窄屏，补测纵向滚动、第二指、禁用、减少动态效果、关闭玻璃、目录与显示模式。APP 模板宿主不代表真机合成，需另验图标、文字折射、触控时延和帧率。
- 反向切换后检查 96、240、384、576 ms 的行进、落点、余光和收尾。自动化按官网示例的背景及小数像素起点摆放，分别保存控件截图与独立镜片画布。镜片在非全透明区域计算预乘 RGBA 通道平均绝对差，控件按整图 RGB 对比。两者分开报告。对比改前和改后时保持相同的布置、时钟与主题，不能用镜片轮廓通过替代视觉检查。用 GLASS_TABS_RUN 指定 artifacts/glass-controls 下的独立记录目录。
- 两套录制完成后在同一个 GLASS_TABS_RUN 目录运行 `node scripts/audit-glass-tab-frames.mjs`。它对 120 组独立镜片与整个控件分别统计，检查 180 个时刻的选中值和图层，要求镜片区域重合度至少 97%，落点、余光和消退的预乘 RGBA 平均差不超过 2 / 255。该阈值沿用轨道自动回归标准，不能代表官方认可或整个页面一致。仍需人工对照控件与真机。
- 同样的两种密度分别加 `--no-ink`，模拟缺少量字能力，核对按钮仍能点按和拖动。双侧统一尺寸、设备像素比及字体栈后，再比较普通模式和回退模式。将选中值、前后图层、镜片边界和截图色差分开记录。出现文字截断时保留原生文字，不用整组缩放来消除色差。
- `MobileGlassIcon` 在启用玻璃样式并指定 `glyph` 时，H5 和 APP 共用 `glass-glyphs.ts` 的路径、24 单位视框和 1.5 线宽。APP 用 `image` 和 SVG Data URL，按主题和选中状态传入已解析的颜色。缺失路径、未解析的颜色和图片加载失败时回退业务字体。保持图标与文字间距，别用相近的业务图标代替已有的官方图形。检查 `scripts/tests/native-glass-glyph.test.mjs`，在真机另验鸿蒙位图缩放和亮暗切换。
- 在三个工程的体验页用 `scripts/audit-mobile-glass.mjs` 触控复测。按住「月」时保留「周」的里程，取消后恢复原高亮。将「周」拖到「月」才更新一次数据。检查连续切换与关闭动效。Android、鸿蒙的原生渲染需要独立取证。

### 玻璃按钮滚动回看

H5 保留官方 GlassLayer 的最后一帧，控件离开可见区域时暂停绘制、释放手势。引擎会跳过绘制参数未变的帧，不能在离屏时单独清空画布或删除已绘制标记。销毁时再释放图层。检查日期滚轮下的三个快捷按钮，在同一位置连续滚出再滚回。用 `scripts/audit-mobile-glass.mjs` 检查两侧着色按钮和中间透明按钮的可见像素，再点按并核对滚轮与文字。仅检查画布尺寸无法发现返回后变空的问题。

### 下拉和表单实测

以 [Select 文档](https://liquidglass.onemorethink.dev/docs/select) 和本地 `src/docs/demos/glass-select-basic.tsx` 为基线。记录两边的实际尺寸。默认字号下触发器高 48px，左、右内边距 20px、16px，文字 15px。弹层与按钮等宽，间隔 12px，外圆角 24px，列表内边距 6px。单行选项高 40px，圆角 16px。禁用项透明度为 0.4，不能触发选择。长文字、放大字体及可访问性设置允许增高。

选中后重新展开，当前行保持 600 字重，亮色使用 8% 黑色，暗色使用 12% 白色。触控移开后仍要看得出选中了哪一行。移动端额外保留右侧的 `MobileSelectionMark`，固定占位 22px，不改变文字区宽度。单选仅当前行显示品牌色勾，不阻止收起。多选保留空圈，选中后填色并居中显示勾。点击整行切换，图形不单独获取焦点。减少动态效果时直接切换。方向键跳过禁用项，触摸清除或按 Delete、Backspace 只清空当前字段，保留所有选项。清空后不高亮第一项。必填校验独立于清除操作。运行 `node scripts/audit-glass-select.mjs`，分别在两个前台示例中打开 Express 并比对尺寸、实际绘制色和截图。再运行 `node scripts/audit-glass-selection.mjs`，在体验页「输入」中检验 `MobileMultiSelect` 的搜索、逐项取消和清空，以及 `MobileMultiChoice` 的确认和放弃草稿。业务页复测钓友集举报与司机端费用项目。用 `node scripts/audit-glass-water.mjs --species` 在隔离的发帖页检验鱼种多选、回填和取消，不发帖。

日期、时间、地区、多选和长列表仍从底部弹出，保留标题、遮罩、安全区、搜索和返回手势。短列表在字段旁展开。二者共用面板材质及 GlassPopup 的展开和返回节奏。抽屉从底边起步，不把触发器当成定位点。H5 使用 GOOEY 弹簧采样并支持减少动态效果，原生分支用平台过渡近似。运行 `node scripts/audit-glass-water.mjs`，在钓友集本地测试页检查浅色、深色和窄屏的选中、清除、地区搜索、日期取消与确认、时间回填、关闭后滚动及底栏两个按钮的边缘。使用隔离数据，避免实际提交。

司机端启动隔离 H5 服务后运行 `node scripts/audit-glass-exception.mjs`。脚本默认连接本机端口 18772，使用司机端测试数据，检查关联运单、异常类型、发生环节、时间、长文本与金额。勿提交真实报备。对照弹层的按压、展开、停稳和收起，核实回填值和底栏可达性。页面级测试必须与体验页一起执行。

### 本地双侧对照

`scripts/preview-glass-reference.mjs` 从官方检出目录读取 React 示例，在独立目录编译。左侧与右侧各自拥有页面、样式和渲染器。业务包不依赖 React。目录更新后运行源码清点，检查新增组件和示例。下列命令从主仓根目录运行，先按需准备隔离依赖，随后分别启动两个服务。

```powershell
npm install --prefix artifacts/glass-controls/upstream --no-save --no-audit --no-fund esbuild@0.25.12 tailwindcss@4.3.5 '@tailwindcss/cli@4.3.5' react@19.3.1 react-dom@19.3.1 '@hugeicons/core-free-icons@4.5.0' '@hugeicons/react@1.1.11' '@ui-sdk/core@0.1.0-beta.13' '@ui-sdk/react@0.1.0-beta.13'
node scripts/audit-mobile-glass-source.mjs ../liquid-glass
node scripts/preview-mobile-controls.mjs glass
node scripts/preview-glass-reference.mjs ../liquid-glass
```

[双侧对照](http://127.0.0.1:18780/#select) 默认打开选择器。官方单个组件可能有多个示例，右侧为项目共用的 React 适配示例，业务场景另行验证。只检查编译时在官方路径后加 `--check`。两个服务都可用时运行 `node scripts/audit-glass-select.mjs` 对比两侧亮暗主题的触发器、弹层、选项和回填。结果保存在 `artifacts/glass-controls/select-parity.json`。尺寸断言、示例加载、组件交互、肉眼对照和原生实测分开记录。

### 在同一背景上比对控件

用 [Input](https://liquidglass.onemorethink.dev/docs/input)、[Select](https://liquidglass.onemorethink.dev/docs/select)、[Card](https://liquidglass.onemorethink.dev/docs/card) 和本机检出的源码核对。先看同宽、同色、同背景的独立控件，再看子仓真实页面的组合。记录各自的字体、内边距、焦点、按压、动画中间帧与回填。组件目录、示例目录、应用内流程、设备实测分别列出。

- 启动双侧预览后运行 `node scripts/audit-glass-pairs.mjs`。官方代码只进入左侧临时 React 预览。右侧仅挂载 Pro 组件，保持可替换的渲染器边界。结果保存在 `artifacts/glass-controls/paired-controls.json`。两侧动效独立运行，分析运动帧时说明采样时刻。
- 开关使用 `glass-switch-model.ts` 的位移、释放判定与按压弹簧。同一处验收静止、轻点后抬升、长按、中途拖动、系统取消、快速反向切换、键盘切换和关闭后再开启。画布检查逐通道读取 RGBA，差值超过 2 的像素单独计数。均值取全部有内容像素的通道绝对差。保留原始数据和截图，超过阈值要查原因。均值小于 1、变化像素少于 1% 是本地回归报警条件，不代表像素完全相同。
- 滑杆与数字要同时响应。使用 `v-model` 预览，只有 `change` 写入字号等持久设置。区分浏览器接管纵向滚动和横向拖动后取消。前者恢复按下前的数值，后者保留最后选取值。用反向拖动检查数字滚动方向，按住直到各列可见数字与读数一致，不能只断言 ARIA 值。精简设置页没有字号控件，各工程都要检查体验页的提前提醒滑杆。
- 原生开关按像素覆盖率绘制不透明十六进制轨道，保留底色与主题色两次叠加。与折射共用一次画布读回。其他颜色保留平台解析。改动时跑 `node --test scripts/tests/glass-switch-rail.test.mjs`，再跑 `node scripts/audit-glass-native-tracks.mjs --canvas --switch --compare` 和 `node scripts/audit-glass-native-tracks.mjs --taps`，两条对照命令各加 `--harmony` 再测一遍。用同一时钟下的官方原图检查边缘透明度、轮廓重叠和逐帧误差，单列误差增大的帧。浏览器运行 APP 画布代码只能验证算法，真机还要检查触控、画布合成和帧率。
- 开关短按用 `node scripts/audit-glass-track-motion.mjs --taps`，另跑 `--colors` 覆盖四个官方配色。两套主题均测一帧内松手、按住 48ms、松手后 96ms 反向和减少动态效果。比较解码后的画布与最终开关值。H5 粗指针的触摸高度为 48px，保持原轨道尺寸，检查上、下、左、右边缘的精确命中。按上沿再竖滑应滚动，取消时恢复原状态。用 `node scripts/audit-glass-track-preferences.mjs` 切换 WebGL、软件画布和辅助显示。开启减少动态效果时保留静止滑块和接触高光，检查画布白色面积，不能只测隐藏的备用滑块。
- 在本地双侧预览运行 `node scripts/audit-glass-track-motion.mjs`，亮暗主题分别在普通和减少动态效果下运行。对开关、滑杆记录按压、移动、释放，对方形和圆形复选框记录按压、释放，每阶段取 7 帧，共 280 组。检查指尖光照和勾形绘制，不能只比较松手后的外观。再执行 `node scripts/audit-glass-pairs.mjs --slider-only --fixed-clock` 并附加 `--canvas2d` 复测。新手势应包含点在滑块之外且不移动手指的情形，玻璃追上手指时应亮起，按压高光应保持在接触点。受控时间仅用于两侧同一时刻的像素比对，不能代替真实触屏响应和帧率测试。
- APP 端运行 `node scripts/audit-glass-native-tracks.mjs` 和加 `--switch` 的版本，检查按住、取消、释放、禁用和减少动态效果。模式 0 也可能持有原生绑定，卸载时需要释放。这个浏览器夹具只验证 APP 模板、事件和布局。用 Android、HarmonyOS 的 Vapor 编译日志和样式字节码另查多选行、双操作输入框和滑块的样式是否保留。跨端状态类直接放到目标节点，避免依赖原生编译器不支持的后代选择器。真机另查触感、键盘、阴影与折射。
- APP 开关、滑杆、圆形和方形复选框共用 `glass-track-optics.ts`、`native-glass-tracks.ts` 和 `glass-track-raster.ts`。只读取自身局部画布，禁止读取页面。原生工程只为镜片引入上游的纯物理与配色模块。画布首次绘制成功后再隐藏基础轨道，不能同时挂载第二层原生折射。画布读写失败、系统不提供画布时需恢复独立可用的基础控件。触点从轨道进入镜片后锁定高光位置，停顿后松手要检查弹簧回位时间。
- 启动双侧预览后运行 `node scripts/audit-glass-native-tracks.mjs --canvas --compare` 检查滑杆。分别添加 `--switch`、`--checkbox` 和 `--circle` 检查开关和两种复选框。四条命令再各加 `--harmony`。两档布局以 1×、2× 画布模拟，每种主题核对按下、松开各 7 帧，滑杆和开关另测移动 7 帧，共 280 对。逐帧报告有内容区域预乘 RGBA 的每通道平均绝对差及半透明度以上区域交并比。本地回归报警线为平均差超过 2 或交并比低于 97%。另查两侧按压高光、轻微抖动、换色、读回失败及多指取消。保留原始截图，单列设备连接情况、原生编译与设备实测。模拟通过仍须在设备检查卡顿、裁切、内存与回位。
- APP 滑杆由系统控件接管数值、键盘和滚动。画布只做显示，不能抢手势。到达两端后重测回拖、取消和单次提交。复选框检查首指、多指、禁用、两段勾线与取消后的复位。至少检查 18px、20px、22px 三种尺寸。子仓品牌色传入 `var(...)` 时先读取页面当前配色。分别用相同字面色和变量色检查图像一致，再换肤确认重绘。独立主题页面也应显式传递轨道的亮暗色。将原始帧、编译结果、真机表现分开记录。
- 用 `node scripts/audit-glass-track-preferences.mjs` 检查同一页面实时切换系统偏好。H5 减少动态效果仍需保留玻璃轨道、指尖光和手势，跳过弹簧。WebGL 的指针重照明由上游运行时唤起，仅数值、尺寸等变化需要强制重绘。Canvas 2D 另行触发刷新。强制颜色和高对比度回到实色。复选框有玻璃层时让指示器接收按压，整行处理点击，避免触点绕过玻璃层。实色模式以屏幕坐标点按指示器中心，确认父按钮只切换一次。
- 日期滚轮用 `node scripts/audit-glass-reel-motion.mjs` 在双侧预览检查跨年、多列依次启动、连续改选、闰日、分钟循环、年份回弹及减少动态效果。用选中条窗口内的数字和偏移校验，避免只读取预先更新的无障碍值。快捷操作两侧使用 tinted，中间使用 clear，保留手机点击热区。业务体验页逐个核对玻璃按钮画布 `data-glass-paint` 与菜单触发器 `data-glass-ready`。搜索结果重新排序时，Uni 按钮位置 ID 变化需重建对应节点，并检查浏览器是否有运行时异常。
- 用 `node scripts/audit-glass-button-preferences.mjs` 在同一页面双向切换系统偏好。减弱动态效果时普通按钮、徽标保留静态玻璃，长按前后的画布像素、尺寸和位置不变。高对比度、强制颜色或减弱透明度优先使用实色，恢复时每个可用按钮只挂一层画布。
- Card 默认圆角 28px、3px 模糊、亮色 85% 白色和暗色 62% 深灰。独立 Input 保留官方投影。紧凑表单中，仅外卡片使用完整双层投影，字段缩短投影以免盖住下一行。多行编辑是 Pro 对 Input 的扩展，沿用 48px 单行输入的边缘尺寸和 24px 圆角。只允许采样显式声明且对辅助技术隐藏的装饰背景，排除用户输入、账号、运单和页面内容。
- 比对 Card 动态示例时，先检查画布随背景重绘，再将两个独立动画同步到第 3 秒比对。下拉菜单居中示例使用 `over="center"`，展开后 176px 宽、选项高 40px，危险操作前有分隔线。Select 保持与触发器等宽和 12px 间距，空值首次打开不得暗示已选第一项。
- 搜索在 393px 视口的示例应为 353 × 48px。用单个及多个结果检查输入前后宽度、分类筛选、触控选中与清空。表单错误提示的间距和配色只作用于提示。保留业务关闭、系统返回、无障碍焦点和窄屏滚动。
- 运行 `node scripts/audit-glass-cargo.mjs` 和 `node scripts/audit-glass-exception.mjs`。覆盖司机端卸货打卡和异常报备，检查净重、毛重、皮重、时间选择、长说明与运费。按 393px 亮暗色与 320px 减少动态效果检查。与大型构建错开，尽量使用隔离输出，留存失败日志和重测结果。仅生成原生项目或模拟视口时不标记真机已通过。

### 混合表单与费用弹窗

- 在真实页面里同时观察金额和日期、商户和支付方式、备注和上传按钮。子仓的自定义分区用 `mobile-card-surface` 接入主仓卡片。外层卡片拥有完整投影，表单内的输入、文本域与选择框共用 GlassPopup 静止态光边和短投影。独立 Input 仍使用官方独立展示参数。不要把独立控件的大投影叠加到表单说明文字上。
- 对挂载到 body 的日历单独检查取消、确定、选中日和返回。用主仓的 `mountGlassControls` 挂载和清理独立渲染根，已在工作台树内的控件不可重复挂载。减弱动态效果时复核同一排输入与选择的填充色、圆角、等高和焦点。
- 启动司机端隔离 H5 后执行 `node scripts/audit-glass-expense.mjs`。用本地模拟账号与附件检查选择项目、金额、日期变更、支付、长备注、上传及移除和提交按钮禁用状态。保留亮暗色与窄屏截图，不提交审批。按页面分别保存对照，不能仅凭独立控件截图判定业务页通过。
- 费用项目用 11 个本地选项验证长列表抽屉。依次筛选到 1 项、0 项，再清空恢复 11 项。键盘视口不变时搜索框不得随列表高度跳动，重新打开必须能辨认当前项。独立搜索采用官方 18px 图形、16px 起始边距和 10px 文字间距，抽屉内复用表单短投影。
- H5 根抽屉会挂到 `.wd-root-portal`，脱离页面主题容器。通过 `.mobile-sheet--portal-glass` 复用页面字段的样式。用自定义多选的“添加其他随身物品”验证空值、输入、清空、再添加。玻璃绘制后量取 48px 胶囊和内层控件的零边框，确认输入底色没有遮盖镜片。分别检查 320px 的内置清空键和常规宽度的尾部按钮，关闭玻璃后恢复原有表单。
- 普通玻璃输入框有值时显示清空键，金额为 0 也可清空。密码、验证码、只读和禁用字段不自动添加。自定义尾部操作需显式启用 clearable 并检查两个触控区域互不重叠。按下清空后检查模型与原生输入内容、焦点和再次输入。多行备注与清空热区分开，窄栏保留内置清空，宽栏单独显示。
- 用隔离附件验证提交按钮由禁用到可用再回到禁用。禁用时保留静态边缘和材质，不响应按下。可用时检查按下放大、取消回弹和像素变化，避免真正提交审批。减少动态效果时验证静态按钮和可操作性。
- APP Vapor 滑动确认使用独立的 `trackId`，仅在支持 Canvas 2D、玻璃开启且无自定义图标时绘制轨道和镜片。只折射本控件的图层，画布失效时保留可操作的基础滑块。用 `node --test scripts/tests/glass-slide-model.test.mjs` 检查弹簧。运行 `node scripts/audit-glass-native-slide.mjs`，再加 `--harmony` 复测另一分支。两者均为浏览器模拟。检查按住时投影、反向拖动、换指及第二指取消、禁用、页面隐藏和重开、减弱动效下箭头对比度与无画布回退。真机单独核实触摸、帧率和留白。
- 对照滑动确认时运行 `node scripts/audit-glass-slide.mjs`，等待提示动画复位后，分别拖到中途、系统取消、短滑松手、滑到底、等待成功和复位。在两种主题下对照轨道、滑块、色带和画布的实际尺寸。用 `node scripts/audit-glass-driver-slide.mjs` 在司机端隔离签收抽屉复验，取消和停留不得提交，完整松手仅有一次模拟请求。手机上必须滚到滑块让画布激活后再测页面宽度。原生端和减少动态效果的回退路径单列。
- 只包含固定内容的抽屉可用 `fit-height` 指定含标题、把手和底栏的所需高度，底部安全区由公共组件计算。显式传入 `snap-points` 时按调用方档位。单项菜单沿用工作台的 `MobileInlineLabel` 与 20px 图标，避免使用半屏空白。
- 日期用 `node scripts/audit-glass-spot.mjs 348 light --calendar-fit` 验证。补测 320 暗色、393 竖屏和 812 横屏。先量日历首末行位置，再点选六周月份的月底，确认后重开，键盘换月并取消。横屏保留切月和星期栏，日期区域可滚动。底部按钮在所有状态下保持可用。
- 时间滚轮对照五列尺寸、预设回填、方向键与步长。日期日历和时间滚轮各自验证，不能互相代替。双侧预览运行 `node scripts/audit-glass-interactions.mjs` 复核按钮组、滑动确认、多级菜单、对话框、折叠面板、轻提示、轮播及转场。记录仍有差异的图标、位置、运动过程与平台。

### 双侧示例与真实设置页

- 布尔偏好直接使用 `MobileGlassSwitch` 并提供稳定的可访问名称。不要在开关外再套按钮或手绘滑块。远程保存期间反馈目标值、提示保存状态并锁住重复提交。失败后读取服务端已确认值。用隔离数据核对点击、键盘、拖动各只发一次请求，取消不发送，失败重试只读。验证脚本等待 `role=switch` 的 `aria-checked` 变化以及禁用状态解除。

- 先运行 `node scripts/audit-mobile-glass-source.mjs ../liquid-glass`。将官方 docs/demos 的每个文件与 Pro 的配对入口逐项核对。当前是 59 个示例，Counter 在 Tabs 示例中。新增示例也要在预览里加入相应状态与断言。
- 运行 `node scripts/audit-glass-visual-matrix.mjs` 双侧截取官方示例。另开隔离环境时，在启动参考站前设置 `GLASS_PREVIEW` 指向本地 Pro 预览地址，参考站和矩阵脚本使用相同的 `GLASS_REFERENCE_PORT`。不要以页面请求拦截替换站点来源。对照页可直接打开 `http://127.0.0.1:18780/?demo=switch-colors#switch`。切换时保留对应的源码和变体地址。核对示例区与外层预览底色，保留 560px 示例高度和控件位置。可追加 `dark glass-card-basic glass-date-reel-basic` 单独检查。先验证卡片实时重绘，再对齐背景动画时间。滚轮待五列停稳后核对值，不将异步动画中的中间帧算作静态差异。原图和测量结果保存在 `artifacts/glass-controls/matrix`。
- 轮播轨迹执行 `node --test scripts/tests/glass-carousel-motion.test.mjs` 与 `node scripts/audit-glass-carousel-motion.mjs`。再加 `--early` 运行第二轮，把点击放在下一帧前 1ms。两轮都要检查首个可见位移和上一段动画尚未完全停止时的首尾跳转。双侧预览开启后，按同一时钟对照横竖、明暗、换页、反向、六页跳转。量卡片和玻璃边缘的实际位置、透明度与缩放，不能用页码或底下的 swiper 位置代替。普通模式中容器先落位，卡片按上游弹簧继续减速。减弱动效应立即落位。H5 的 CSS 位移和画布采样只在 Web 渲染层使用，APP 真机需另测。
- 下拉框动效运行 `node scripts/audit-glass-select-motion.mjs`，键盘运行 `node scripts/audit-glass-select-keys.mjs`。用独立页面分别点开、选中、重开和点空白关闭，两侧共用取样时刻，避免另一侧的触摸让官方列表失焦。比较列表与每行透明度的乘积，并量每个可见行的位置及宽高。禁用项在入场前不可见，入场结束后透明度为 0.4。松手时不可再叠加通用按钮的固定透明度。验收选中勾时等列表、整行和勾号都显示完全，确认末项已稳定，保留右侧留白。检查 Home、End、PageUp、PageDown、同字母循环、输入法组词、Esc、删除及触摸回填。长列表搜索、动作菜单和多选要分开测。
- 用 `node scripts/audit-glass-carousel-arrival.mjs` 同步官方与 Pro 的可见回调。横向、竖向各查明暗两种，比较初始上浮、分离、图标显现与回稳。分离期间只能显示一层玻璃，注意 uni-app 会把 CSS 中的 canvas 标签改写成 uni-canvas。动态添加的原生画布用属性选择器。加 `--interrupt` 验证动画中途触摸，加 `--interrupt --hold` 验证按住、取消、恢复与重试。还要从应用内先点方向按钮再点分页，前一个按钮失焦不能移动当前触区。静态对照等两侧入场标记消失后再截图。
- 运行 `node scripts/audit-glass-carousel-fit.mjs` 核对 H5 横竖轮播的 16px 间距和分数像素居中，检查窄屏、来回缩放、取消滑动和双向切换。官方默认手动停在首尾，自动播放从末张回到首张。需要手动循环的场景显式传入 `loop`。纵向首尾箭头仍能聚焦，边界方向标记 aria-disabled 且透明度为 40%，点按不应中断自动播放。在分页点按 Home、End 或方向键，核对焦点框跟随选中项，手指轻触不应显示键盘焦点框。触摸自动化前记录鼠标位置，分别验证悬停超过一个播放周期仍停在本页、移开后续播。用 `node scripts/audit-glass-select.mjs` 和 `node scripts/audit-glass-selection.mjs` 分开核对官方单选及移动端扩展。右侧勾固定占位，多选逐行反馈。需检查筛选、清除、取消、重开和减弱动效。
- 启动官方与 Pro 联动预览后，依次运行 `node scripts/audit-glass-pairs.mjs`、`node scripts/audit-glass-interactions.mjs` 和 `node scripts/audit-glass-variants.mjs`。最后一条可带示例名，例如 `button-pull dialog-alert sweep-options`。逐项看亮暗色、初始态、按下和操作结果。弹层中的同名操作应限定在弹层内，检查禁用、取消与回焦。
- `MobileGlassBadge flow` 使用共享的 `glass-badge-model`。默认 64 × 22，`speed` 表示每秒移动的文字周期数，`paint`、`ink` 和 `dotColor` 分别是底色、文字和分隔点。无障碍标签只读一次。推荐标记不拦截列表点击和滚动，关闭玻璃时保留业务原有静态标签。禁止把价格、禁钓、运单进度等关键信息放入滚动文字。APP 只绘制徽标自身，离屏暂停，画布不可用时显示正文。H5 无 WebGL2 时检查 CSS 回退。
- 启动官方并排预览后运行 `node scripts/audit-glass-badge.mjs`，加 `--harmony` 再跑一次 2×。检查六种颜色、两套外观、减少动态效果、恢复、离屏和卸载。`--verify-only` 可复查已有数据。验收用独立计时原帧，同时保留对齐文字位置的重绘供排查。两种倍率均在 Chrome 中模拟 APP，设备端需另验。
- 运行 `node scripts/audit-glass-material.mjs` 对照玻璃反光和徽标。透明按钮只取同一行、明确标识为有色按钮的 CSS 纯色及几何外形。不要把表单、文字、图像或整页截图放进材质。改变相邻按钮的颜色后应有过渡，替换标签和渐变后比较解码后的 RGBA 通道。再检查移除、恢复和跳过按钮的状态。徽标在减弱动效时居中文字，无高对比限制时保留静态镜片，强制颜色或减少透明度优先使用普通文字。轮播卡面取样范围须排除步幅中的间隔。
- 对照 Button 拉伸要拖过边缘，测量位移和松手复位，并验证禁用拉伸的对照项。主开关在每个应用的外观设置里另测短按、长按、半程拖动、取消、释放和键盘。记录渲染路径，分别保留 WebGL2 和强制 Canvas 2D 的连续帧。静态截图、帧数和控件尺寸都不能单独证明动效一致。
- 对照开关、勾选框、滑块时再跑 `node scripts/audit-glass-pairs.mjs --canvas2d` 和 `node scripts/audit-glass-pairs.mjs --canvas2d --dpr2`。只在 Pro 窗口禁用 WebGL2，核对实际渲染标记。官方窗口保持 WebGL2。分别记录原始 RGBA 差与黑白背景合成后的通道差，半透明像素反预乘会放大原始差。合成通道差超过 2 的像素应低于绘制区域的 1%，原始平均通道差应低于 1。单独运行无参数命令验证原始 WebGL2 路径。不要用备用路径的判据放宽 WebGL2 检查。
- 原生开关按首个触点标识跟踪拖动。检查第二指按下、移动、抬起或取消均不抢占首指，纵向滚动取消切换。用真机区分原生触摸和浏览器指针事件的结果。
- 共享交互由 mobile-core 维护，H5 联动示例仅承载官方示例内容。颜色选择器要能回填，不能出现色值文字替代色块。三项弹窗自上而下显示主要操作、次要操作、取消。记录每次对比未消除的差异，不用示例通过代替应用内验收。

### 业务按钮和地点选择

- 业务页使用 `MobileAction`、`MobileGlassMenu` 和 `MobileGlassButtonGroup`。只在用户需要做出选择时突出主操作，菜单项和对话框底部保留轻量操作。H5 着色操作保留指针高光和缩放，限制长按产生的亮度，避免再叠加整个按钮的透明度。对照示例保持上游参数。
- 用 `node scripts/audit-glass-spot.mjs 348 light --providers` 在信息流打开地址，复测复制、两种地图及其网页版，收起后重开。加 `--long-place` 检查长地名，另测 320 暗色和减少动态效果。每个动作前先检查底栏、滚动区和命中位置，禁止依赖自动滚动来掩盖按钮被遮挡的问题。测试拦截地图跳转和剪贴板，只核对地址。
- 业务页面有内容增减时用 `fit-height` 调整初始停靠位置，已手动拖到其他档位时保持用户选择。Vue 抽屉程序化更改高度还需检查实际内容区底边，不能只读取停靠比例。

### 连续通知与子菜单

- 在同一主题、视口和文字下运行 `node scripts/audit-glass-layers.mjs`。保持官方和 Pro 两个预览服务运行，双侧同时检查通知，菜单单独操作和截图。跨窗口移动焦点会收起官方菜单。
- 抽屉内的通知与抽屉共用顶层。用 `node scripts/audit-glass-expense.mjs --receipt` 模拟识别与回填，逐次检查关闭按钮中心的实际命中、点击后表单仍在、金额保留。只检查通知是否可见会漏掉遮罩拦截。
- 同一通知连点三次，确认前后卡片独立。收起时每层缩小 5%，底边错开 10px。展开后标题栏占 54px，相邻卡片间隔 10px。检查收起、重新展开、清除全部、回到页面和继续滚动。
- 触屏向对应边缘滑动可关闭，反向滑动应回弹。H5 同时检查键盘 F6、Esc、页面隐藏与恢复，尊重减少动态效果。分别记录动画中间帧与结束位置，不能用动画中的宽度当静止宽度。
- 320px、393px 两种宽度检查子菜单没有裁切。真机另外核对系统返回、焦点、触控和安全区。不要把浏览器触屏模拟记作真机通过。

### 折叠面板

- 对照官方两种 Accordion。胶囊展开成卡片，上一项、下一项与关闭围绕各自中心缩放。分组卡片点标题展开，再次点按收起。快速反向时沿用当前高度和速度。H5 在玻璃层调用引擎的选择高光，避免对正文使用亮度滤镜。Vue 会保留关闭的内容，光斑半径取首次展开的自然高度，不能取收起时的标题高度。
- Android 和鸿蒙 Vapor 共用 `native-glass-accordion.ts` 和 `glass-accordion-model.ts`。原生适配只负责测量、排帧和样式绑定。测量标题与正文的自然尺寸，过渡时只约束外层。快速切换、转屏、业务列表变化或退出页面时要丢弃旧测量，避免回跳。标题过长时，胶囊单行截断，分组标题可换行。正文不能压住右上角的关闭按钮。三枚图标的可见圆盘为 36px，触区为 44px，首尾禁用项灰显且不可激活。
- 执行 `node --test scripts/tests/native-glass-accordion.test.mjs scripts/tests/native-glass-glyph.test.mjs` 和 `node scripts/audit-mobile-glass-source.mjs ../liquid-glass`。前者验证运动、失效测量和图标，后者核对上游贝塞尔曲线、反向时长和弹簧。分开记录浏览器截图、模拟模板、Vapor 编译和实机操作。原生半透明底色的高光不能作为 H5 WebGL 折射一致的证据。
- 启动双侧预览，运行 `node scripts/audit-glass-accordion-motion.mjs`。同时推进 CSS 过渡和脚本时钟。分别检查亮暗两套外观、标题与正文、卡片边界、三个独立按钮的缩放中心、透明度和着色器高光向量。同步时钟的截图只证明所采样的时点。
- 在三个工程的体验页实测点按、连续切换、收起、上下边界、减弱动效和滚动恢复。Enter 展开后等到过渡结束，再按 Escape，检查焦点是否回到同一个标题。多个折叠面板使用相同条目标识时，每个按钮只能指向自己对应的内容区域。

### 搜索范围与输入区

- 参考上游 `glass-search.tsx`、`glass-layer.tsx` 与 `glass-search-basic.tsx`。在 H5 的 `MobileGlassSearch` 上，空输入聚焦或鼠标停留默认 2 秒后展开可容纳的 2 至 4 个范围。每个圆形按钮直径 48px，中心间距 56px。范围状态和请求归 Vue，焦点与尺寸归 `web-search-scopes.ts`，弹簧和合并效果归 `web-glass-search.ts`。不要往普通业务搜索框注入示例数据。
- 选择范围后保持编辑焦点，空输入按退格键退出范围。确认范围标签、输入内容、行内补全与清除键互不重叠。外部数据用每层的 `search(query, signal)`，切换范围和卸载时取消请求。对同一范围去重，跨范围同 ID 要保留各自的来源。入口可调 `layersAfter` 与 `limit`。
- 对照页运行后执行 `node scripts/audit-glass-search-scopes.mjs`，检查分组切换、异步回包、退格、补全、长提示和减少动态效果。独立执行 `node --test scripts/tests/glass-search-model.test.mjs`。在 Pro 工作台的「体验液态玻璃组件 → 输入」中查找杭州，点选杭州东站，再清空。切换城市和站点时确认焦点、键盘和后续滚动。
- 用 `node scripts/audit-glass-visual-matrix.mjs` 采集双侧截图，`GLASS_MATRIX_DIR` 可指定独立目录。保留原始控件尺寸，同时对开关、勾选、滑杆、分段、滚轮、扫光、输入与搜索的可见部件比较坐标及宽高。输入框前缀和清除键必须分别保留空间。几何误差小于半个 CSS 像素也要检查材质、颜色和交互。原生 Vapor 端需另取实机证据，不能用 H5 搜索液滴代替。

### React 视觉基准与 Vue 适配

1. 视觉、材质、控件状态、交互和动画优先对照 bilalgursen/liquid-glass 的 React 源码和文档示例。页面扫光使用该项目的 glass-sweep。Vue 只作为实现参考和补充抽屉等 React 缺少的组件。发生差异时以 React 为准。适配时对照同版本 LiquidGlass-Vue 的 `src/site/ComponentDemo.vue`、`src/site/site.css`、`src/site/examples` 和 `src/components`。先在「体验液态玻璃组件 → React 示例」对比 59 个文档示例，再检查「移动场景」及业务页面。「Vue 参考」包含 25 个组件与 Sweep。运行 `node scripts/audit-mobile-glass-source.mjs ../liquid-glass ../LiquidGlass-Vue` 核对导出、版本和示例清单。
2. H5 由 `web-glass-vue.ts` 懒加载 Vue 实现，`web-glass-catalog.ts` 仅负责示例。组件库的原生 DOM、CSS 和 Vue 单例由 Pro 的 Vite 配置适配。业务仓使用 Mobile 组件，避免引入第三方渲染器。Vapor 不能运行 DOM、CSS 滤镜和 WebGL2，沿用原生绘制、手势和令牌并单独取证。保留普通外观、减少动态效果和高对比模式。
   - 桌面鼠标与手机触摸分开验收。H5 玻璃按钮对照 `glass-layer.tsx`，移入放大 4%，按下放大 8%，目标宽度最多增加 12 CSS px。跟光按缩放后的中心计算。鼠标从左到右移动、移出、拖出、窗口失焦及禁用后都要复查。触屏只验证按压、取消和回位，模拟触控时没有持续悬停。减少动态效果和禁用按钮保持静止。对话框内的操作沿用平面按钮，不得套用入口的放大动效。
   - 运行 `node scripts/audit-glass-spot.mjs 393 light --hover`，再分别加 `--no-webgl`、改用 `393 dark` 和 `320 dark` 检查降级、暗色和减少动态效果。将 `--hover` 换成 `--touch-feedback` 复测按下和取消。无 WebGL2 时保留 CSS 光斑和同一套弹簧，不能声称完成实时折射。对照工作台「移动场景 → 弹层」和司机首页实际按钮，记录静止、悬停、左右跟光、移出的画面和宽度。不要只量外层排版容器。
   - H5 的 Vue 抽屉沿用原有手势、吸附和键盘处理，借用 React 镜片引擎和 Vue 的普通移动背景绘制。升级 Vue 包时跑 `node --test scripts/tests/glass-renderer.test.mjs`，对照独立构建，检查首次打开没有额外 WebGL2 上下文、没有着色器阻塞、手柄和背景在拖动中连续，随后复测关闭与重开。
3. 卡片以官方天气示例的双行彩带检查边缘折射与透光。示例的天气数值固定，不访问定位或天气服务。业务卡片取真实下层内容，禁止给全站添加彩带。检查React 卡片浅色 85%、深色 62% 的色层、3px 模糊、28px 圆角、径向折射（深度 0.7、曲线 12）和零色散。长列表优先轻量材质，限制同时绘制的画布。
4. 玻璃复选框统一圆形。多选的整行负责触控和读屏，右侧指示器只绘制。单选保留右侧勾。勾选、取消时检查中心、高度、选中底色、清空、追加和重新打开。抽屉用 MobileBottomSheet，拖动把手切档，内容滚动与底部操作分离。锚定菜单和全屏流程保留原来的定位方式。检查拖动、关闭、父级滚动位置、键盘、安全区和系统返回。弹层只允许最上层的按钮参与玻璃融合。检查亮暗主题下抽屉、日历与滚轮的明暗是否一致，检查底部操作重开后没有变黑、裁切或透出下层按钮。自定义标题按内容高度排布，关闭触区至少 44 × 44，键盘打开后焦点进入指定控件。
   - H5 玻璃抽屉沿用 GlassSheet 的 24px 正文留白，视口不足 340px 时收至 20px，并避开两侧安全区。标题、搜索框、选中行和底部按钮共用同一边线。正文可用 `sheet-content-insets`，不要再给滚动容器叠加内边距。日历保留七列触区。只在材质层限制镜片横向溢出，不裁掉抽屉阴影和子菜单。检查抽屉宽度及表单内短菜单和触发器两侧是否对齐。减少动态效果时也要检查备用抽屉。
   - 在本地隔离预览运行 `node scripts/audit-glass-spot.mjs 348 light --point`、`node scripts/audit-glass-spot.mjs 320 dark --point --motion`，再去掉 `--motion` 复测。用 `node scripts/audit-glass-spot.mjs 348 light --cards` 以及 `320 dark --cards` 检查设置页主题选项、首行镜片和关开恢复。模拟地图返回，比较主次按钮变更前后的截图采样与文字色，确认画布不叠加。检查单选、多选、添加、重开及底栏间距。
5. 启动 `node scripts/preview-mobile-controls.mjs glass`，依次运行 `node scripts/audit-glass-react-gallery.mjs`、`node scripts/audit-glass-catalog.mjs`、`node scripts/audit-glass-vue.mjs` 和 `node scripts/audit-glass-selection.mjs`。本地钓友集预览用 `node scripts/audit-glass-spot.mjs 393 light` 及 `node scripts/audit-glass-spot.mjs 320 dark --date` 验证。记录实际截图、跳转、缺数据与未覆盖状态。编译及截图数量不能代替真机视觉验收。
