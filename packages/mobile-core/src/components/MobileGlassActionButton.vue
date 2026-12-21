<script setup lang="ts">
import MobileAction from './MobileAction.vue'
import MobileCheckMark from './MobileCheckMark.vue'
import MobileIcon from './MobileIcon.vue'
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()
defineProps<{ label:string; pending?:boolean; success?:boolean; disabled?:boolean; pendingLabel?:string; successLabel?:string }>()
defineEmits<{ action:[] }>()
</script>
<template>
  <MobileAction class="glass-action" block :loading="pending" :disabled="disabled || success" :aria-busy="pending"
    :class="{ 'glass-action--merged': pending || success, 'glass-action--on': glass }" @click="$emit('action')">
    <view class="glass-action__body" :class="{ 'glass-action__body--merged': pending || success }">
      <text class="glass-action__label" aria-live="polite">{{ success ? successLabel || '已完成' : pending ? pendingLabel || '处理中…' : label }}</text>
      <view v-if="success" class="glass-action__check"><MobileCheckMark size="20px" color="var(--mobile-workspace-on-accent,#fff)" /></view>
    </view>
    <view class="glass-action__drop" :class="{ 'glass-action__drop--merged': pending || success }" aria-hidden="true">
      <slot name="icon"><MobileIcon name="arrow-right" size="18px" color="var(--mobile-workspace-on-accent,#fff)" /></slot>
    </view>
  </MobileAction>
</template>
<style scoped>
.glass-action.mobile-action { position:relative; display:flex; flex-direction:row; align-items:center; min-height:48px; padding:0; background-color:transparent; border-width:0; }
.glass-action__body,.glass-action__drop { display:flex; flex-direction:row; justify-content:center; align-items:center; min-height:48px; background-color:var(--mobile-workspace-accent); border-radius:24px; }
.glass-action__body { box-sizing:border-box; flex:1; margin-right:54px; padding:8px 12px; }
.glass-action__label { color:var(--mobile-workspace-on-accent,#fff); font-weight:600; font-size:var(--mobile-type-body,16px); text-align:center; }
.glass-action__drop { position:absolute; right:0; top:50%; margin-top:-24px; width:48px; height:48px; }
.glass-action__check { margin-left:6px; }
.glass-action__drop--merged { opacity:0; transform:translateX(-40px); }
.glass-action__body--merged { margin-right:0; }
/* #ifdef H5 */
.glass-action--on.glass-action--merged.mobile-action { opacity:1; }
.glass-action__body:not(.glass-action__body--merged) { margin-right:60px; }
.glass-action--on .glass-action__body,.glass-action--on .glass-action__drop { box-shadow:inset 0 1px 2px #fffa, inset 0 -2px 4px #0003,0 3px 7px var(--lens-halo); }
@media (prefers-reduced-motion:no-preference) {
  .glass-action--on .glass-action__body { transition:margin-right .32s var(--lens-curve,ease-out); }
  .glass-action--on .glass-action__drop { transition:transform .25s,opacity .23s; }
  .glass-action--on:active .glass-action__drop { transform:translateX(-12px) scale(1.07); }
}
/* #endif */
</style>
