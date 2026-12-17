---
name: mobile-native
description: Review mobile touch feedback, keyboard, viewport, scrolling and safe areas in Pro Uni-app consumers. Use for phone UI acceptance or when an H5 page feels wrong on a device; map browser rules to the actual WeChat, Capacitor or Vapor target.
---

# Mobile Native — Pro adaptation

For editable controls and keyboard-sensitive layouts also apply the [cross-platform keyboard checks](../mobile-keyboard/SKILL.md).

Read the host's `AGENTS.md`, the shared `mobile-platform` skill and [Emil Kowalski's rules](UPSTREAM.md). Use the relevant symptom sections as an acceptance pass after implementation. The original is pinned in Pro's `skills-lock.json`; Pro owns this adaptation.

## Platform mapping

- H5 and Capacitor WebViews: inspect hover capability, press feedback, input zoom/keyboard, viewport height, scroll containment, selectable content, status bar and safe areas. Keep CSS fixes scoped to the affected control/container and supported browser versions.
- WeChat and native Uni-app x/Vapor: use the existing Pro adapters, `uni` APIs, native controls, platform lifecycle and measured geometry. HTML meta tags, DOM selectors, `dvh`, Pointer Events and CSS media queries are browser guidance, not portable native APIs. Check support before using them.
- Use the host's existing safe-area owner. A native navigation bar, page shell and popup must not reserve the same inset twice. Test keyboard-open and landscape states and WeChat's capsule area.
- Reuse Pro's press, motion and typography tokens. Input sizes and reading sizes have different roles: do not turn the H5 input zoom workaround into a global 16px font rule. Preserve system large-text support and zoom.
- Give feedback on press; execute actions through the established tap/click/keyboard path. Do not move submission or navigation to `pointerdown` or execute an action twice.
- Preserve intentional pull-to-refresh, map/crop gestures, pinch zoom and content selection. Avoid global `touch-action: none`, scroll suppression or `user-select: none` changes.

## Workflow and evidence

1. Match the reported symptom to an upstream section and trace the shared component or platform adapter that owns it.
2. For an audit, report findings. When fixes are already authorized, fix the common cause in Pro and check its consumers; do not stop at the upstream standby greeting.
3. Record source checks, browser screenshots, simulator results and real-device evidence separately. A desktop preview cannot establish keyboard, touch or native acceptance; report any remaining device check precisely.

For outdoor or field work, run the [outdoor acceptance matrix](OUTDOOR.md). Keep strong-light and one-handed device evidence separate from browser layout proxies.

This skill complements Apple Design and Impeccable. It does not add decorative motion or authorize unrelated UI changes.
