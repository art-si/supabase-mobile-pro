<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref } from 'vue'
import { nativeOverlayHostKey, nextWorkspaceOverlayId } from '../overlay-identity'
import { createNativeOverlayStack } from '../native-overlay-stack'
import { useAppearancePreference, usesManagedWorkspaceAppearance } from '../appearance-preference'
import { systemInsetsKey, useSystemInsets } from '../system-insets'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
// Mini Program class attributes on the component host don't reach this view.
const props = defineProps<{ containerClass: string | string[]; scrollBodyId?: string; protectWeixinCapsule?: boolean; appearanceManaged?: boolean; nativeStyle?: Record<string, string> }>()
const appearance = (props.appearanceManaged || usesManagedWorkspaceAppearance()) ? useAppearancePreference() : undefined
const appearanceClass = computed(() => appearance?.modeClass.value || '')
const systemInsets = useSystemInsets()
// Native text widgets need the same resolved tokens as their surrounding views.
// Keep the palette supplied by the consumer; Pro only passes its presentation on.
const providedStyles = computed(() => ({ ...systemInsets.value, ...props.nativeStyle }))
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
  <view :id="overlayHostId" class="mobile-workspace" :class="[containerClass, appearanceClass, scrollBodyId ? 'mobile-workspace--scroll-body' : '']" :style="providedStyles">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view class="mobile-workspace__status-cover" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    <view v-if="protectWeixinCapsule" class="mobile-workspace__capsule-cover" aria-hidden="true" />
    <!-- #endif -->
    <slot name="header" />
    <!-- #ifdef APP && VUE3-VAPOR -->
    <scroll-view v-if="scrollBodyId" :id="scrollBodyId" class="mobile-workspace__scroll-body" direction="vertical">
      <slot />
    </scroll-view>
    <slot v-else />
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <slot />
    <!-- #endif -->
    <slot name="overlay" />
  </view>
</template>

<style>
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
