---
name: mobile-keyboard
description: Pro 移动端软键盘与可视区域适配。新增、修改或验收输入、搜索候选、地图选点、聊天、登录、弹层和安全区时，核对 H5、Capacitor Android、微信小程序和鸿蒙 Vapor 的键盘避让与焦点恢复。纯数据处理或硬件快捷键无需使用。
---

# 移动端键盘与可视区域

读取宿主 AGENTS.md 和[平台约定](../mobile-platform/SKILL.md)，结合[触控验收](../mobile-native/SKILL.md)。下列路径相对 Pro 根目录。通用代码放入 packages/mobile-core/src，消费应用从 @mobile-core 引用，保留各自业务、权限和品牌。

## 让一层负责避让

先画出当前输入框到可滚动父级的关系，记录键盘打开前、打开后和关闭后三次尺寸，包含状态栏、胶囊、底部手势区、固定导航和操作栏。

- 普通表单沿用系统推移。弹层优先用 MobileBottomSheet 的 keyboard-height、MobileSearch 的 fit-keyboard 和 MobileField 的 keyboard 事件。仅在父容器已处理时关闭输入自动推移。
- keyboard-layout.ts 的 keyboardFrame 取当前窗口高与键盘前窗口高减键盘高二者中的较小值。底部仅补偿当前窗口高出可用高度的部分。窗口缩小时不能再扣完整键盘。旋转、分屏或折叠时重测无键盘基线。
- H5 编辑状态用 useEditingViewport，弹层位置用 useVisibleViewport。分开核对布局缩小、仅可视视口被覆盖和 offsetTop 偏移。缩放手势、浏览器工具栏变化不应误判。参考 Note 的 src/utils/visualKeyboard.ts 和 NoteSheet.vue，按宽度重设基准，焦点被遮挡时才滚动，不改其主题。
- Android 检查宿主 Activity、WindowInsets、WebView 和 adjustResize。系统已扣的状态栏、手势条和 IME 不再加一次。测搜索键、返回键、切换输入法与悬浮键盘。
- 微信小程序核对胶囊底边、窗口 resize 与 keyboardheightchange 到达顺序。输入和 scroll-view 必须有实际可用高度。失焦、切页、关闭和卸载时清理状态与自己的监听。原生代码与 H5 DOM 隔离编译。
- 鸿蒙 Vapor 用 systemInsets 与窗口实测值计算高度，原生滚动容器直接绑定尺寸。核对原生地图层级、状态栏、横屏、字体放大，区分模拟器能力和设备故障。

## 逐项检查

- 搜索结果从输入框下沿算到可见底边，留出边距和安全区。H5 的 fitSuggestionList 测量真实换行高度，首屏优先完整行。原生传 suggestion-room。长列表内部滚动，最后一项可见可点。避免固定屏高比例。
- 中文组词不误提交。清空后继续输入，搜索键按场景收键盘，点一次候选即可选中。丢弃过期响应。选点仅在明确确认后应用。键盘变化不重建地图或重复请求定位。
- 登录检查账号到密码切换、显隐、报错、找回与取消。聊天保留输入和发送或停止按钮，空间不足先收快捷操作。测多行、快速连点、清空、停止、重试与返回。保留紧急入口。

## 记录验收

运行 node --test scripts/tests/keyboard-layout.test.mjs scripts/tests/weixin-sheet-viewport.test.mjs。对涉及的消费端分别运行类型检查、H5 和微信构建，隔离输出，遵守用户给出的打包范围。

在 320、375、440 逻辑像素和短横屏，分别测布局缩小、视口覆盖。切亮暗、大字、减少动态、降低透明度。用隔离数据覆盖长地址、空结果、慢返回、快速改词、失焦重开。记录窗口、输入和提交边界、列表首末可点性、遮挡及恢复截图。分开记录浏览器模拟、编译和真机证据，不把其中一种代替另一种。

参考 [VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport)、[Android IME](https://developer.android.com/develop/ui/views/layout/sw-keyboard)、[uni-app 键盘事件](https://uniapp.dcloud.net.cn/api/key.html) 和 [Ionic 弹出键盘的视口观测](https://github.com/ionic-team/ionic-framework/blob/main/core/src/utils/keyboard/keyboard.ts)。
