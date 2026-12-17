# Sources & design decisions · 资料与设计取舍

These references informed the design. The example is original HTML, CSS and JavaScript. No third-party runtime or remote asset is required. Links are for further study and may change.
以下资料用于研究设计。示例独立编写，无需第三方运行库或远程资源。链接指向上游，内容可能更新。

## GitHub

| Reference · 参考 | Applied decision · 取舍 |
| --- | --- |
| [DevBehindYou / LiquidLens](https://github.com/DevBehindYou/LiquidLens/blob/main/README.md) | Separate edge optics from the readable center. The demo uses highlights for depth and does not claim physical refraction. 边缘与中心分开处理。示例用亮边表现厚度，没有模拟物理折射。 |
| [dpawlikowski / liquid-glass](https://github.com/dpawlikowski/liquid-glass/blob/main/README.md) | Control blur, tint and rim independently. Skip continuously animated turbulence in task UI. 独立调整底色、模糊和亮边，操作界面省掉持续扰动。 |
| [rdev / liquid-glass-react](https://github.com/rdev/liquid-glass-react/blob/master/README.md) | Browser displacement varies. Make the solid version usable before enabling effects. 位移能力有差异，先做可靠的实色版本。 |
| [Motion / press gesture](https://github.com/motiondivision/motion/blob/main/packages/motion-dom/src/gestures/press/index.ts) | Verify pointer cancellation and keyboard access. Prefer native activation when it is sufficient. 验证指针取消和键盘操作，优先复用原生激活行为。 |
| [Radix Primitives / Tabs](https://github.com/radix-ui/primitives/blob/main/packages/react/tabs/src/tabs.tsx) | Treat focus and activation separately for slow panels. Use an actual radio group for a setting. 慢加载时分开焦点与激活，互斥设置使用原生单选组。 |

## Platform references · 平台参考

- [Apple HIG · Materials](https://developer.apple.com/design/human-interface-guidelines/materials) — navigation and control surfaces · 导航与控件材质。
- [MDN · backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter) — compositing constraints · 合成与采样边界。
- [WAI-ARIA APG · Tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) — keyboard activation and latency · 键盘激活与延迟。
- [WCAG · Text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) and [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) — contrast checks · 文字及控件对比度。
- [MDN · Reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) and [reduced transparency](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-transparency) — user preferences · 用户偏好。
