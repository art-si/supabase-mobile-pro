<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref } from 'vue'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
// #endif
import { nativeOverlayHostKey, nextWorkspaceOverlayId } from '../overlay-identity'
import { createNativeOverlayStack } from '../native-overlay-stack'
import { useAppearancePreference, usesManagedWorkspaceAppearance } from '../appearance-preference'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
// #ifndef APP && VUE3-VAPOR
import MobileLoadingStatus from './MobileLoadingStatus.vue'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
// Mini Program class attributes on the component host don't reach this view.
const props = defineProps<{ containerClass: string | string[]; scrollBodyId?: string; protectWeixinCapsule?: boolean; appearanceManaged?: boolean; nativeStyle?: Record<string, string>; refreshable?: boolean; refreshing?: boolean; refreshDisabled?: boolean }>()
const emit = defineEmits<{ refresh: [] }>()
function requestRefresh() {
  if (!props.refreshing && !props.refreshDisabled) emit('refresh')
}
const appearance = (props.appearanceManaged || usesManagedWorkspaceAppearance()) ? useAppearancePreference() : undefined
const appearanceClass = computed(() => appearance?.modeClass.value || '')
// #ifdef APP-HARMONY && VUE3-VAPOR
if (appearance) {
  const { isDark } = appearance
  let visible = false
  function syncStatusBar(dark: boolean) {
    uni.setNavigationBarColor({
      frontColor: dark ? '#ffffff' : '#000000',
      backgroundColor: dark ? '#1c1c1e' : '#f0f1f3'
    })
  }
  onPageShow(() => {
    visible = true
    syncStatusBar(isDark.value)
  })
  onPageHide(() => { visible = false })
  watch(isDark, dark => { if (visible) syncStatusBar(dark) })
}
// #endif
const systemInsets = useSystemInsets()
// Native text widgets need the same resolved tokens as their surrounding views.
// Keep the palette supplied by the consumer; Pro only passes its presentation on.
const providedStyles = computed<Record<string, string>>(() => {
  const styles = { ...systemInsets.value, ...props.nativeStyle }
  // #ifdef APP && VUE3-VAPOR
  // The directory palette supplies its own native text colors in both modes.
  const classes = Array.isArray(props.containerClass) ? props.containerClass : props.containerClass.split(' ')
  if (appearance?.isDark.value && !classes.includes('mobile-directory')) {
    return { '--mobile-workspace-ink': '#f5f5f7', '--mobile-workspace-muted': '#c1c1c8', ...styles }
  }
  // #endif
  return styles
})
provide(systemInsetsKey, providedStyles)
const overlayHostId = nextWorkspaceOverlayId()
// #ifdef APP && VUE3-VAPOR
const overlayReady = ref(false)
provide(nativeOverlayHostKey, { selector: '#' + overlayHostId, ready: overlayReady, stack: createNativeOverlayStack() })
onMounted(async () => {
  await nextTick()
  overlayReady.value = true
})
onBeforeUnmount(() => { overlayReady.value = false })
// #endif
</script>

<template>
  <view :id="overlayHostId" class="mobile-workspace" :class="[containerClass, appearanceClass, scrollBodyId ? 'mobile-workspace--scroll-body' : '', refreshable ? 'mobile-workspace--refreshable' : '']" :style="providedStyles">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view class="mobile-workspace__status-cover" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    <view v-if="protectWeixinCapsule" class="mobile-workspace__capsule-cover" aria-hidden="true" />
    <!-- #endif -->
    <slot name="header" />
    <!-- #ifdef APP && VUE3-VAPOR -->
    <scroll-view v-if="scrollBodyId" :id="scrollBodyId" class="mobile-workspace__scroll-body" direction="vertical"
      :refresher-enabled="refreshable && !refreshDisabled" :refresher-triggered="refreshing"
      :refresher-default-style="appearance?.isDark.value ? 'white' : 'black'" refresher-background="transparent"
      @refresherrefresh="requestRefresh">
      <slot />
    </scroll-view>
    <slot v-else />
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <scroll-view v-if="refreshable" :id="scrollBodyId" class="mobile-workspace__refresh-body"
      scroll-y enhanced :refresher-enabled="!refreshDisabled" :refresher-triggered="refreshing"
      refresher-default-style="none" refresher-background="transparent" @refresherrefresh="requestRefresh">
      <template #refresher>
        <view class="mobile-workspace__refresh-head" :aria-hidden="!refreshing || undefined">
          <MobileLoadingStatus indicator-only label="正在刷新" />
        </view>
      </template>
      <slot />
    </scroll-view>
    <slot v-else />
    <!-- #endif -->
    <slot name="overlay" />
  </view>
</template>

<style>
/* #ifndef APP && VUE3-VAPOR */
.mobile-workspace--refreshable {
  display: flex;
  flex-direction: column;
  height: 100vh;
  /* #ifdef H5 */
  height: 100dvh;
  overscroll-behavior-y: contain;
  /* #endif */
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
}
.mobile-workspace__refresh-body {
  flex: 1 1 0;
  height: 0;
  min-height: 0;
  width: 100%;
  overscroll-behavior-y: contain;
}
.mobile-workspace__refresh-head {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--mobile-touch-min, 44px);
  --mobile-loading-size: 20px;
  --mobile-loading-gap: 0px;
  pointer-events: none;
}
/* #endif */
/* #ifdef MP-WEIXIN */
.mobile-workspace__capsule-cover {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 20;
  height: var(--mobile-capsule-top, 0px);
  background-color: var(--mobile-workspace-canvas, #fff);
  pointer-events: none;
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-workspace__status-cover {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: var(--mobile-safe-top, 0px);
  z-index: 20;
  background-color: var(--mobile-workspace-canvas, #f2f3f6);
  pointer-events: none;
}
.mobile-workspace.mobile-workspace--scroll-body {
  display: flex;
  flex-direction: column;
  height: var(--mobile-window-height, 100%);
  min-height: 0;
  padding-bottom: 0;
}
.mobile-workspace__scroll-body {
  flex: 1;
  min-height: 0;
  width: 100%;
}
/* #endif */
</style>
