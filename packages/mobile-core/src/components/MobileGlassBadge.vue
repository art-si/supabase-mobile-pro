<script setup lang="ts">
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()
defineProps<{ label:string; flow?:boolean; speed?:number; tint?:number; dotColor?:string }>()
</script>
<template>
  <view class="glass-badge" :data-speed="speed" :data-tint="tint" :data-dot="dotColor" :class="{ 'glass-badge--flow':flow && glass }" :aria-label="label">
    <text class="glass-badge__label" :class="{ 'glass-badge__label--flow':flow && glass }">{{ label }}</text>
  </view>
</template>
<style scoped>
.glass-badge { display:flex; align-self:flex-start; border-radius:18px; padding:6px 14px; background-color:var(--mobile-workspace-surface); }
.glass-badge__label { color:var(--mobile-workspace-ink); font-size:14px; font-weight:650; }
/* #ifdef APP && VUE3-VAPOR */
.glass-badge--flow {
  min-width:64px; min-height:22px; padding:0 10px; align-items:center; justify-content:center;
  background-color:var(--mobile-workspace-accent); box-shadow:0 2px 6px rgba(0,0,0,.12);
}
.glass-badge__label--flow { color:var(--mobile-workspace-on-accent,#fff); font-size:12px; }
/* #endif */
/* #ifdef H5 */
.glass-badge--flow {
  pointer-events:none; font-weight:600; letter-spacing:-.01em;
  width:64px; height:22px; padding:0; align-items:center; justify-content:center;
  background:var(--mobile-workspace-accent); color:var(--mobile-workspace-on-accent,#fff);
}
.glass-badge--flow .glass-badge__label { color:inherit; font-size:12px; font-weight:600; line-height:1; white-space:nowrap; }
.glass-badge { position:relative; box-shadow:var(--lens-rim),0 3px 8px var(--glass-shade,#14142a12); }
.glass-badge[data-glass-moving] { box-shadow:none; background:transparent; }
.glass-badge[data-glass-moving] .glass-badge__label { opacity:0; }
/* #endif */
</style>
