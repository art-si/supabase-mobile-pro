<script setup lang="ts">
import { ref, watch } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
// #ifdef APP && VUE3-VAPOR
import { onBackPress } from '@dcloudio/uni-app'
import { onBeforeUnmount } from 'vue'
import { activateActionKey, preventActionKey } from '../../../utils/forms/action-keyboard'
// #endif
defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{
  name: string
  mark: string
  message?: string
  error?: string
  action?: string
  actionAsLink?: boolean
  secondaryAction?: string
  contained?: boolean
  loadingAction?: string
  fullMark?: boolean
}>()
const markFailed = ref(false)
// #ifdef H5
const markReady = ref(false)
// #endif
watch(() => props.mark, () => {
  markFailed.value = false
  // #ifdef H5
  markReady.value = false
  // #endif
})
const emit = defineEmits<{ action: []; secondary: [] }>()
// #ifdef APP && VUE3-VAPOR
let mounted = true
onBeforeUnmount(() => { mounted = false })
onBackPress(options => {
  if (!mounted || options?.from === 'navigateBack' || props.error || !props.loadingAction) return false
  emit('secondary')
  return true
})
// #endif
</script>

<template>
  <view class="mobile-startup" :class="{ 'mobile-startup--contained': contained, 'mobile-startup--canvas': fullMark }">
    <view class="mobile-startup__content">
      <view class="mobile-startup__mark" aria-hidden="true">
        <!-- #ifdef H5 -->
        <!-- A decoded logo can paint immediately. Uni-image sets its background after mount. -->
        <text v-if="mark && !markFailed && !markReady" class="mobile-startup__initial mobile-startup__pending">{{ name.slice(0, 1) }}</text>
        <img v-if="mark && !markFailed" :key="mark" class="mobile-startup__image" :class="{ 'mobile-startup__image--full': fullMark }"
          :src="mark" decoding="sync" alt="" @load="markReady = true" @error="markFailed = true" />
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <image v-if="mark && !markFailed" :key="mark" class="mobile-startup__image" :class="{ 'mobile-startup__image--full': fullMark }"
          :src="mark" mode="aspectFit" alt="" @error="markFailed = true" />
        <!-- #endif -->
        <text v-else class="mobile-startup__initial">{{ name.slice(0, 1) }}</text>
      </view>
      <text class="mobile-startup__title" role="heading" aria-level="1">{{ name }}</text>
      <text v-if="error" class="mobile-startup__message" role="alert">{{ error }}</text>
      <text v-else class="mobile-startup__message" role="status">{{ message || '正在启动…' }}</text>
      <view v-if="!error" class="mobile-startup__signal" aria-hidden="true" />
      <view v-if="error" class="mobile-startup__actions">
        <MobileAction v-if="action && actionAsLink" variant="link" @click="emit('action')">{{ action }}</MobileAction>
        <!-- #ifdef APP && VUE3-VAPOR -->
        <view v-else-if="action" class="mobile-startup__native-action" role="button" tabindex="0" :aria-label="action"
          hover-class="mobile-startup__native-action--pressed" @click="emit('action')"
          @keydown="preventActionKey" @keyup="activateActionKey($event, () => emit('action'))">
          <text class="mobile-startup__native-label">{{ action }}</text>
        </view>
        <!-- #endif -->
        <!-- #ifndef APP && VUE3-VAPOR -->
        <MobileAction v-else-if="action" tone="primary" block @click="emit('action')">{{ action }}</MobileAction>
        <!-- #endif -->
        <MobileAction v-if="secondaryAction" variant="link" @click="emit('secondary')">{{ secondaryAction }}</MobileAction>
      </view>
      <MobileAction v-else-if="loadingAction" class="mobile-startup__cancel" variant="link" @click="emit('secondary')">{{ loadingAction }}</MobileAction>
    </view>
  </view>
</template>

<style scoped>
.mobile-startup {
  display:flex; flex:1; flex-direction:column; align-items:center; justify-content:center;
  box-sizing:border-box; padding:var(--mobile-space-4,16px); background-color:var(--mobile-workspace-search-surface,var(--mobile-workspace-canvas,#f2f2f7));
}
/* #ifndef APP */
.mobile-startup { min-height:100vh; }
/* #endif */
/* #ifdef H5 */
.mobile-startup {
  position:fixed; inset:0; z-index:1;
  min-height:0; overflow:auto; justify-content:flex-start;
  padding: max(var(--mobile-space-4, 16px), env(safe-area-inset-top, 0px))
    max(var(--mobile-space-4, 16px), env(safe-area-inset-right, 0px))
    max(var(--mobile-space-4, 16px), env(safe-area-inset-bottom, 0px))
    max(var(--mobile-space-4, 16px), env(safe-area-inset-left, 0px));
}
.mobile-startup--contained { position:absolute; width:100%; height:100%; }
.mobile-startup__content { flex:none; margin-block:auto; }
.mobile-startup__title, .mobile-startup__message { overflow-wrap:anywhere; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-startup { min-height:var(--mobile-window-height); }
/* #endif */
.mobile-startup__cancel { margin-top:var(--mobile-space-3); }
.mobile-startup__content { display:flex; flex-direction:column; align-items:center; width:100%; max-width:320px; min-width:0; }
.mobile-startup__mark {
  flex-shrink:0;
  width:var(--mobile-splash-mark-size,64px);
  height:var(--mobile-splash-mark-size,64px);
  display:flex; align-items:center; justify-content:center;
  border-radius:12px;
  overflow:hidden;
  margin-bottom:var(--mobile-space-4,16px);
  background-color:var(--mobile-workspace-canvas);
}
.mobile-startup__initial { font-size:28px; font-weight:700; color:var(--mobile-workspace-accent,#5145bf); }
.mobile-startup--canvas { background-color:var(--mobile-workspace-canvas); }
.mobile-startup__image { width:82%; height:82%; border-radius:12px; overflow:hidden; }
/* #ifdef H5 */
.mobile-startup__mark { position: relative; }
.mobile-startup__pending { position: absolute; }
.mobile-startup__image { position: relative; display: block; object-fit: contain; }
/* #endif */
.mobile-startup__image--full { width:100%; height:100%; }
.mobile-startup__title { color:var(--mobile-workspace-ink); font-size:var(--mobile-type-title); font-weight:var(--mobile-font-bold); line-height:1.4; text-align:center; }
.mobile-startup__message { margin-top:var(--mobile-space-1); color:var(--mobile-workspace-muted); font-size:var(--mobile-type-name); line-height:1.45; text-align:center; }
.mobile-startup__signal { margin-top:var(--mobile-space-4); width:var(--mobile-space-8); height:var(--mobile-space-1); border-radius:var(--mobile-pill-radius,999px); background-color:var(--mobile-workspace-accent); }
.mobile-startup__actions { display:flex; flex-direction:column; align-items:center; width:100%; max-width:240px; margin-top:var(--mobile-space-5); gap:var(--mobile-space-1); }
/* #ifdef APP && VUE3-VAPOR */
.mobile-startup__native-action {
  display:flex; flex-direction:row; align-items:center; justify-content:center; width:100%;
  min-height:44px; padding:8px var(--mobile-space-3,12px);
  border-radius:var(--mobile-control-radius,12px);
  background-color:var(--mobile-workspace-accent,#4f46e5);
}
.mobile-startup__native-action--pressed { opacity:.82; }
.mobile-startup__native-label { color:var(--mobile-workspace-on-accent,#fff); font-size:var(--mobile-type-body,16px); font-weight:700; }
/* #endif */
/* #ifdef H5 */
@media (prefers-reduced-motion:no-preference) {
  .mobile-startup__signal { animation:mobile-starting 1.65s ease-in-out infinite; }
  @keyframes mobile-starting { 0%,100% { opacity:.35; } 50% { opacity:1; } }
}
/* #endif */
</style>
