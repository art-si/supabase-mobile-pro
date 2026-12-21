<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref } from 'vue'
// #ifdef H5
import { watchEffect } from 'vue'
import { onPageShow as onWebShow, onPageHide as onWebHide } from '@dcloudio/uni-app'
import { mountGlassControls } from '../web-glass-provider'
import { revealGlassPage, takeGlassTab } from '../glass-sweep'
// #endif
// #ifdef APP && VUE3-VAPOR || MP-WEIXIN
import { watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { nativeWorkbenchMetrics } from '../native-style-tokens'
// #endif
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
// #endif
import { nativeOverlayHostKey, nextWorkspaceOverlayId } from '../overlay-identity'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { harmonyBackHint, resetRootBack } from '../root-back'
import { workspaceScrollBodyKey } from '../form-focus'
import { compactTypeTokens } from '../display-settings'
onPageHide(resetRootBack)
// #endif
import { createNativeOverlayStack } from '../native-overlay-stack'
import { useAppearancePreference, usesManagedWorkspaceAppearance } from '../appearance-preference'
import { displayTokens, useControlGlass, useDisplaySettings } from '../display-settings'
import type { ThemePresetId } from '../theme'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
// #ifndef APP && VUE3-VAPOR
import MobileLoadingStatus from './MobileLoadingStatus.vue'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
// Mini Program class attributes on the component host don't reach this view.
const props = defineProps<{ containerClass: string | string[]; scrollBodyId?: string; protectWeixinCapsule?: boolean; appearanceManaged?: boolean; workbenchPreset?: ThemePresetId; nativeStyle?: Record<string, string>; refreshable?: boolean; refreshing?: boolean; refreshDisabled?: boolean; reserveBottomNav?: boolean }>()
const emit = defineEmits<{ refresh: []; more: [] }>()
function requestRefresh() {
  if (!props.refreshing && !props.refreshDisabled) emit('refresh')
}
const appearance = (props.appearanceManaged || usesManagedWorkspaceAppearance()) ? useAppearancePreference() : undefined
const display = useDisplaySettings()
const controlGlass = useControlGlass()
const displayClass = computed(() => {
  if (!display) return ''
  if (!props.workbenchPreset) return display.settings.glass === '无' ? 'mobile-glass-off' : ''
  const s = display.settings
  return [
    s.glass === '无' ? 'mobile-glass-off' : s.glass === '极致' ? 'mobile-glass-ultra' : 'mobile-glass-standard',
    s.motion === '滑动' ? 'mobile-tab-slide' : 'mobile-tab-fade',
    s.icons === '填充' ? 'mobile-leading-filled' : '',
    s.font === '衬线体' ? 'mobile-font-serif' : s.font === '等宽体' ? 'mobile-font-mono' : ''
  ]
})
const appearanceClass = computed(() => {
  const mode = appearance?.modeClass.value || ''
  // #ifdef APP && VUE3-VAPOR
  if (props.workbenchPreset) {
    const scheme = appearance?.isDark.value ? 'dark' : 'light'
    return [mode, 'mobile-workbench-' + props.workbenchPreset + '-' + scheme]
  }
  // #endif
  return mode
})
// #ifdef APP && VUE3-VAPOR || MP-WEIXIN
if (appearance) {
  const { isDark } = appearance
  let visible = false
  function syncStatusBar(dark: boolean) {
    uni.setNavigationBarColor({
      frontColor: dark ? '#ffffff' : '#000000',
      backgroundColor: dark ? '#1c1c1e' : props.workbenchPreset ? '#f2f2f7' : '#f0f1f3'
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
const layoutStyles = computed<Record<string, string>>(() => {
  const styles = { ...systemInsets.value, ...props.nativeStyle }
  // #ifdef MP-WEIXIN
  // The fixed capsule cover and the bar underneath must reserve the same space.
  if (props.protectWeixinCapsule) styles['--mobile-protected-capsule-top'] = styles['--mobile-capsule-top']
  // #endif
  // #ifdef APP && VUE3-VAPOR
  const classes = Array.isArray(props.containerClass) ? props.containerClass : props.containerClass.split(' ')
  if (props.workbenchPreset) {
    // Do not put a var() alias in a native custom property. It prevents
    // Vapor from using the role's value and is not a valid fallback.
    const width = Number.parseFloat(styles['--mobile-window-width'] || '0')
    const height = Number.parseFloat(styles['--mobile-window-height'] || '0')
    const top = Number.parseFloat(styles['--mobile-safe-top'] || '0')
    const bottom = Number.parseFloat(styles['--mobile-safe-bottom'] || '0')
    return {
      ...styles,
      ...nativeWorkbenchMetrics(width, height, top, bottom, styles['--mobile-type-title'], classes.includes('mobile-compact'))
    }
  }
  // The directory palette supplies its own native text colors in both modes.
  if (appearance && !classes.includes('mobile-directory')) {
    // Explicitly reset both colors on light mode. Vapor keeps removed inline
    // variables when a visible page is switched from dark back to light.
    const dark = appearance.isDark.value
    return {
      '--mobile-workspace-ink': dark ? '#f5f5f7' : '#172033',
      '--mobile-workspace-muted': dark ? '#c1c1c8' : '#566174',
      ...styles
    }
  }
  // #endif
  return styles
})
const providedStyles = computed(() => {
  if (!props.workbenchPreset) return layoutStyles.value
  const classes = String(props.containerClass).split(/[ ,]+/)
  const account = classes.includes('mobile-business-account')
  // #ifdef APP-HARMONY && VUE3-VAPOR
  const scale = Number(layoutStyles.value['--mobile-text-scale'])
  if (classes.includes('mobile-compact') && Number.isFinite(scale) && scale > 0) {
    const palette = display ? displayTokens(display.settings, props.workbenchPreset, !!appearance?.isDark.value, account) : {}
    const type = compactTypeTokens(display?.settings.scale || scale * 100, account)
    return { ...layoutStyles.value, ...palette, ...type, '--mobile-action-text-size': type['--mobile-type-action'] }
  }
  // #endif
  if (!display) return layoutStyles.value
  const tokens = displayTokens(display.settings, props.workbenchPreset, !!appearance?.isDark.value, account)
  // #ifdef APP-ANDROID && VUE3-VAPOR
  Object.assign(tokens, {
    '--mobile-group-radius': '24px', '--mobile-workspace-card-radius': '24px',
    '--mobile-workspace-card-padding': '16px', '--mobile-control-radius': '16px',
    '--mobile-action-primary-radius': '24px', '--tms-control-radius': '16px',
    '--mobile-list-border': 'transparent', '--mobile-rail-inset': '12px',
    '--mobile-list-label-size': tokens['--mobile-list-label-size'] || '16px',
    '--mobile-list-detail-size': tokens['--mobile-list-detail-size'] || '14px'
  })
  // #endif
  return { ...layoutStyles.value, ...tokens }
})
const rootStyles = computed(() => {
  if (!display || !props.workbenchPreset) return providedStyles.value
  return { ...providedStyles.value, backgroundColor: providedStyles.value['--mobile-workspace-canvas'] }
})
provide(systemInsetsKey, providedStyles)
// #ifdef APP-HARMONY && VUE3-VAPOR
provide(workspaceScrollBodyKey, () => props.scrollBodyId)
// #endif
const overlayHostId = nextWorkspaceOverlayId()
// #ifdef H5
let leave: (() => void) | undefined
let returning = false
function reveal(direction: number) {
  const host = document.getElementById(overlayHostId)
  if (host && controlGlass.value) leave = revealGlassPage(host, direction)
}
onWebHide(() => { returning = true; leave?.() })
onWebShow(() => {
  if (returning) void nextTick(() => reveal(-1))
  returning = false
})
onBeforeUnmount(() => leave?.())
onMounted(() => {
  const root = document.getElementById(overlayHostId)
  if (!root) return
  const direction = controlGlass.value && takeGlassTab()
  if (direction) reveal(direction)
  watchEffect(cleanup => {
    if (controlGlass.value) cleanup(mountGlassControls(root))
  }, { flush: 'post' })
})
// #endif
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
  <view :id="overlayHostId" class="mobile-workspace" :class="[containerClass, appearanceClass, displayClass, controlGlass ? 'mobile-glass-controls' : '', scrollBodyId ? 'mobile-workspace--scroll-body' : '', refreshable ? 'mobile-workspace--refreshable' : '']" :style="rootStyles">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view class="mobile-workspace__status-cover" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    <view v-if="protectWeixinCapsule" class="mobile-workspace__capsule-cover" aria-hidden="true" />
    <!-- #endif -->
    <slot name="header" />
    <!-- #ifdef APP && VUE3-VAPOR -->
    <scroll-view v-if="scrollBodyId" :id="scrollBodyId" class="mobile-workspace__scroll-body" direction="vertical"
      :class="{ 'mobile-workspace__scroll-body--above-nav': reserveBottomNav }"
      :refresher-enabled="refreshable && !refreshDisabled" :refresher-triggered="refreshing"
      :refresher-default-style="appearance?.isDark.value ? 'white' : 'black'" refresher-background="transparent"
      @refresherrefresh="requestRefresh" @scrolltolower="emit('more')">
      <slot />
    </scroll-view>
    <slot v-else />
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <scroll-view v-if="refreshable" :id="scrollBodyId" class="mobile-workspace__refresh-body"
      scroll-y enhanced :refresher-enabled="!refreshDisabled" :refresher-triggered="refreshing"
      refresher-default-style="none" refresher-background="transparent" @refresherrefresh="requestRefresh" @scrolltolower="emit('more')">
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
    <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
    <view v-if="harmonyBackHint" class="mobile-workspace__back-hint" role="status" aria-live="polite">
      <text class="mobile-workspace__back-label">{{ harmonyBackHint }}</text>
    </view>
    <!-- #endif -->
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
/* Keep the viewport, not just the last item, clear of the floating navigation. */
.mobile-workspace__scroll-body--above-nav {
  margin-bottom: calc(76px + var(--mobile-safe-bottom, 0px));
}
/* #endif */
/* #ifdef APP-HARMONY && VUE3-VAPOR */
.mobile-workspace__back-hint {
  position: fixed;
  left: 0;
  right: 0;
  bottom: calc(92px + var(--mobile-safe-bottom, 0px));
  z-index: 30;
  display: flex;
  flex-direction: row;
  justify-content: center;
  pointer-events: none;
}
.mobile-workspace__back-label {
  padding: 10px 18px;
  border-radius: 20px;
  color: #fff;
  background-color: rgba(28, 28, 30, .88);
  font-size: var(--mobile-type-name, 14px);
  line-height: 20px;
  text-align: center;
}
/* #endif */
</style>
