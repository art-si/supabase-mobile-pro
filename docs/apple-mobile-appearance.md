# Apple 风格的移动端配色与验收

Pro 采用 Apple HIG 的语义设计，不仿制 iOS 系统界面或把 SwiftUI 搬到 Uni-app。
Workspace 和 Platform 先验收这套规则。其他应用按共用组件和现有主题入口逐个迁移；
保留业务图标、地图和已发布应用身份。

## 参考与复用边界

- [Apple HIG：颜色](https://developer.apple.com/design/human-interface-guidelines/color)、
  [深色模式](https://developer.apple.com/design/human-interface-guidelines/dark-mode)、
  [无障碍](https://developer.apple.com/design/human-interface-guidelines/accessibility)、
  [布局](https://developer.apple.com/design/human-interface-guidelines/layout)：按语义区分内容、
  底板、浮层、强调、反馈和分隔；增加对比度时保留含义。以已有 Apple Design skill 的索引复核，
  不安装第二套相同规则。
- [Apple Food Truck](https://github.com/apple/sample-food-truck/blob/3954a769e99f3cc53297d94f2b960ceb2665b3d6/README.md)（
  [MIT](https://github.com/apple/sample-food-truck/blob/3954a769e99f3cc53297d94f2b960ceb2665b3d6/LICENSE.txt)）：参考分区列表、
  详情切换和任务层级。保留 Uni-app 导航、列表和原生返回，不引入 SwiftUI 依赖。
- [Ionic iOS 主题源码](https://github.com/ionic-team/ionic-framework/blob/089e387711664a3a0591e1ea6374e884e407e9af/core/src/themes/ionic.theme.default.ios.scss)
  （[MIT](https://github.com/ionic-team/ionic-framework/blob/089e387711664a3a0591e1ea6374e884e407e9af/LICENSE)）：参考把底栏、分组底板和
  浮层分别配色的方式。落地为现有 Pro 样式变量，不引入 Ionic。
- 本次是独立实现和参考链接，没有拷贝上述项目代码或图片。
  [Apple Design Resources 许可](https://developer.apple.com/support/downloads/terms/apple-design-resources/Apple-Design-Resources-License-20230621-English.pdf)
  不作为鸿蒙和微信打包 Apple 样板、SF 字体或 SF Symbols 的授权。使用系统字体栈和既有图标。

## 实现规则

- 中性分组底色衬托内容面；深色的内容面比页面亮。不要用主题色染满所有卡片。
  登录只保留一层很淡的主题底，表单实色，并沿用各 App 的右上角线稿。
- 靛蓝、海洋蓝、青松绿沿用相同主题 ID 与已保存选择，统一更新公共色阶。
  使用当前原生显示和终端能力，H5 深色采用同色相的较亮强调色配深色按钮文字。
  地图原生调用等需具体色值的场景仍从 Pro 主题预设读值。
- 主按钮、输入框和第三方登录图标底板使用公共控件圆角。圆形仅用于头像、
  单选、勾选指示等表达特定含义的控件，不做登录入口装饰。
- 正文和操作文字目标对比至少 4.5:1，重要控件边界至少 3:1；线条分隔不等于控件边界。
  禁用保留语义和不同外观；成功、警告、错误要用文字或图标并用，不只靠颜色。
- 无玻璃感装饰、来源不明字体和控件私设色值。只有内容确实经过浮层时才考虑透明度。
  布局、字体和触控继续沿用 Apple Design、Impeccable、Break UI 与 Mobile Native。

## 验收

在两个应用的实际 H5 页面上比较登录布局。测 320/375/440、横屏、
深浅和三套配色、强制颜色以及大字，核对字体、按钮大小、方形底板圆角、色彩对比、
Provider 禁用以及长品牌名。使用获授权账号确认实际可用的登录入口。
微信和鸿蒙构建不等于设备验收。真机还需点检系统外观、状态栏、字体放大和软键盘。


## 动效与材质

- [Apple Motion](https://developer.apple.com/design/human-interface-guidelines/motion)、
  [Materials](https://developer.apple.com/design/human-interface-guidelines/materials) 和
  [Adopting Liquid Glass](https://developer.apple.com/documentation/TechnologyOverviews/adopting-liquid-glass)
  是规范参考。Apple 原生 Liquid Glass 需要 SwiftUI/UIKit/AppKit；这里实现的是适配 H5 的同类控制层，
  不把 Web 模糊包装为原生系统材质。
- [Ionic 的 iOS 路由转场](https://github.com/ionic-team/ionic-framework/blob/089e387711664a3a0591e1ea6374e884e407e9af/core/src/utils/transition/ios.transition.ts)
  与 [iOS 模态进场](https://github.com/ionic-team/ionic-framework/blob/089e387711664a3a0591e1ea6374e884e407e9af/core/src/components/modal/animations/ios.enter.ts)
  （同仓 MIT）是成熟 Web/跨端参考。Pro 保持原生/小程序壳与现有导航、按键及弹层生命周期，
  只用自身轻量样式，不添加依赖、不拷贝动画代码。H5 状态变化和按压复用 120/220ms 公共节奏，
  只轻缩放图标/分段控件内层，不移动命中区域；选择面板沿用 300/200ms 的可反向进入与离开。
- Workspace / Platform 明确启用这套处理：底栏作为浮动控制层使用有色实底降级的半透明材质；
  短确认弹窗使用更厚材质；表单、列表、长详情/选择弹层保持不透明。背景模糊不参与动画。
- 降低透明度、提高对比度和强制颜色时使用实色与清楚边界；减少动态效果时取消非必要位移、
  缩放和等待。不能因为装饰而改动业务流程、焦点返回、确认、返回键、胶囊或手势。
- 目录的可用入口承担视觉重点。禁用项使用与画布同色的底和中性可读文字，不再加白底或可点描边；
  不改变接口、权限或可用判断。分类背景是一个连续中性轨道，当前选中用主题色和文字/状态同步表达。

## 目录与导航密度复核

Workspace 的 11 个入口与 Platform 的 8 个功能以真实渲染路径及隔离接口数据检查，
不以两条示例数据代替。目录仅用一层不透明分组，保留配置图标与顺序；
可用项使用主题色图标底板，禁用项图标底并回分组背景，不降低整项透明度。
底部导航保留触区，H5 将其视觉宽度限制在 288px，当前页使用主题色底。
降低透明度时保留实底和常规边界；强制颜色保留系统选中轮廓。

## 业务应用复用

司机端、货主端和安全管理通过公共业务外观样式选择 Workspace 的语义配色、登录规格、文字层级、选中态及 H5 浮动控制层。保留业务品牌、路由和操作；例如货主端的发布按钮在暗色下使用主题强调底与深色图标，而只读状态和禁用项不使用主按钮的视觉权重。微信及原生保持实色底栏；不复制 iOS 系统素材。

## 公共玻璃材质

Workspace 与平台管理使用 workbench 的公共材质；司机端、货主端和安全管理通过
business-appearance 使用同一实现。登录对齐品牌标识、标题层级、字号、间距和表单控制，
保留各自的主题、插画、账号能力及协议入口。底部导航、搜索、短操作菜单和可滑动选中面
是玻璃材质的作用层；长记录详情、表单内容和不支持模糊的平台保留实底。全屏弹层不加顶部圆角。
开启降低透明度、提高对比度或强制系统颜色时用实色，减少动态效果时不移动选中背景。
参照 [Apple Materials](https://developer.apple.com/design/human-interface-guidelines/materials)。

## 公共显示模式与跨应用同步

- 显示模式为「跟随系统／亮色／暗色」，与每款应用自己的品牌色分开。使用
  `MobileAppearanceMode` 或在既有 `MobileAppearanceSettings` 上启用 `show-mode`。
  采用 `MobileWorkspace` 与 workbench 的应用可在 App 启动时启用管理模式。
- 登录后通过当前会话的 `/auth/v1/user` 读取和更新外观。保留原有的 `user_metadata.mobile_appearance_v1` 显示模式，
  用 `mobile_display_v1` 保存暗色背景、预设色值、自选色、配色风格、底栏、选项卡动画、液态玻璃、图标、字体和字号。
  这些字段仅用于显示。用户令牌不进入跳转链接或外观缓存。接入应用在会话确认后绑定，退出时解绑定。
- 本地立即切换。已验证账号的待同步字段按项目和用户 ID 保存，回到前台时合并最新云端选择并重试。
  同项目、同账号的独立安装包登录时读取同一份设置。钓友集使用独立项目，不用同名或同手机号推断跨项目身份。
  同一浏览器只在同项目、同账号的页面之间同步外观。退出后恢复访客外观，切换账号时立即清除上一账号的显示状态。
  新账号没有云端偏好时采用默认值。独立登录的内嵌页面不会接收工作台的个人设置，也不能回写工作台。
  选择跟随系统后，各台设备根据自己的系统模式显示。
- H5 验收须从两个不同源登录同一个已授权的真实账号，验证 Workspace 设暗色、Platform 读取，
  Platform 在暗色系统下强制亮色、Workspace 返回前台刷新，以及改回「跟随系统」后响应系统。
