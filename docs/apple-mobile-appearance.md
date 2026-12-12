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

用 `scripts/verify-workbench-auth-h5.cjs` 配对实际 H5 构建。测 320/375/440、横屏、
深浅和三套配色、强制颜色以及大字，核对字体、按钮大小、方形底板圆角、色彩对比、
Provider 禁用以及长品牌名。注册、找回和授权流程用隔离账号或拦截，不用生产账号。
微信和鸿蒙构建不等于设备验收。真机还需点检系统外观、状态栏、字体放大和软键盘。
