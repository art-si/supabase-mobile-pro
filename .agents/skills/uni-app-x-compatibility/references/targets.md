# 各端复测方法

## 可复查的上游实现

以下 DCloud 官方 [hello-uni-app-x](https://github.com/dcloudio/hello-uni-app-x) 样例来自 alpha 分支。分支会移动，文件的 Git blob SHA 记录在 sources.json。只借鉴验证方法。针对当前工程的微信作用域、登录状态和隐私处理另外实测。

- [按页截图](https://github.com/dcloudio/hello-uni-app-x/blob/alpha/pages/pages.test.js) 和[自动化说明](https://github.com/dcloudio/hello-uni-app-x/blob/alpha/自动化测试说明.md)按目标端等待控件出现，记录基线前核对系统安全区。每次先查真实页面，再更新基线。
- [按钮用例](https://github.com/dcloudio/hello-uni-app-x/blob/alpha/pages/component/button/button.test.js)检查 disabled 属性。自动化 tap 可能与触摸行为不同，所以同时断言第二次点击未触发请求、文案和背景有足够对比度。
- [输入框用例](https://github.com/dcloudio/hello-uni-app-x/blob/alpha/pages/component/input/input.test.js)与[定位用例](https://github.com/dcloudio/hello-uni-app-x/blob/alpha/pages/API/get-location/get-location.test.js)按平台区分能力。记录“无需测试”的具体条件，不可用时另测降级入口。
- [交叉轴对齐](https://github.com/dcloudio/hello-uni-app-x/blob/alpha/pages/CSS/flex/align-items.uvue)、[盒模型](https://github.com/dcloudio/hello-uni-app-x/blob/alpha/pages/CSS/box-sizing/box-sizing.uvue)、[文字对齐](https://github.com/dcloudio/hello-uni-app-x/blob/alpha/pages/CSS/text/text-align.uvue)分别对照容器、边框和文字自身。结合 [CSS 支持表](https://doc.dcloud.net.cn/uni-app-x/css/) 和 [text](https://doc.dcloud.net.cn/uni-app-x/component/text.html) 查当前模式。
- GitHub 连接插件搜索失败时可按明确的仓库、分支、文件路径读取。公开源码也可使用遵循系统代理的 HTTPS 客户端读取 raw.githubusercontent.com。核验文件路径和哈希。不可关闭 TLS、修改全局代理或把令牌写入工程。

## 尺寸复测

使用相同逻辑宽度、主题、系统字阶和文案。先核实 QA 脚本实际读取的构建目录、时间和特征选择器。静态文件拦截可能让测试打开旧包，即使地址栏显示最新开发端口。

1. H5 在真实按钮上使用 getBoundingClientRect 和 getComputedStyle，记录形如 `[{"x":24,"top":100,"width":342,"height":50,"radius":25}]` 的数组。微信使用自动化接口读取实际 button 的 size、offset 和 border-top-left-radius，记录为 `[{"size":{"width":342,"height":50},"offset":{"left":24,"top":120},"r":"25px"}]`。鸿蒙和 Android 用渲染树和截图交叉核实，按实际缩放比换算成逻辑像素。不要保存输入内容。
2. 同一组控件按相同顺序运行 `node scripts/compare-controls.mjs h5.json weixin.json`，脚本位于本技能目录。它只消除整组顶部的宿主偏移，保留组内垂直间距。圆角按矩形短边的一半封顶，任一差异超过 1 个逻辑像素时输出字段和下标并返回非零退出码。测试仅用于四角一致的控件。独立验收顶部安全区、不同角半径、文字基线、色彩和点击反馈。
3. 检查聚焦、显示密码、校验报错、请求中、恢复和大字状态。原生边框参与高度的方式可能不同，特别留意带描边的次按钮多出两个像素。改变键盘高度时重新核对滚动范围。先用空表单和本地虚拟数据，避免截图记录账号或密码。

## 图标和定位

- 单图标动作分别测可点击的 button 或 view、可见圆面和图形边界。微信虚拟宿主的宽高可能为 0，不能当作按钮。进入实际组件量最内层可见节点。用截图核对字形墨迹。旋转字体可能把基线差异变为横向偏移，优先使用直接绘制、镜像对称的图形。发送、不可发送、停止和多行输入都要测。
- 图标居中检查用 `node scripts/compare-controls.mjs --centers h5-arrow.json wx-arrow.json`。每端一份数组，每项为 `{"x":110,"y":100,"width":40,"height":40}`，x 和 y 是矩形中心，首项为圆面，其余为图标、热区等。只需与圆面垂直居中的输入框可加 `"axis":"y"`。每端单独检查，容差 1 个逻辑像素，零宽高直接报错。
- 地图分四项核验，分别是数据来源、底图渲染、定位许可和操作能力。微信的高德插件使用[静态图](https://lbs.amap.com/api/wx/guide/create-map/static-map)，不能直接运行浏览器版地图脚本。不要将微信原生底图混称为高德 JS 地图。使用静态图时按[接口参数](https://lbs.amap.com/api/webservice/guide/api/staticmaps)核对实际中心、宽高、缩放、投影和地理坐标系。完整保留来源和审图标识，排除留白点击，手势结束后才发送选点请求。地图密钥留在已有服务端。
- 微信需要平移缩放时，优先复用 Pro 的 MobileNativePointPicker 与 [原生 map](https://uniapp.dcloud.net.cn/component/map.html)。地图底图、地点查询、设备定位可分别接入，在隐私告知与验收记录中按实际供应商区分。按可用区域设置像素宽高，保留底部地图署名与系统安全区。地图图钉尖端要对齐中心，图钉不接收触摸。仅用户手势结束时读取 GCJ-02 中心点，缺失时用[组件作用域的地图上下文](https://uniapp.dcloud.net.cn/api/location/map.html)回读。忽略程序自动移动和过期回调。缩放按钮、真实拖动、双指捏合、自动化事件回放要分别记录。不能将光标拖动当作平移地图，也不能把注入的区域事件写成真机手势通过。
- 只有得到定位授权或用户选点后才显示对应位置。试验按住、移动、离开、松手、触摸取消、多指、搜索候选、定位拒绝、超时、位置过期和取消返回。确认前的草稿不能更改原有位置。开发工具虚拟定位和真机分别记录。

## 执行矩阵

| 对象 | 实测操作 | 通过条件 |
| --- | --- | --- |
| H5 | 320、375、440 竖屏及短横屏，亮暗、大字、低动态、长文本、长列表 | 记录 DOM 边界和截图，检查末项可达、内容不被吸底栏盖住 |
| 微信小程序 | 真实开发者工具打开目标构建目录，等待 currentPage 返回路径，再查元素和截图。使用稳定的组件 class 或 id 逐层选到实际 button。 | 批量遍历入口前先确认应用、路由和选择器，检测异常、空白、平台弹窗。检查胶囊、状态栏、圆角、按钮请求中、超时与重试。模拟权限和开发者工具虚拟位置单列 |
| Android | 核对 WebView 或 Vapor 实际渲染路径。已获授权时用测试设备，软键盘、返回、系统大字、三键及手势导航分别验收 | 系统已扣除的 Insets 不重复处理。用户未要求打包时保留缺项，记录已检的源代码或现有版本 |
| 鸿蒙 | 对照字节码、插件和独立包身份。模拟器测试隐私政策阅读、拒绝、重新进入、撤回，普通页、顶部工具条和弹层切换 | 图标和文字均有颜色、边距和方向，静态具名插槽可见。模拟器无托管时不能代表商店签名包。参照 [华为隐私管理 API](https://developer.huawei.com/consumer/cn/doc/harmonyos-references/store-privacymanager/) 区分 1006700003 和系统异常 |

报告包含每端工具版本、构建输出路径、复测操作、结果、失败截图和未测项。应用流程的测试数据留在消费项目。跨端检查不得把真机测试或平台权限审核替换为模拟成功。

## 微信胶囊与公共顶栏

新页面优先使用 `MobileWorkspace` 和 `MobileTopBar`。微信自定义导航默认把返回、标题和页面操作与系统菜单胶囊放在同一行。用 `useSystemInsets` 读取实时窗口和胶囊矩形，横竖屏切换时重新计算。左右按钮保留至少 44 × 44 逻辑像素，内容距胶囊左边至少 8 像素，触控区域避开状态栏。胶囊不可测、窗口变窄或返回旧尺寸时，在胶囊下方排版。不要在业务页面重复加一行状态栏高度。

登录页、全屏预览、弹层和输入框滚动继续使用完整的 `--mobile-capsule-top`。H5、Android 和 HarmonyOS 沿用对应窗口安全区。验收时在微信开发者工具或真机测量单标题、带副标题、带返回及右侧操作的页面，检查长文本换行、横竖屏、滚动后的遮罩和按钮点击，并记录胶囊与标题坐标。保留 `capsule="none"` 给已经由宿主处理导航的页面。

## 系统返回与退出

- 应用入口调用一次 `useAppBack()`。使用 `usePendingHome()` 的应用已包含注册。根页第一次系统返回提示“再按一次退出应用”1.8 秒，在同一根页 2 秒内再次返回才交给宿主退出。超时、切后台、切换底栏、进入其他页面或打开弹层后重置。时间窗、中文提示和清理逻辑统一维护在 `packages/mobile-core/src/composables/navigation/back/root-back.ts`。
- 每次只消耗一层。先让系统收键盘，之后关闭最上层预览、弹窗、抽屉，遵守禁止关闭、保存中和未保存确认。子页一次返回交给原来的路由。普通浏览器保留历史导航。隐私拒绝、退出账号和微信胶囊关闭属于明确操作，保留原流程。
- Android Capacitor 只在真实桥接环境监听 App.backButton。先处理遮罩和 Uni 页面栈，最后调用 App.exitApp。鸿蒙及 Android 的 uni-app x 使用 [onLastPageBackPress](https://doc.dcloud.net.cn/uni-app-x/collocation/app.html) 和 [uni.exit](https://doc.dcloud.net.cn/uni-app-x/api/exit.html)，在真机或模拟器核对页面 onBackPress 的优先级和进程状态。鸿蒙 Vapor 页面使用 MobileWorkspace 的页内提示。鸿蒙 6.1 模拟器实测原生 toast 会拦下第二次返回，日志出现 Overlay consumed backpressed event。验收要查第二次按键与 TerminateSelf，不能只看提示是否出现。
- 微信编译时由 `scripts/mobile-page-back.mjs` 给每个已声明页面末尾注入一个无蒙层的 [page-container](https://developers.weixin.qq.com/miniprogram/dev/component/page-container.html)。只在可用基础库、活跃根页或需要返回的弹层启用，弹层通过 `useOverlayFocus` 或 `useWeixinBackLayer` 注册。一次离开只销毁一个实例，避免重复 afterleave。提示期间让微信处理第二次返回，不能拦截胶囊关闭或系统强制结束。低版本保留系统行为。
- Note 使用独立依赖和鸿蒙 WebView。Pro 修改后运行 `node scripts/sync-note-back.mjs` 同步其独立构建所需的两个源文件，再用 `--check` 验证。禁止手改 vendor 文件。其他项目从 Pro 的构建入口获取。
- 回归时覆盖首次、间隔 1999 毫秒与 2000 毫秒、连续点击、前后台、弹层内再开确认框、子页、登录、重新进入和普通 H5。每个平台复查底栏图标名称、选中态、点击、末项滚动和输入法。微信循环内的图标直接绑定当前项，不通过父页面循环作用域插槽传值。记录真实设备、开发者工具事件、桥接模拟各自证据，区分组件事件与设备返回键。

## 公共改动的滚动与底栏回归

改动共享布局、页面编译、路由、返回、弹层、主题、安全区或底栏，先列出全部消费端和各自的入口。记录改前截图和可见坐标。即使本次只改返回逻辑，也要重跑长页面与底栏。微信里一个常驻、零高度、没有蒙层的 `page-container` 也可能把整个 `page` 固定在原位。保留页面原有滚动方式，在微信页面编译插件里配套处理定位和重挂时遗留的负偏移。业务弹窗自己阻止背景触摸。避免给每个子仓加 padding、全局解锁真实遮罩或把依赖触底分页的页面直接改成内层滚动。


使用 Pro 悬浮胶囊时在业务入口显式传入 `<MobileBottomNav ... liquid />`。H5 的全局主题可能已经让底栏呈现为胶囊，微信组件隔离和原生布局仍需要同一个属性。比较 2、3、4、5 个入口和权限过滤后的布局。短列表与需要多次滑动的长列表分开测，继续滑到内容稳定，不能以固定次数作为“已到底”的依据。有意使用独立底栏的应用按自身样式复测。

1. 在 Pro 跑 `node --test scripts/tests/root-back.test.mjs` 和受影响的组件测试。逐应用独立目录执行类型检查、H5 和受影响目标构建。抽查实际 WXML、WXSS 和导航图标绑定，独立同步的快照也要比对。保留已发布资源。
2. 用短屏长内容把末项放到底栏后方。手机浏览器触摸上滑和下滑，微信开发者工具及扫码真机复测。记录顶部、到底、回顶部三张图和可见坐标。内容要移动、栏位保持稳定、末项完整可点。底部留至少 8 个逻辑像素用于检查。检查首屏就能放下的情况，避免多余空滚和贴底黑边。区分原生页面、内层 scroll-view 与弹窗各自的滚动区域。
3. 从底部点最后一项，打开详情、二级确认框，按层返回，确认背景不跟手滑、关闭后保留原位置。触发一次根页返回，等待超过 2 秒再滑。再测切标签、子页返回、重新进入、聚焦和收键盘、下拉和触底加载。逐个点击可见底部按钮，核对目标、选中态、图标、文字、中心命中和安全区。角色过滤与独立底栏单列。无固定导航的页面验证最末操作。
4. 有长列表的微信原生页面可用同目录的 [滚动探针](../scripts/weixin-page-scroll.mjs)。从装有 `miniprogram-automator` 的隔离测试目录运行。先用开发者工具 auto 打开目标项目并关闭首屏弹窗。下例的端口、末项、导航外框和截图目录按项目替换。选择器用空格跨组件，`@-1` 取末项。

```sh
node <skill-dir>/scripts/weixin-page-scroll.mjs 9517 ".item@-1 button" ".nav .bottom-nav__bar" ./scroll-proof
```

探针检查实际元素是否移动及是否盖住末项。接口返回成功、单个 scrollTop 值、DOM 存在或编译通过都不足以判定页面可滑动。工具触发 pageScrollTo 不能替代真机手势。逐应用注明实测平台、数据来源、通过项、阻塞项和截图路径。未覆盖的端单列，公共改动没有回归证据不能标为验收通过。
