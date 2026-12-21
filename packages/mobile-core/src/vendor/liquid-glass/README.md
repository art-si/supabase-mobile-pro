# Liquid Glass UI

The files in this folder come from [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass/tree/eb79ea775ff7f099145a2731c4468dc756337fbf/src/components/liquid-glass). Keep the MIT copyright and permission notice in LICENSE with distributions. The Vue adapters live in the mobile-core source root.

- glass-accordion.ts retains the upstream onFrames, bindPills and bindTiles loops. The Vue host keeps panels mounted, so the initial write sets each closed tile to zero height. Focus also targets uni-button via its button role. The edge uses the local frosted material and a brief brightness animation. No business page is captured.
- glass-counter.ts keeps the upstream REEL, column rendering and interruption logic. mountCounter accepts a formatted string and cleans up its animation on unmount. The gallery carousel uses the upstream basic example's palette, glyphs and timing with uni-app swiper. The Vue controls reach these web effects through web-glass-provider.ts.
- engine.ts renders the shared H5 lenses. dom-snapshot.ts paints an opted-in card's parent background, skipping all descendants.
- controls/glass contains the upstream range slider, switch and checkbox rendering primitives. Vue owns input, accessibility and cleanup.
- glass-popup.ts adapts the framework-independent createMorph and popupCSS from glass-popup.tsx. web-glass-popup.ts connects the trigger and Wot portal lifetimes. The adapter uses a background color instead of capturing the page. Vue owns activation, selection, focus, dismissal and scroll locking.
- glass-sweep.ts, glass-gather.ts, glass-wave-model.ts and glass-wave-renderer.ts provide the optional H5 transition. This effect temporarily renders the visible page locally. Only enable it on non-sensitive presentation surfaces.
- Keep imports behind H5 guards. The native and WeChat staging paths exclude this directory. No React runtime is required.
