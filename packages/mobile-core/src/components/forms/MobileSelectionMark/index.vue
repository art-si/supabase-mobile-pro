<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileCheckbox from '../MobileCheckbox/index.vue'
// #endif
import MobileCheckMark from '../MobileCheckMark/index.vue'

defineOptions({ options: { virtualHost:true, styleIsolation:'apply-shared' } })
defineProps<{ selected:boolean; multiple?:boolean }>()
let useNativeCheck = false
// #ifdef APP && VUE3-VAPOR
useNativeCheck = true
// #endif
</script>

<template>
  <!-- The row owns the hit target and accessible state. Keep its text width stable. -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  <MobileCheckbox v-if="multiple" indicator-only shape="circle" indicator-size="22px" :model-value="selected" />
  <!-- #endif -->
  <view
    v-if="!useNativeCheck || !multiple" class="mobile-selection-mark" aria-hidden="true"
    :class="{ 'mobile-selection-mark--multiple':multiple, 'mobile-selection-mark--selected':selected }">
    <view class="mobile-selection-mark__ink" :class="{ 'mobile-selection-mark__ink--visible':selected }">
      <MobileCheckMark :size="multiple ? '18px' : '22px'"
        :color="multiple ? 'var(--mobile-workspace-on-accent,#fff)' : 'var(--mobile-workspace-accent,#0f6b5b)'" />
    </view>
  </view>
</template>

<style scoped>
/* #ifdef H5 */
.mobile-selection-mark.mobile-selection-mark--multiple[data-glass-track] { position:relative; border:0; background:transparent; overflow:visible; }
.mobile-selection-mark--multiple[data-glass-track] .mobile-selection-mark__ink { visibility:hidden; }
/* Keep the empty circle distinct from the row above the glass canvas (z-index 2). */
.mobile-selection-mark--multiple[data-glass-track]:not(.mobile-selection-mark--selected)::after {
  content:'';
  position:absolute;
  inset:0;
  z-index:3;
  pointer-events:none;
  box-sizing:border-box;
  border:2px solid var(--mobile-workspace-muted,#77817e);
  border-radius:50%;
}
/* #endif */
.mobile-selection-mark {
  display:flex;
  flex-shrink:0;
  align-items:center;
  justify-content:center;
  width:22px;
  height:22px;
  pointer-events:none;
}
.mobile-selection-mark--multiple {
  box-sizing:border-box;
  border:1px solid var(--mobile-workspace-muted,#77817e);
  border-radius:11px;
}
.mobile-selection-mark--multiple.mobile-selection-mark--selected {
  background-color:var(--mobile-workspace-accent,#0f6b5b);
  border-color:var(--mobile-workspace-accent,#0f6b5b);
}
.mobile-selection-mark__ink { opacity:0; transform:scale(.72); }
.mobile-selection-mark__ink--visible { opacity:1; transform:scale(1); }
/* #ifdef APP && VUE3-VAPOR */
.mobile-selection-mark__ink {
  transition-property:opacity, transform;
  transition-duration:160ms;
  transition-timing-function:ease-out;
}
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
@media (prefers-reduced-motion:no-preference) {
  .mobile-selection-mark--multiple { transition:background-color .14s, border-color .14s; }
  .mobile-selection-mark__ink { transition:opacity .1s, transform .12s ease-out; }
  .mobile-selection-mark__ink--visible { animation:selection-in .21s cubic-bezier(.22,1.35,.36,1); }
}
@keyframes selection-in {
  from { opacity:0; transform:scale(.58); }
  to { opacity:1; transform:scale(1); }
}
/* #endif */
</style>
