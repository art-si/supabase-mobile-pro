<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileAction from './MobileAction.vue'
// #ifdef APP-HARMONY
import MobileGlassRim from './MobileGlassRim.vue'
// #endif
import MobileCheckMark from './MobileCheckMark.vue'
import MobileIcon from './MobileIcon.vue'
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()
const props = defineProps<{ label:string; pending?:boolean; success?:boolean; disabled?:boolean; pendingLabel?:string; successLabel?:string }>()
const emit = defineEmits<{ action:[] }>()
const state = computed(() => props.pending ? 'pending' : props.success ? 'success' : 'idle')
const caption = computed(() => props.pending ? props.pendingLabel || '处理中…' : props.success ? props.successLabel || '已完成' : props.label)
const touched = ref(false)
function activate() {
  if (props.pending || props.disabled || props.success) return
  touched.value = true
  emit('action')
}
</script>
<template>
  <MobileAction class="glass-action" block :aria-label="caption" :data-state="state" :disabled="disabled || pending || success" :aria-busy="pending"
     :class="{ 'glass-action--touched': touched, 'glass-action--merged': pending || success, 'glass-action--on': glass }" @click="activate">
    <!-- #ifdef H5 -->
    <view class="glass-action__body" :class="{ 'glass-action__body--merged': pending || success }">
      <text :key="state" class="glass-action__label" aria-hidden="true"><text
        v-for="(letter,index) in Array.from(caption)" :key="index" class="glass-action__letter"
        :style="{animationDelay:index * 10 + 'ms'}">{{ letter }}</text></text>
    </view>
    <view :key="'icon-' + state" class="glass-action__drop" aria-hidden="true">
      <svg v-if="pending || success" width="18" height="18" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path v-if="pending" class="glass-action__spin" d="M21 12a9 9 0 1 1-6.22-8.56" />
        <path v-else class="glass-action__draw" pathLength="1" d="M4.5 12.75l6 6 9-13.5" />
      </svg>
      <slot v-else name="icon">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 12h14m-7-7 7 7-7 7" />
        </svg>
      </slot>
    </view>
    <!-- #endif -->
    <!-- #ifndef H5 -->
    <view class="glass-action__body" :class="{ 'glass-action__body--merged': pending || success }">
      <!-- #ifdef APP-HARMONY -->
      <MobileGlassRim v-if="glass" tinted />
      <!-- #endif -->
      <text class="glass-action__label" aria-live="polite">{{ success ? successLabel || '已完成' : pending ? pendingLabel || '处理中…' : label }}</text>
      <view v-if="success" class="glass-action__check"><MobileCheckMark size="20px" color="var(--mobile-workspace-on-accent,#fff)" /></view>
    </view>
    <view class="glass-action__drop" :class="{ 'glass-action__drop--merged': pending || success }" aria-hidden="true">
      <!-- #ifdef APP-HARMONY -->
      <MobileGlassRim v-if="glass" tinted />
      <!-- #endif -->
      <slot name="icon"><MobileIcon name="arrow-right" size="18px" color="var(--mobile-workspace-on-accent,#fff)" /></slot>
    </view>
    <!-- #endif -->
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
/* #ifdef APP-HARMONY */
.glass-action__body { position:relative; }
.glass-action__body, .glass-action__drop { box-shadow:0 4px 9px rgba(16,24,40,.13); }
/* #endif */
/* #ifdef H5 */
.glass-action--on.glass-action--merged.mobile-action { opacity:1; }
.glass-action .glass-action__body { margin-right:60px; padding:0 18px 0 24px; min-width:0; }
.glass-action .glass-action__body--merged { margin-right:0; padding-right:42px; }
.glass-action .glass-action__drop { color:var(--mobile-workspace-on-accent,#fff); }
.glass-action--merged .glass-action__drop { transform:translateX(-3px); background:transparent; }
.glass-action--on .glass-action__body,.glass-action--on:not(.glass-action--merged) .glass-action__drop { box-shadow:inset 0 1px 2px #fffa, inset 0 -2px 4px #0003,0 3px 7px var(--lens-halo); }
.glass-action__label { white-space:pre-wrap; overflow-wrap:anywhere; line-height:20px; }
@media (prefers-reduced-motion:no-preference) {
  .glass-action--on .glass-action__body { transition:margin-right .3s cubic-bezier(.2,.8,.2,1),padding-right .3s cubic-bezier(.2,.8,.2,1); }
  .glass-action--on .glass-action__label,.glass-action--on .glass-action__drop { scale:var(--glass-bend,1); }
  .glass-action--on.glass-action--touched .glass-action__letter { animation:glass-action-letter .25s cubic-bezier(.2,.8,.2,1) both; }
  .glass-action--on.glass-action--touched .glass-action__drop { animation:glass-action-in .25s ease-out both; }
  .glass-action__spin { transform-origin:center; animation:glass-action-spin .8s linear infinite; }
  .glass-action--on .glass-action__draw { stroke-dasharray:1; animation:glass-action-draw .54s ease-out both; }
}
@keyframes glass-action-letter { from { opacity:0; filter:blur(10px) brightness(0); } }
@keyframes glass-action-in { from { opacity:0; filter:blur(4px); } }
@keyframes glass-action-spin { to { transform:rotate(360deg); } }
@keyframes glass-action-draw { from { stroke-dashoffset:1; } }
/* #endif */
</style>
