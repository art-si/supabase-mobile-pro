<script setup lang="ts">
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { computed } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import { lightFrostedPaper } from '../../../../utils/glass/native/native-glass-surface'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import MobileGlassRim from '../MobileGlassRim/index.vue'
const palette = inject(systemInsetsKey, null)
const dark = computed(() => palette?.value['--mobile-glass-track'] === '#34353b')
// #endif
defineOptions({ options: { styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{ backdrop?:boolean; live?:boolean; grouped?:boolean; framed?:boolean; surface?:'hybrid'|'liquid'|'frosted' }>(), { surface:'frosted' })
const glass = useControlGlass()
const frostedPanel = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  // #ifdef APP-ANDROID || APP-HARMONY
  // Android's card drawable and Harmony's grouped canvas both draw the
  // reflection over the same paper as the web frosted face.
  // #ifdef APP-HARMONY
  if (!props.grouped && !props.framed) return undefined
  // #endif
  if (glass.value && props.surface === 'frosted' && !props.live && !props.backdrop && !dark.value) {
    return {
      backgroundColor: lightFrostedPaper(palette?.value['--mobile-workspace-canvas']),
      // #ifdef APP-HARMONY
      backgroundImage: 'none', boxShadow: '0 8px 24px rgba(0,0,0,.06)'
      // #endif
    }
  }
  // #endif
  // #endif
  return undefined
})
</script>
<template>
  <view class="glass-card" :style="frostedPanel" :data-surface="surface" :data-backdrop="live ? 'live' : backdrop ? 'true' : undefined" :class="{ 'glass-card--lit': glass, 'glass-card--backdrop': glass && (backdrop || live), 'mobile-group': grouped, 'glass-card--grouped': grouped, 'glass-card--framed': glass && framed && !grouped }">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="glass && (backdrop || live)" class="glass-card__blur" :style="{ backdropFilter: surface === 'frosted' ? 'blur(10px)' : 'blur(3px)' }" aria-hidden="true" />
    <view v-if="glass && (backdrop || live)" class="glass-card__tint" :class="{ 'glass-card__tint--dark':dark, 'glass-card__tint--frosted':surface === 'frosted' }" aria-hidden="true" />
    <MobileGlassRim v-if="glass" panel :card="!backdrop && !live" :frost="!!frostedPanel" />
    <!-- #endif -->
    <slot />
    <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
    <view v-if="frostedPanel" class="glass-card__outline" aria-hidden="true" />
    <!-- #endif -->
  </view>
</template>
<style scoped>
.glass-card { display:flex; flex-direction:column; border-radius:28px; padding:16px; min-width:0; background-color:var(--mobile-workspace-surface); }
.glass-card--grouped { padding:0; overflow:hidden; }
.glass-card--lit { box-shadow:0 6px 16px rgba(0,0,0,.09); }
/* #ifdef APP-HARMONY */
/* The web frame adds a 1px transparent border outside the 16px inset. */
.glass-card--framed { padding:17px; overflow:hidden; }
.glass-card__outline {
  position:absolute; top:0; right:0; bottom:0; left:0; pointer-events:none;
  border-radius:var(--mobile-glass-card-radius,28px); border:0.5px solid rgba(0,0,0,.22);
}
.glass-card--lit.glass-card--grouped {
  box-sizing: border-box;
  border-style: solid;
  border-color: transparent;
  border-width: var(--mobile-grouped-glass-border-width, 0px);
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.glass-card--backdrop { position:relative; background-color:transparent; }
.glass-card__tint {
  position:absolute; top:0; bottom:0; left:0; right:0; border-radius:28px;
  background-color:rgba(255,255,255,.85); pointer-events:none;
}
.glass-card__tint--dark {
  background-color:rgba(40,40,40,.62);
  border:1px solid rgba(255,255,255,.45);
}
.glass-card__tint--frosted { background-color:rgba(255,255,255,.5); }
/* #ifdef APP-ANDROID */
/* Android's backdrop filter already adds a veil over a live surface. */
.glass-card__tint.glass-card__tint--frosted { background-color:rgba(255,255,255,.2); }
/* #endif */
.glass-card__tint--frosted.glass-card__tint--dark {
  background-color:rgba(30,30,30,.25); border-color:rgba(255,255,255,.17);
}
.glass-card--lit { position:relative; }
.glass-card__blur {
  position:absolute; top:0; bottom:0; left:0; right:0;
  border-radius:28px; overflow:hidden; pointer-events:none;
}
/* #endif */
/* #ifdef H5 */
/* Keep the border box stable before and after the lens takes over. */
.glass-card--lit { box-sizing:border-box; border:1px solid transparent; }
@media not ((prefers-reduced-transparency:reduce) or (prefers-contrast:more) or (forced-colors:active)) {
  .glass-card--lit { background:color-mix(in srgb,var(--mobile-workspace-surface) 85%,transparent); backdrop-filter:blur(3px) saturate(150%); box-shadow:var(--lens-rim),0 10px 22px #10132812; }
  .mobile-appearance-dark .glass-card--lit:not([data-glass-paint]) { background:rgb(40 40 40 / 62%); border-color:rgb(255 255 255 / var(--mobile-glass-card-edge-alpha,.45)); }
}
/* #endif */
</style>
