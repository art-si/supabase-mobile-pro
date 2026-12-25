---
name: mobile-platform
description: Shared implementation and visual review rules for supabase-mobile-pro consumers on H5, WeChat Mini Programs, HarmonyOS and Capacitor.
---

# Mobile platform

## Start with the platform

Read the current application's `AGENTS.md` and product direction before selecting shared skills. This library is maintained by Pro and linked into consumers from their pinned package; change common guidance here. Apply `project-code-quality` and Ponytail to implementation work, and the Apple Design, Professional UI Quality and Impeccable skills to interface work. Use Uni-app and Vapor platform APIs rather than introducing a web-only UI framework.

1. Check `packages/mobile-core/src` for components, composables and semantic tokens before writing new ones. Reuse first, then platform APIs and existing dependencies, then the smallest new implementation (Ponytail). Do not remove validation, accessibility, authorization, offline recovery or cross-platform guards to save lines.
2. A shared control belongs in Pro when its behavior is domain-neutral and can be exercised outside the app. Accept labels, data, callbacks and variants; never import an app, assume a brand, or move a business permission into the UI layer. UI state, layout, motion, interaction and presentation tokens are Pro concerns; brand palette, copy, routes, business data/API/migrations and policy are app concerns.
3. A consumer imports from `@mobile-core` using the existing Uni build integration. Do not copy the source, patch `src/_mobile-core`, or create a second theme framework. Keep only intentional, app-specific wrappers. Keep the dependency pinned; use `MOBILE_PRO_ROOT` solely for local integration.

Use [uni-app x compatibility](../uni-app-x-compatibility/SKILL.md) for shared styles, conditional code, WeChat serialization, native rendering and cross-target regression checks.

For inputs, search suggestions, form focus, editor toolbars, modal sheets and keyboard or safe-area changes, apply [Mobile keyboard](../mobile-keyboard/SKILL.md) during design and acceptance. Check each target's layout and keyboard behavior independently.

## Design pass

Use [Mobile Liquid Glass](../mobile-liquid-glass/SKILL.md) by default when designing, implementing or reviewing mobile interfaces, including sign-in. Apply the [Pro integration rules](references/liquid-glass.md) for shared components, native targets, pagination and verification.

New apps inherit Pro's Liquid Glass controls from the starter. For existing apps use one application-wide `installMobilePlugins(app, { glassStorage })` call and the existing `workspace.apply` theme. Preserve the app's preference key. Route changes to shared materials, icon geometry or travel motion through mobile-core. Keep the note app's own style. See [component mapping and acceptance](../mobile-liquid-glass/references/pro-controls.md).

- Use `uniapp` for implementation constraints, while preserving the installed Wot version, existing build tooling and actual Vapor/native capabilities. After interface changes, use `break-ui` for realistic data edge cases and `mobile-native` for touch, keyboard, viewport and safe-area acceptance. Read their Pro adaptations before upstream examples; keep browser fixes scoped to H5/WebViews and fixtures outside production.
- Read Apple Design for navigation, platform expectations, typography, touch targets, safe areas, accessibility and feedback. Apply iOS principles rather than copying native effects into WeChat or H5. Apply [Impeccable](../impeccable/SKILL.md) to simplify task surfaces, review interaction stability and verify the rendered hierarchy. Read [shared Apple mobile notes](../../references/apple-mobile-visual.md), [alignment](../../references/mobile-alignment.md) and [motion](../../references/apple-fluid-interactions.md) where relevant.
- Start with content, one primary action, clear hierarchy and familiar controls. Reuse semantic tokens for text, surfaces, borders, actions, focus, and motion; keep dark mode, safe-area spacing, readable type, and reduced-motion behavior intact. Don't add effects for decoration or use color alone to convey state.
- Where applicable check 320, 375 and 440 CSS px, landscape, wide layouts, dark mode, larger text, keyboard/focus, reduced motion and loaded/empty/error/disabled states. Validate H5 and WeChat builds separately; call out preview/stub vs. real devices. Verify affected consumers, not just Pro. Avoid changing published outputs during development.
- For any shared mobile change, inventory all consumers and run the [scroll and bottom navigation regression](../uni-app-x-compatibility/references/targets.md#公共改动的滚动与底栏回归) before acceptance. Include page guards and navigation-only changes. Record measured movement, last-action clearance and taps per app and platform.

## Upstream tools

The pinned [skill sources](./sources.json) are development references maintained by Pro, not runtime dependencies. Reuse the tool already installed in your agent or open the pinned source. Don't vendor upstream source trees in each application, install them in production, or enable their hooks by default. Updating the design standards or pins starts in Pro, not a consumer repository.
