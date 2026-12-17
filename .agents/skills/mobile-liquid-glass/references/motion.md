# Interaction · 动效与操作

Keep state changes immediate. Animate the visual response independently. Reuse host curves and durations. When none exist, try a short press around 90 ms and a selection settle around 200 ms. These are starting points.
状态立即生效，视觉反馈独立过渡。优先复用项目曲线和时长。无规范时可以从按下约 90 ms、选中就位约 200 ms 开始实测。

| Interaction · 交互 | Implementation · 实现 | Recovery · 恢复 |
| --- | --- | --- |
| Press · 按下 | Use a real button. Slightly compress the inner icon and adjust the rim. Commit on normal activation. 原生按钮只缩放内部图标，正常激活时执行。 | On pointer cancellation, lost capture, blur or disabled state, clear custom press state. Avoid duplicate key and click handlers. 取消、失焦、禁用时清理按态，防止键盘重复触发。 |
| Selection · 选择 | Equal widths in one row can share one indicator. Bind state to the selected value. Keep the active label visually distinct. 单行同宽用一个滑块，按选中值确定位置，文字同步表达状态。 | Wrapped or unequal labels can use per-item fills. Re-evaluate on resize, font load, zoom, direction or list changes. 换行或不等宽改为各项独立底色，宽度、字体、缩放、方向或数量改变后重算。 |
| Navigation · 导航 | Use links for destinations, current-page semantics for the active route. Keep navigation and history in sync. 页面跳转用链接与当前页语义，返回时同步选中。 | For rapid reversal, retarget from the rendered position. Avoid timeouts that queue obsolete transitions. 连续反向切换从当前位置接续，丢弃过期动画。 |
| Sheet · 面板 | Use an accessible dialog for modal actions. Keep an explicit close control and focus within it. 模态操作提供名称、关闭按钮和焦点约束。 | Escape or back closes the top layer when allowed. Restore focus and scroll. Retain existing destructive confirmations. 返回或退出只关闭最上层，恢复焦点与滚动位置，保留危险操作确认。 |
| Wait · 等待 | Preserve typed text, reserve progress space and announce the result once. 保留已输入内容，给进度预留空间，结果播报一次。 | Prevent duplicate submission. Ignore late responses after a newer request. Keep retry reachable. 防重提交，忽略迟到响应，保留重试。 |

## Pick semantics first · 先选语义

For an exclusive setting use native radio controls. For a toggle use a pressed button. For tabs with matching panels implement the tab list, one focus stop and linked panels. Arrow keys move focus. Activate on focus only when the result is available immediately. With slow panels, let Enter or Space confirm. Respect document direction.
互斥设置用单选，开关可用有按下状态的按钮。分页签要关联面板，整组保留一个 Tab 焦点入口。方向键移动焦点。内容即时可用才随焦点自动激活，慢加载等待回车或空格确认。检查从右向左布局。

## Selection geometry · 选中层几何

Only move a shared highlight when the visible items form a single predictable row. Compute the count after permission filtering. Give each group its own starting index. For one item, unequal widths or wrapped rows, keep the selected face on the real control unless you can measure it. Check the highlight's leading edge and width against the selected target after a fast reversal. In forced colors use a persistent selected cue and a separate focus indicator.

共享滑块只用于位置可预测的单行选项。按权限过滤后的可见数量计算，每组独立初始化索引。单项、不等宽或换行时，无法准确测量就将选中底色留在真实控件上。快速反向切换后核对滑块起点与宽度。强制颜色模式分别表达持续选中与键盘焦点。

## Keep the frame inexpensive · 控制每帧开销

- Transition targeted transforms or opacity. Keep the backdrop filter, shadow geometry and layout stable during motion. Avoid per-frame layout reads. 只过渡必要的位移、缩放或透明度，避免每帧重算滤镜、阴影和布局。
- Reduced motion makes selection immediate, removes press scaling and stops decorative loops. Keep visible focus, status and pressed contrast. 减少动态效果时取消滑动和缩放，保留焦点、进度与按态明暗。
- Reduced transparency changes material. Higher contrast strengthens borders. Forced colors should use system colors and an outline that works without shadows. Test these settings independently and together. 降低透明度恢复实底，增强对比度强化边界，强制颜色使用系统色和独立轮廓。单独和组合测试。
