<script setup lang="ts">
import { useControlGlass } from '../display-settings'
defineProps<{ backdrop?:boolean; live?:boolean }>()
const glass = useControlGlass()
</script>
<template>
  <view class="glass-card" :data-backdrop="live ? 'live' : backdrop ? 'true' : undefined" :class="{ 'glass-card--lit': glass, 'glass-card--backdrop': glass && (backdrop || live) }">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="glass && (backdrop || live)" class="glass-card__tint" aria-hidden="true" />
    <!-- #endif -->
    <slot />
  </view>
</template>
<style scoped>
.glass-card { display:flex; flex-direction:column; border-radius:28px; padding:16px; min-width:0; background-color:var(--mobile-workspace-surface); }
.glass-card--lit { box-shadow:0 6px 16px rgba(0,0,0,.09); }
/* #ifdef APP && VUE3-VAPOR */
.glass-card--backdrop { position:relative; background-color:transparent; }
.glass-card__tint {
  position:absolute; top:0; bottom:0; left:0; right:0; border-radius:28px;
  background-color:var(--mobile-workspace-surface); opacity:.85;
  border:1px solid rgba(255,255,255,.52);
}
/* #endif */
/* #ifdef H5 */
@media not ((prefers-reduced-transparency:reduce) or (prefers-contrast:more) or (forced-colors:active)) {
  .glass-card--lit { background:color-mix(in srgb,var(--mobile-workspace-surface) 85%,transparent); backdrop-filter:blur(3px) saturate(150%); box-shadow:var(--lens-rim),0 10px 22px #10132812; }
}
/* #endif */
</style>
