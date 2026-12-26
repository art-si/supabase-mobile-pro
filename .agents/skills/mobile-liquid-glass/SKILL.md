---
name: mobile-liquid-glass
description: Design, implement or audit Liquid Glass navigation, controls and motion for mobile apps, responsive web, H5, mini programs and native UI. 用于移动端液态玻璃设计、实现与审查，处理导航、登录、搜索、分段选择、底部面板、动效、明暗主题与无障碍回退。
---

# Mobile Liquid Glass · 移动端液态玻璃

## 唯一视觉和交互基准

使用工作台「外观 → 体验液态玻璃组件 → React 示例」中的全套示例。每次新增、修改和验收控件，先在[组件对照表](references/kit.md)定位示例，查阅 [Liquid Glass UI 官方文档](https://liquidglass.onemorethink.dev/docs)的对应组件页，再核对 [GitHub 示例](https://github.com/bilalgursen/liquid-glass/tree/38ed8b9b2792e80cc6878230f395318a9c1d4d61/src/docs/demos) 和[同版本实现](https://github.com/bilalgursen/liquid-glass/tree/38ed8b9b2792e80cc6878230f395318a9c1d4d61/src/components/liquid-glass)。记录具体文件、提交和参数。官网有更新时先核对差异，再同步版本。

逐项复用 React 示例的几何、材质、折射、按压、拖动、释放与取消行为。用工作台 React 原例对照 Pro H5，再用同数据、同字号的 H5 对照 Android 与 HarmonyOS 实际渲染。检查静止、移动中和复位帧，亮暗、降低透明度和减少动态分别验收。其他示例只用于补足官方未覆盖的功能。保留业务语义、品牌、权限与无障碍。通过 Pro 公共组件接入，原生只引入可移植的计算和渲染实现。缺少源码、原例或目标端证据时明确列出，不能判为一致。

## Workflow

按[23 项组件与动效映射](references/kit.md)选择公共入口和暗色验收用例。视觉、交互与动效以 bilalgursen/liquid-glass 的 React 源码和文档为准。H5「React 示例」与隔离对照共用同一份渲染组件。Vue 仅参考实现并补充抽屉等缺项，宿主继续使用 Vue 与平台组件。

For Pro and its consumers, start with [the shared controls and acceptance checks](references/pro-controls.md). 主仓统一管理默认样式、勾形与动效，新子仓随起步模板接入。升级已有应用先核对外观存储键和各端的渲染能力。

1. **Identify the task.** Distinguish a critique, a design proposal and an implementation. For review only, report findings without editing. Identify the main action, scroll owner, safe areas and supported targets. Preserve behavior, permissions and disclosures.
2. **Choose the surface.** Keep reading, forms and rows stable. Give the floating control layer one shared surface. Identify what passes behind it. On flat backgrounds a fine rim and solid fill may suffice. Protect the label before tuning translucency.
3. **Define the interaction.** Keep targets still. Move the selection, never the hit area. Account for cancellation, focus, keyboard input, slow responses and rapid reversal. Make the solid, static state usable first.
4. **Verify on the requested targets.** Exercise the real action with varied backgrounds and accessibility settings. Compare equivalent headings at the same viewport and text scale. Report measured results, test conditions, remaining risks and untested platforms. A screenshot alone cannot prove motion or touch behavior.

## 工作方式

1. **判断任务。** 只做评审时按影响列问题与修复建议。设计或实现时先找主操作、滚动容器、安全区和目标端，保留业务、权限与必要告知。
2. **分配材质。** 让正文、列表、表单保持稳定。悬浮操作组共用一层材质，确认滚动时背后经过什么。纯色背景可只用细亮边和实色。先保文字清晰。
3. **定义交互。** 先做可用的实色静态版本。移动选中底色，固定触控区。处理取消、焦点、键盘、慢响应和快速反向切换。
4. **按端验证。** 实际操作并切换背景及辅助功能。同宽同字号比较同级标题。交代实测结果、环境、风险和未测平台。静态截图无法证明动效与触控体验。

## Choose a reference · 按需阅读

- [Official components · 官方组件对照](references/kit.md) — 移动端组件映射、逐项源码比对、交互验收和应用回归。修改具体组件时先核对官方实现和对应渲染层。
- [Surfaces & layout · 材质与布局](references/materials.md) — decide where to use glass, size controls and handle platform fallbacks. 选择材质、字号、触控和平台回退。
- [Interaction · 动效与操作](references/motion.md) — implement navigation, selection, press, sheets and loading. 处理切换、按下、弹层与等待。
- [Review matrix · 验收清单](references/review.md) — reproduce visual and behavioral failures with evidence. 复现问题，记录证据。
- [Interactive example · 交互示例](assets/lab.html) — open locally or adapt this dependency-free HTML/CSS/JS example. 可离线打开或按需改写。
- [Sources & decisions · 来源与取舍](references/sources.md) — consult only for rationale and attribution. 需要追溯设计依据时查阅。
