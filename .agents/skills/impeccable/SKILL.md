---
name: impeccable
description: Audit, simplify and polish mobile product UI with Impeccable and Apple Design. Use for Pro shared components and Uni-app consumers on H5, WeChat, HarmonyOS, Android and iOS. Check visual hierarchy, interaction stability, authentic content, accessibility and native behavior.
license: Apache-2.0
---

# Impeccable for Pro mobile apps

This is Pro's mobile adaptation of [Impeccable](UPSTREAM.md). The upstream snapshot and selected playbooks are reading material. Use the existing build, screenshot and test tools. The upstream CLI, launchers, hooks and project generators are outside this adaptation.

## Establish what matters

Read the host's AGENTS.md, its design direction, shared mobile-platform and apple-design. Identify the task, the most important action, the state a person needs to understand, and the content that can safely recede. Inspect the current H5 screen and the corresponding target screen at matching logical widths. Account for status bars, gesture areas, text scaling and the keyboard.

Use [Operate](reference/operate.md) for task surfaces and [craft floor](reference/craft-floor.md) for quality checks. Apply Apple's hierarchy, legibility and accessibility to the native conventions of each target. Preserve the host's palette, terminology, system font, contrast, density and semantic components. Keep permission prompts, emergency actions, data provenance and recovery paths clear.

## Review and refine

1. Use the [critique rubric](reference/critique-rubric.md) to identify the cost to a user. Trace a mismatch from the screen to the owning component or token. Choose a shared fix when another consumer has the same problem.
2. [Distill](reference/distill.md) and [quiet](reference/quieter.md) repetitive cards, ornamental badges, gratuitous gradients, redundant headings, generic copy and competing actions. Retain useful section boundaries, informative symbols and semantic emphasis. Group rows on one surface with consistent insets. Keep the primary action easy to reach.
3. [Harden](reference/harden.md) the interaction. Observe initial load, typing, composition, debounce, stale responses, short and long lists, empty results, offline retry, clearing, back and focus return. Keep an active search field in place while results update. Distinguish first load, refresh and pagination. Avoid moving a target under a pending tap.
4. [Audit native behavior](reference/audit.native.md) and [adapt](reference/adapt.native.md) with Pro's mobile-native and break-ui. Check actual hit regions, text scale, contrast, narrow and landscape widths, dark mode, reduced motion, safe areas and overlays. Scope browser CSS and native fallbacks to their supported targets.
5. [Polish](reference/polish.md) against fresh renders. Record page, platform, viewport, state, evidence, remaining risk and regression coverage. Separate device observations from fixture and build results. Keep the user's original scope for implementation and acceptance.

Pro owns this entry. The upstream commit and entry hashes are recorded in the platform sources and skills lock. Retain [license](LICENSE) and [notices](NOTICE.md) on updates.
