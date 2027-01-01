<script setup lang="ts">
import { computed, ref } from 'vue'
// #ifdef APP && VUE3-VAPOR
import MobileNativeGlassAction from './modules/MobileNativeGlassAction.vue'
// #endif
import MobileAction from '../../../actions/MobileAction/index.vue'
// #ifdef APP-HARMONY
import MobileGlassRim from '../../surfaces/MobileGlassRim/index.vue'
// #endif
import MobileCheckMark from '../../../forms/MobileCheckMark/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
// #ifdef H5
import { onMounted, onBeforeUnmount } from 'vue'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
// #endif
const glass = useControlGlass()
const props = defineProps<{
  label:string; pending?:boolean; success?:boolean; disabled?:boolean; pendingLabel?:string; successLabel?:string; errorLabel?:string
  // #ifdef APP && VUE3-VAPOR
  nativeFit?:boolean; nativeFill?:string; nativeInk?:string
  // #endif
}>()
const emit = defineEmits<{ action:[] }>()
const state = computed(() => props.pending ? 'pending' : props.success ? 'success' : 'idle')
const caption = computed(() => props.pending ? props.pendingLabel || '处理中…' : props.success ? props.successLabel || '已完成' : props.errorLabel || props.label)
let web = false
const touched = ref(false)
// #ifdef H5
web = true
// As in GlassActionButton, measure the unclipped label using offsetWidth.
// Observing the animated box itself would feed its width back into the spring.
const sizer = ref<ElementTarget>()
const labelWidth = ref<string>()
let observer: ResizeObserver | undefined
onMounted(() => {
  const el = elementOf(sizer.value)
  if (!el || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(() => {
    labelWidth.value = el.offsetWidth ? el.offsetWidth + 'px' : undefined
  })
  observer.observe(el)
})
onBeforeUnmount(() => observer?.disconnect())
// #endif
function activate() {
  if (props.pending || props.disabled || props.success) return
  touched.value = true
  emit('action')
}
</script>
<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <MobileNativeGlassAction :caption="caption" :state="state" :disabled="!!disabled" :touched="touched" :glass="glass"
    :fit="nativeFit" :fill="nativeFill" :ink="nativeInk" @action="activate">
    <template v-if="$slots.icon" #icon><slot name="icon" /></template>
  </MobileNativeGlassAction>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <MobileAction class="glass-action" block :aria-label="web ? label : caption" :data-state="state"
     :disabled="disabled || (!web && (pending || success))" :aria-disabled="pending || success" :aria-busy="pending"
     :class="{ 'glass-action--touched': touched, 'glass-action--merged': pending || success, 'glass-action--on': glass }" @click="activate">
    <!-- #ifdef H5 -->
    <text class="glass-action__status" role="status">{{ pending || success || errorLabel ? caption : '' }}</text>
    <view class="glass-action__body" :class="{ 'glass-action__body--merged': pending || success }">
      <view class="glass-action__label" aria-hidden="true" :style="{ width: labelWidth }">
        <view ref="sizer" class="glass-action__sizer" :data-caption="caption" />
        <text :key="state" class="glass-action__word"><text
          v-for="(letter,index) in Array.from(caption)" :key="index" class="glass-action__letter"
          :style="{animationDelay:index * 10 + 'ms'}">{{ letter }}</text></text>
      </view>
    </view>
    <view :key="'icon-' + state" class="glass-action__drop" aria-hidden="true">
      <svg v-if="pending || success" width="18" height="18" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path v-if="pending" class="glass-action__spin" d="M21 12a9 9 0 1 1-6.22-8.56" />
        <path v-else class="glass-action__draw" pathLength="1" d="M4.5 12.75l6 6 9-13.5" />
      </svg>
      <slot v-else name="icon">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 12h14" />
          <path d="m11 5 7 7-7 7" />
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
  <!-- #endif -->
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
.glass-action__status { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
/* GlassLayer reads the host radius, including while the two caps merge. */
.glass-action.mobile-action { border-radius:999px; }
.glass-action--on.glass-action--merged.mobile-action { opacity:1; }
.glass-action .glass-action__body { margin-right:60px; padding:0 18px 0 24px; min-width:0; }
.glass-action .glass-action__body--merged { margin-right:0; padding-right:42px; }
.glass-action .glass-action__drop { color:var(--mobile-workspace-on-accent,#fff); }
.glass-action--merged .glass-action__drop { transform:translateX(-3px); background:transparent; }
.glass-action--on .glass-action__body,.glass-action--on:not(.glass-action--merged) .glass-action__drop { box-shadow:inset 0 1px 2px #fffa, inset 0 -2px 4px #0003,0 3px 7px var(--lens-halo); }
.glass-action__label {
  position:relative; display:flex; box-sizing:content-box; min-width:0;
  margin:-16px; padding:16px; overflow:hidden; line-height:20px;
  mask-image:linear-gradient(to right,transparent,#000 8px,#000 calc(100% - 8px),transparent),
    linear-gradient(to bottom,transparent,#000 8px,#000 calc(100% - 8px),transparent);
  mask-composite:intersect;
}
.glass-action__sizer { position:absolute; visibility:hidden; white-space:pre; width:max-content; }
.glass-action__sizer::before { content:attr(data-caption); }
.glass-action__word { white-space:pre-wrap; min-width:0; overflow-wrap:anywhere; }
@media (prefers-reduced-motion:no-preference) {
  .glass-action--on .glass-action__label { transition:width .3s cubic-bezier(.2,.8,.2,1); }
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
@media (prefers-reduced-motion:reduce) {
  .glass-action--on.glass-action--touched .glass-action__letter { animation:glass-action-in-reduced .15s ease-out both; animation-delay:0s !important; }
  .glass-action__spin { animation:glass-action-breathe 1.6s ease-in-out infinite; }
}
@keyframes glass-action-in-reduced { from { opacity:0; } }
@keyframes glass-action-breathe { 50% { opacity:.35; } }
@keyframes glass-action-draw { from { stroke-dashoffset:1; } }
/* #endif */
</style>
