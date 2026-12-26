<script setup lang="ts">
import { useControlGlass } from '../display-settings'
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from './MobileGlassRim.vue'
// #endif
defineOptions({ options: { styleIsolation: 'apply-shared' } })
defineProps<{ backdrop?:boolean; live?:boolean; grouped?:boolean; surface?:'hybrid'|'liquid'|'frosted' }>()
const glass = useControlGlass()
</script>
<template>
  <view class="glass-card" :data-surface="surface" :data-backdrop="live ? 'live' : backdrop ? 'true' : undefined" :class="{ 'glass-card--lit': glass, 'glass-card--backdrop': glass && (backdrop || live), 'mobile-group': grouped, 'glass-card--grouped': grouped }">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="glass && (backdrop || live)" class="glass-card__blur" :style="{ backdropFilter: 'blur(5px)' }" aria-hidden="true" />
    <view v-if="glass && (backdrop || live)" class="glass-card__tint" aria-hidden="true" />
    <MobileGlassRim v-if="glass" panel :card="!backdrop && !live" />
    <!-- #endif -->
    <slot />
  </view>
</template>
<style scoped>
.glass-card { display:flex; flex-direction:column; border-radius:28px; padding:16px; min-width:0; background-color:var(--mobile-workspace-surface); }
.glass-card--grouped { padding:0; overflow:hidden; }
.glass-card--lit { box-shadow:0 6px 16px rgba(0,0,0,.09); }
/* #ifdef APP && VUE3-VAPOR */
.glass-card--backdrop { position:relative; background-color:transparent; }
.glass-card__tint {
  position:absolute; top:0; bottom:0; left:0; right:0; border-radius:28px;
  background-color:var(--mobile-workspace-surface); opacity:.85;
  border:1px solid var(--mobile-glass-panel-edge,rgba(255,255,255,.52));
}
.glass-card--lit { position:relative; }
.glass-card__blur {
  position:absolute; top:0; bottom:0; left:0; right:0;
  border-radius:28px; overflow:hidden; pointer-events:none;
}
.glass-card__tint { opacity:.77; pointer-events:none; }
/* #endif */
/* #ifdef H5 */
/* Keep the border box stable before and after the lens takes over. */
.glass-card--lit { box-sizing:border-box; border:1px solid transparent; }
@media not ((prefers-reduced-transparency:reduce) or (prefers-contrast:more) or (forced-colors:active)) {
  .glass-card--lit { background:color-mix(in srgb,var(--mobile-workspace-surface) 85%,transparent); backdrop-filter:blur(3px) saturate(150%); box-shadow:var(--lens-rim),0 10px 22px #10132812; }
}
/* #endif */
</style>
