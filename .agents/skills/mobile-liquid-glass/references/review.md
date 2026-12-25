# Field review · 实测清单

## Select a path · 选择任务

| Request · 示例 | Evidence to return · 有用的结果 |
| --- | --- |
| “Review these two headers.” “这两页的标题为什么不一样？” | Compare equal viewports. Trace inherited tokens and overrides. Provide size, line height, leading edge and hit box. Label estimates when only images are available. 同宽比较，定位变量与覆盖规则，列字号、行高、左边线和点击区。仅有图片时标明估算。 |
| “Add glass to the app.” “整个应用做液态玻璃。” | Map navigation, content, overlays and the primary action. Start with a representative flow and apply shared roles across equivalent pages. 定位导航、内容、弹层和主操作，通过共享组件让同类页面一致。 |
| “Make the tabs feel fluid.” “分段切换要顺滑。” | Test first → last → middle before the animation finishes. Compare final focus, value, visible content, selected fill and hit boxes. 在过渡完成前反向切换，比较最终焦点、选中值、内容、底色和按钮坐标。 |
| “It breaks on my phone.” “手机上字看不清。” | Reproduce the actual backdrop, device text scale, contrast, transparency and feature support before changing the tint. 先复现背景、系统字号、对比度、透明度与实际能力。 |

## Verification matrix · 验收矩阵

Use the relevant rows. Record the actual device or browser, viewport, zoom, data source and settings. Keep screenshots and recordings free of personal or production data.
按改动选择测试项，注明设备或浏览器、宽高、缩放、数据与偏好设置。截图和录屏使用演示数据。

1. **Fit · 布局** — Try 320, 375 and 440 CSS px, short landscape, longer translations, RTL and 200% text where supported. Verify label and focus visibility, no accidental horizontal scroll and no cropped icons. Check a small and a large option set. 看长文案、横屏、大字、反向布局和选项数量改变后是否截断、横溢或焦点缺失。
2. **Contrast · 对比度** — Check the final composited surface over light, dark and patterned backgrounds. For WCAG AA on the web use at least 4.5∶1 for normal text and 3∶1 for large text. Aim for at least 3∶1 for essential control boundaries and state cues. Inspect both themes. Measure colors behind text, not the alpha token alone. 按合成后颜色测量普通文字、大字和关键状态标识。记录最差背景。没有取样时注明目测。
3. **Access · 操作** — Tap both ends of each control, drag out, cancel, tab through, activate by keyboard, close with Escape and return. Check disabled, loading, empty, failure, retry and slow return. Verify the active item has a programmatic name and state, plus a visible cue independent of hue. 验证触控边缘、拖出取消、键盘、关闭与焦点恢复，覆盖禁用、加载、空、失败和重试。选中不能只靠色相。
4. **Scroll · 滚动** — With short and long content, note the last action’s bottom and dock top at rest, at the end and after returning. At the end, clearance = dock top − action bottom. A negative result means an overlap. Tap the last action with test data. With the keyboard open, verify the field, error and submit controls remain reachable. 短、长内容各测一次。记录首屏、到底、回顶坐标。底栏上沿减末项下沿应留有间距，实际点击并检查软键盘遮挡。
5. **Fallbacks · 降级** — Try unsupported blur, reduced transparency, increased contrast, forced colors and reduced motion separately. Combine static and opaque. State and focus must survive. 无滤镜、减少透明度、增强对比度、强制颜色、减少动态分别测，再组合测静态实底，确认状态与焦点。
6. **Performance · 性能** — Compare the same scroll path with effects enabled and disabled on the target device. Trace dropped frames, repeated layout and overdraw before prescribing changes. A successful build or desktop emulation cannot certify device performance. 同设备同路径开关效果，记录掉帧、重复布局和过度绘制。编译与桌面模拟不代表真机表现。

## Cross-app regression pass · 跨应用回归

Use one row per route family and one column per shared control. Separate checks on source, target build, browser interaction and a physical device. Inventory opt-outs first. Compare a screen excluded from the new material before and after changing a shared primitive. Avoid selectors that silently restyle every consumer.

按页面类型建行、共享控件建列，分别标记源码、目标端构建、浏览器交互与真机证据。先列出保留独立风格的应用。改共享组件时对照这些应用的样式是否改变，避免用全局选择器覆盖所有使用方。

| Probe · 场景 | How to reproduce and decide · 复现与判断 |
| --- | --- |
| Brand backdrop · 品牌背景 | Change the accent on a mounted page in light and dark modes. Check the login, long lists and dense forms. Confirm that pure black and reduced transparency suppress the glow. Use the shared workspace palette and keep full-colour logos intact. 在已打开的页面切换主题色和亮暗模式。背景沿用主仓的画布与主题色，登录页可加强，长列表与表单减弱。检查纯黑和减少透明度时背景光晕是否消失，暗色下单色图标是否可见，彩色标识是否保留原色。 |
| Field paint · 表单底色 | Compare typed and autofilled values on the real H5 input. Check a date picker beside a text field at rest and immediately after a theme change. If a lens turns black, inspect its CSS fill at the instant the renderer samples it. 在 H5 的实际输入节点对比手输与自动填充，检查账号和密码框有无矩形色块。并排观察日期、下拉框和文本框的静止与换肤状态。玻璃变黑时检查取色瞬间是否仍在从透明底过渡。 |
| Same role · 同类控件 | Compare the same confirmation in an account screen and a business screen at equal width and text scale. Inspect actual title and body sizes, weight, button height and line wrapping. 同宽同字号对照账号页与业务页的确认框，比较实际标题、正文、字重、按钮高度和换行。 |
| Portal · 外挂弹层 | Open both an inline action sheet and a picker mounted at the document root. Inspect the visible close button, backdrop and focus return in both themes. 对照页内操作面板和挂在文档根部的选择器，在明暗主题检查关闭键、遮罩与焦点返回。 |
| Press · 按下 | Capture the target rectangle before contact, while held and after dragging outside. Investigate any change beyond rounding. Cancellation must leave the original state. Repeat with a disabled and a busy control. 记录按下前、按住、拖出后的点击区矩形。超出舍入误差就排查，取消后保留原状态。禁用与忙碌态再测一次。 |
| Selection · 选中 | Limit permissions to one choice, then exercise two, the last single-row count and the first wrapping count. Reverse quickly and switch to forced colors. Check the selected item and keyboard focus separately. 模拟权限仅剩一项，再测两项、单行最大数和首次换行。快速反向切换，再开强制颜色，分别确认选中与键盘焦点。 |
| Populated screens · 有数据的页面 | Record the final route and state. Repeat empty or unavailable screens with representative local records, long titles and signed-in controls. Check that cancelling keeps the record and returns to the same scroll position. 记录实际落点与数据状态。遇到空白、无权限或失效链接，另用隔离数据检查有内容的列表、长标题和登录后才能看到的操作。取消后核对原记录与滚动位置。 |
| Form stack · 连续表单 | Place a long identifier above a second field and a retry action. Check focus, blur, clear and retry at 320px. The shadow must stop before the next control. Keep the entire identifier editable and verify its value after a mode change. 在 320px 窄屏用长账号测试聚焦、失焦、清空与重试。检查投影是否压到下一项，光标能否移至末尾，切换密码显隐后账号是否完整。 |
| Action state · 按钮状态 | Enable a disabled glass action without resizing it. Sample the rendered fill inside the label padding immediately and after the transition. Compare the result with its text colour in both themes. 按钮保持原尺寸，从禁用切到可用。在切换时和动画结束后分别从截图的文字两侧内边距取样，对照亮暗主题的文字颜色，防止玻璃层缓存旧底色。 |
| Touch targets · 触控边缘 | Keep the desktop Select reference at 40px per row. On touch, verify at least 44px and tap the first and last rows. Probe 21px either side of a toast close icon with elementFromPoint to catch clipped targets. 对照桌面下拉框的 40px 行高，触屏至少 44px，实点首尾两行和通知关闭键中心左右 21px 处，检查伪元素是否被裁切。 |
| Picker sheet · 选择抽屉 | Test 667×375 and 320×660. Scroll to the last item, toggle twice and confirm. Verify the rendered check against the accent in both themes and reopen above a saturated dock. 横屏和窄屏都要检查搜索与固定操作之间能否点到选项，滚到底部反选再确认。对照亮暗主题下实际绘制的勾线和底色，检查重新打开后页面底栏是否透出。 |
| Compact tabs · 紧凑分段 | Compare the reference and the business screen with a mouse and with touch. Measure the actual target, tap near both edges and verify the selected value and resulting list. 分别用鼠标与触屏对照示例和业务页。量实际触区，点按靠近上下边缘的位置，核对选中背景、当前值和列表是否一致。 |

## Report · 交付

Use one line per issue with screen, reproduction, expected vs observed behavior, impact and smallest correction. Distinguish verified behavior from design intent. If no runtime exists, identify the missing check and provide a reproducible test.
按页面、复现、预期与实测、影响、可行修复写清每个问题。区分已验证和设计预期，无法运行时给出可复现的检查步骤。
