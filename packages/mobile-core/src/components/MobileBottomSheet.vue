<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
import { useNativeOverlayPresentation } from '../overlay-identity'
import { onBackPress } from '@dcloudio/uni-app'
import { nextTick } from 'vue'
// #endif

import { computed, inject, provide, ref, useSlots, watch } from 'vue'
import { sheetVisibilityKey } from '../overlay-identity'
import MobileIcon from './MobileIcon.vue'
import MobileSheetFrame from './MobileSheetFrame.vue'
import { activateActionKey, preventActionKey } from '../action-keyboard'
import { useSheetPull } from '../sheet-pull'
import { useControlGlass } from '../display-settings'
import { useOverlayFocus } from '../overlay-focus'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
import { keyboardFrame } from '../keyboard-layout'
import { useVisibleViewport } from '../visible-viewport'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const visible = defineModel<boolean>({ required: true })
const props = withDefaults(defineProps<{
  title: string
  closeLabel: string
  busy?: boolean
  tall?: boolean
  fullscreen?: boolean
  initialFocus?: string
  triggerId?: string
  dialogId?: string
  rootPortal?: boolean
  /** Already mounted in MobileWorkspace's overlay slot, outside the scroll tree. */
  nativeHosted?: boolean
  compactTitle?: boolean
  anchored?: boolean
  opening?: 'stretch'|'morph'|'grow'
  resizable?: boolean
  material?: 'solid' | 'glass'
  glassControls?: boolean
  hideToolbar?: boolean
  hideFooter?: boolean
  zIndex?: number
  bodyHeight?: number
  bodyId?: string
  bodyScrollTarget?: string
  keyboardHeight?: number
  refreshable?: boolean
  refreshing?: boolean
  refreshStyle?: 'black' | 'white'
}>(), { zIndex: 40 })
const emit = defineEmits<{ 'after-enter': []; 'after-leave': []; refresh: []; 'reach-bottom': [] }>()
const slots = useSlots()
// Probe slot presence in JS; expose only a boolean to the native render condition.
function hasHeading() { return Boolean(slots.heading) }
// A stable named slot keeps Vapor from dropping content on the first open.
function hasToolbar() { return !props.hideToolbar && Boolean(slots.toolbar) }
function hasFooter() { return !props.hideFooter && Boolean(slots.footer) }
const panel = ref<HTMLElement | { $el?: unknown }>()
const systemInsets = inject(systemInsetsKey, useSystemInsets, true)
const parentSheet = inject(sheetVisibilityKey, undefined)
provide(sheetVisibilityKey, visible)
// #ifdef APP && VUE3-VAPOR
const { host: nativeOverlayHost, presented: nativePresented, zIndex: nativeZIndex, isTop: nativeIsTop } = useNativeOverlayPresentation(() => visible.value, () => props.zIndex)
// #endif
const lockScroll = computed(() => {
  // #ifdef H5
  return !parentSheet?.value
  // #endif
  return true
})
const visualBounds = useVisibleViewport(() => visible.value)
// #ifdef MP-WEIXIN
const resizedWindowHeight = ref<number>()
// #endif
const bounds = computed(() => {
  // #ifdef MP-WEIXIN || APP && VUE3-VAPOR
  if (props.keyboardHeight) {
    let current = uni.getWindowInfo().windowHeight
    // #ifdef MP-WEIXIN
    current = resizedWindowHeight.value ?? current
    // #endif
    return keyboardFrame(nativeHeight, current, props.keyboardHeight)
  }
  // #endif
  return visualBounds.value
})
// #ifdef MP-WEIXIN || APP && VUE3-VAPOR
let nativeHeight = 0
watch(visible, (open, _, onCleanup) => {
  if (!open) return
  const initial = uni.getWindowInfo()
  nativeHeight = initial.windowHeight
  // #ifdef MP-WEIXIN
  let lastWidth = initial.windowWidth
  let lastScreenHeight = initial.screenHeight
  const resize = () => {
    const { windowWidth, windowHeight, screenHeight } = uni.getWindowInfo()
    // Keyboard-only resizes must not replace the height measured without it.
    if (!props.keyboardHeight && (windowWidth !== lastWidth || screenHeight !== lastScreenHeight)) {
      nativeHeight = windowHeight
    }
    lastWidth = windowWidth
    lastScreenHeight = screenHeight
    resizedWindowHeight.value = windowHeight
  }
  uni.onWindowResize?.(resize)
  onCleanup(() => {
    uni.offWindowResize?.(resize)
    resizedWindowHeight.value = undefined
  })
  // #endif
}, { immediate: true })
// #endif

const inheritedTheme = ref('')
// #ifdef H5
import { mountGlassControls } from '../web-glass-provider'
const themeOrigin=ref<HTMLElement | { $el?: unknown }>()
// Body portals no longer inherit the opener's page-level theme. Copy only the
// presentation roles used by the sheet; never change the global document theme.
const portalThemeRoles = [
  '--lens-rim', '--lens-panel', '--lens-panel-line', '--lens-panel-shadow',
  '--mobile-workspace-canvas', '--mobile-workspace-surface', '--mobile-workspace-ink',
  '--mobile-workspace-muted', '--mobile-workspace-line', '--mobile-workspace-accent', '--mobile-workspace-on-accent',
  '--mobile-workspace-search-surface', '--mobile-glass-rail', '--mobile-glass-line', '--mobile-glass-shadow',
  '--mobile-workspace-accent-surface', '--mobile-workspace-focus', '--mobile-workspace-max-width',
  '--mobile-type-title', '--mobile-type-heading', '--mobile-type-action', '--mobile-type-body',
  '--mobile-type-label', '--mobile-space-1', '--mobile-space-2', '--mobile-space-3', '--mobile-space-4',
  '--mobile-touch-min', '--mobile-control-radius', '--mobile-sheet-radius', '--mobile-font-semibold',
  '--mobile-pill-radius', '--mobile-hairline', '--mobile-workspace-card-radius', '--mobile-workspace-action-height',
  '--mobile-space-5', '--mobile-space-6', '--mobile-space-7', '--mobile-space-8', '--mobile-type-name', '--mobile-type-caption',
  '--mobile-sheet-close-fill', '--mobile-sheet-close-radius',
  '--mobile-sheet-close-shadow', '--mobile-sheet-close-pressed',
  '--tms-text', '--tms-red-strong', '--mobile-workspace-danger', '--mobile-type-input',
  '--tms-primary', '--tms-primary-strong', '--tms-primary-soft', '--tms-surface',
  '--tms-surface-soft', '--tms-line-subtle', '--tms-text-strong', '--tms-muted',
  '--smis-primary', '--smis-primary-strong', '--smis-primary-soft', '--smis-surface',
  '--smis-surface-soft', '--smis-line-subtle', '--smis-text-strong', '--smis-muted'
] as const
watch([visible, () => props.triggerId, () => props.rootPortal, themeOrigin], ([open, trigger, portal, origin], _, onCleanup) => {
  if (!open || !portal || typeof document === 'undefined') return
  const sync = () => {
    const scope = origin instanceof HTMLElement ? origin : origin?.$el
    const source = (trigger && document.getElementById(trigger)) || scope
    if (!(source instanceof HTMLElement)) { inheritedTheme.value = ''; return }
    const style = getComputedStyle(source)
    const roles = portalThemeRoles.flatMap(role => {
      const value = style.getPropertyValue(role).trim()
      return value && !/[;{}<>\r\n]/.test(value) && !/url\s*\(/i.test(value) ? [role + ':' + value + ';'] : []
    })
    if (style.colorScheme === 'dark' || style.colorScheme === 'light') roles.push('color-scheme:' + style.colorScheme + ';')
    inheritedTheme.value = roles.join('')
  }
  const mode = window.matchMedia('(prefers-color-scheme: dark)')
  mode.addEventListener?.('change', sync)
  // A body portal outlives the paint which changed the user's app theme.
  const observer = new MutationObserver(sync)
  const source = (trigger && document.getElementById(trigger)) || (origin instanceof HTMLElement ? origin : origin?.$el)
  const page = source instanceof HTMLElement ? source.closest('.mobile-workspace') : null
  if (page) observer.observe(page, { attributes:true, attributeFilter:['style','class'] })
  onCleanup(() => { observer.disconnect(); mode.removeEventListener?.('change', sync) })
  sync()
}, { flush:'sync' })
// #endif

const fluid = inject('mobile-fluid-motion', false)
const controlGlass = useControlGlass()
// #ifdef H5
watch([visible, panel, controlGlass, () => props.rootPortal], ([open, host, enabled, portal], _, cleanup) => {
  if (!open || !enabled || !portal) return
  const el = host instanceof HTMLElement ? host : host?.$el
  if (!(el instanceof HTMLElement) || el.closest('.mobile-workspace')) return
  if (el.querySelector('.mobile-calendar,.mobile-time__button')) cleanup(mountGlassControls(el))
}, { flush:'post' })
// #endif
const glassSurface = computed(() => !props.fullscreen && !props.tall && (props.material === 'glass' || (!props.material && controlGlass.value)))
const pull = useSheetPull(() => fluid && visible.value && !props.busy && !props.fullscreen
  && !props.keyboardHeight && !props.anchored, close)
const { shade: pullShade } = pull
// #ifdef APP && VUE3-VAPOR
const nativeMounted = ref(false)
const nativeRaised = ref(false)
const nativeVisible = computed(() => fluid ? nativeMounted.value : nativePresented.value)
// Keep a single source for the live transform and scrim opacity. Native
// class merging must not leave a mounted sheet in its hidden pose.
const nativeShade = computed(() => fluid
  ? { opacity: nativeRaised.value ? 1 : 0, ...pullShade.value }
  : {})
// #endif
const popupStyle = computed(() => {
  const insets = props.rootPortal ? Object.entries(systemInsets.value).map(([key, val]) => `${key}:${val};`).join('') : ''
  const fit = bounds.value
  const viewport = fit ? `bottom:${fit.bottom}px;--mobile-sheet-viewport-height:${fit.height}px;--mobile-sheet-safe-bottom:0px;` : ''
  // #ifdef APP && VUE3-VAPOR
  const bottom = fit ? '0px' : systemInsets.value['--mobile-safe-bottom'] || '0px'
  const radius = props.fullscreen ? 'border-radius:0;' : 'border-top-left-radius:24px;border-top-right-radius:24px;'
  return 'width:100%;max-width:560px;overflow:hidden;' + radius
    + `padding-bottom:${bottom};background-color:var(--mobile-workspace-surface,#fff);${insets}${viewport}`
    + (fluid ? pull.transform.value || (nativeRaised.value ? 'transform:translateY(0px);' : 'transform:translateY(100%);') : '')
  // #endif
  // Style the actual clipped frame, not a descendant inside the body portal.
  const popupRadius = props.fullscreen ? 'border-radius:0;' : 'border-radius:var(--mobile-sheet-radius,24px) var(--mobile-sheet-radius,24px) 0 0;'
  return `width:100%;max-width:var(--mobile-workspace-max-width,560px);margin-inline:auto;overflow:hidden;` + popupRadius
    + 'padding-bottom:var(--mobile-sheet-safe-bottom,var(--mobile-safe-bottom,env(safe-area-inset-bottom,0px)));'
    + 'background:var(--mobile-sheet-frame-fill,var(--mobile-workspace-surface,var(--tms-surface,var(--smis-surface,#fff))));'
    + viewport + inheritedTheme.value + pull.transform.value
})
const panelSize = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const height = bounds.value?.height || Number.parseFloat(systemInsets.value['--mobile-window-height'] || '0')
  if (height > 0) {
    const safeTop = Number.parseFloat(systemInsets.value['--mobile-safe-top'] || '0')
    const safeBottom = bounds.value ? 0 : Number.parseFloat(systemInsets.value['--mobile-safe-bottom'] || '0')
    const available = Math.max(0, height - safeTop - safeBottom)
    const maxHeight = available + 'px'
    if (props.fullscreen) return { maxHeight, height: maxHeight }
    return props.tall ? { maxHeight, height: Math.min(available * 0.9, 800) + 'px' } : { maxHeight }
  }
  // #endif
  return {}
})
const bodyStyle = computed(() => props.bodyHeight === undefined ? undefined : { height: `${props.bodyHeight}px` })
// #ifdef APP && VUE3-VAPOR
// Keep native conditional slot content in this component's own render scope.
watch(nativePresented, async (open, previous, cleanup) => {
  if (fluid) {
    if (!open && !nativeMounted.value) return
    let start: ReturnType<typeof setTimeout> | undefined
    if (open) {
      nativeMounted.value = true
      start = setTimeout(() => { nativeRaised.value = true }, 32)
    } else nativeRaised.value = false
    const end = setTimeout(() => {
      if (open) emit('after-enter')
      else {
        nativeMounted.value = false
        emit('after-leave')
      }
    }, open ? 332 : 200)
    cleanup(() => {
      clearTimeout(start)
      clearTimeout(end)
    })
    return
  }
  if (!open && previous === undefined) return
  await nextTick()
  if (open !== nativePresented.value) return
  if (open) emit('after-enter')
  else emit('after-leave')
}, { immediate: true })
onBackPress(() => {
  if (!visible.value || !nativeIsTop()) return false
  close()
  return true
})
// #endif
useOverlayFocus(visible, {
  panel: () => panel.value, initial: props.initialFocus, cancel: close,
  trigger: () => {
    // #ifdef H5
    return props.triggerId ? document.getElementById(props.triggerId) : null
    // #endif
    return null
  }
})

function close() {
  if (visible.value && !props.busy) visible.value = false
}
</script>

<template>
  <!-- #ifdef H5 -->
  <view v-if="rootPortal" ref="themeOrigin" aria-hidden="true" style="display:none" />
  <!-- #endif -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  <!-- Keep a hosted fixed root attached when Android restores this page.
       Only its contents need to be rebuilt for a new discussion. -->
  <Teleport v-if="nativeHosted || nativeVisible" :to="nativeOverlayHost?.selector || ''" :disabled="nativeHosted || !nativeOverlayHost">
  <view v-show="nativeVisible" class="mobile-native-sheet" :style="{ zIndex: nativeZIndex }">
    <view class="mobile-native-sheet__scrim" :style="nativeShade"
      :class="{ 'mobile-native-sheet__scrim--motion': fluid }" aria-hidden="true" @click="close" @touchmove.stop.prevent />
    <view v-if="nativeVisible" class="mobile-native-sheet__surface" :style="popupStyle"
      :class="{ 'mobile-native-sheet__surface--moving': fluid, 'mobile-native-sheet__surface--open': fluid && nativeRaised, 'mobile-native-sheet__surface--glass': controlGlass && glassSurface }">
    <view :id="dialogId" ref="panel" class="mobile-sheet" :style="panelSize" :class="{ 'mobile-sheet--glass-controls': glassControls, 'mobile-sheet--tall': tall || fullscreen, 'mobile-sheet--fullscreen': fullscreen, 'mobile-sheet--compact-title': compactTitle }"
      role="dialog" aria-modal="true" :aria-label="title" :aria-busy="busy || undefined" tabindex="-1"
    >
      <view class="mobile-sheet__header" @touchstart="pull.start" @touchmove="pull.move"
        @touchend="pull.end" @touchcancel="pull.cancel" :class="{ 'mobile-sheet__header--custom': hasHeading(), 'mobile-sheet__header--controls': glassControls && hasToolbar(), 'mobile-sheet__header--compact': compactTitle }">
        <view v-if="hasHeading()" class="mobile-sheet__heading"><slot name="heading" /></view>
        <text v-else class="mobile-sheet__title" :class="{ 'mobile-sheet__title--compact': compactTitle }" role="heading" aria-level="2">{{ title }}</text>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
          class="mobile-action mobile-action--icon mobile-sheet__close" :class="{ 'mobile-sheet__close--controls': glassControls }"
          role="button" :tabindex="busy ? -1 : 0" :disabled="busy" :aria-label="closeLabel"
          hover-class="mobile-action--pressed"
          @click="close"
        ><MobileIcon name="close" size="20px" color="var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))" aria-hidden="true" /></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          class="mobile-action mobile-action--icon mobile-sheet__close" :class="{ 'mobile-sheet__close--controls': glassControls }"
          role="button" :tabindex="busy ? -1 : 0" :disabled="busy" :aria-label="closeLabel"
          hover-class="mobile-action--pressed"
          @click="close" @keydown="preventActionKey" @keyup="activateActionKey($event, close)"
        ><MobileIcon name="close" size="20px" color="var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))" aria-hidden="true" /></button>
<!-- #endif -->
      </view>
      <view v-if="hasToolbar()" class="mobile-sheet__toolbar" :class="{ 'mobile-sheet__toolbar--controls': glassControls }"><slot name="toolbar" /></view>
      <scroll-view :id="bodyId" class="mobile-sheet__body" :class="{ 'mobile-sheet__body--tall': tall || fullscreen }" :style="bodyStyle" :scroll-y="!fullscreen" enhanced :show-scrollbar="false"
        :scroll-into-view="bodyScrollTarget"
        :refresher-enabled="refreshable && !busy" :refresher-triggered="refreshing"
        :refresher-default-style="refreshStyle || 'black'" refresher-background="transparent"
        :lower-threshold="64" @scrolltolower="emit('reach-bottom')"
        @refresherrefresh="emit('refresh')"><slot /></scroll-view>
      <view v-if="hasFooter()" class="mobile-sheet__footer"><slot name="footer" /></view>
      <slot name="overlay" />
    </view>
    </view>
  </view>
  </Teleport>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <MobileSheetFrame
    :open="visible"
    :root-portal="rootPortal" :z-index="zIndex" :lock-scroll="lockScroll"
    :dismissible="!busy"
    :panel-style="popupStyle" :pull-shade="pullShade"
    :anchor-id="anchored ? triggerId : undefined" :opening="opening"
    :resizable="resizable && !fullscreen && !keyboardHeight"
    :glass="glassSurface"
    @dismiss="close" @after-enter="emit('after-enter')" @after-leave="emit('after-leave')"
  >
    <view :id="dialogId" ref="panel" class="mobile-sheet" :style="panelSize" :class="{ 'mobile-sheet--glass-controls': glassControls, 'mobile-sheet--tall': tall || fullscreen, 'mobile-sheet--fullscreen': fullscreen, 'mobile-sheet--compact-title': compactTitle, 'mobile-sheet--keyboard': keyboardHeight, 'mobile-sheet--portal-glass': rootPortal && controlGlass }"
      role="dialog" aria-modal="true" :aria-label="title" :aria-busy="busy || undefined" tabindex="-1"
    >
      <view class="mobile-sheet__header" @touchstart="pull.start" @touchmove="pull.move"
        @touchend="pull.end" @touchcancel="pull.cancel" :class="{ 'mobile-sheet__header--custom': hasHeading(), 'mobile-sheet__header--controls': glassControls && hasToolbar() }">
        <view v-if="hasHeading()" class="mobile-sheet__heading"><slot name="heading" /></view>
        <text v-else class="mobile-sheet__title" role="heading" aria-level="2">{{ title }}</text>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
          class="mobile-action mobile-action--icon mobile-sheet__close"
          role="button" :tabindex="busy ? -1 : 0" :disabled="busy" :aria-label="closeLabel"
          hover-class="mobile-action--pressed"
          @click="close"
        ><MobileIcon name="close" size="20px" color="var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))" aria-hidden="true" /></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          class="mobile-action mobile-action--icon mobile-sheet__close"
          role="button" :tabindex="busy ? -1 : 0" :disabled="busy" :aria-label="closeLabel"
          hover-class="mobile-action--pressed"
          @click="close" @keydown="preventActionKey" @keyup="activateActionKey($event, close)"
        ><MobileIcon name="close" size="20px" color="var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))" aria-hidden="true" /></button>
<!-- #endif -->
      </view>
      <view v-if="hasToolbar()" class="mobile-sheet__toolbar"><slot name="toolbar" /></view>
      <scroll-view :id="bodyId" class="mobile-sheet__body" :class="{ 'mobile-sheet__body--tall': tall || fullscreen }" :style="bodyStyle" :scroll-y="!fullscreen" enhanced :show-scrollbar="false"
        :scroll-into-view="bodyScrollTarget"
        :refresher-enabled="refreshable && !busy" :refresher-triggered="refreshing"
        :refresher-default-style="refreshStyle || 'black'" refresher-background="transparent"
        :lower-threshold="64" @scrolltolower="emit('reach-bottom')"
        @refresherrefresh="emit('refresh')"><slot /></scroll-view>
      <view v-if="hasFooter()" class="mobile-sheet__footer"><slot name="footer" /></view>
      <slot name="overlay" />
    </view>
  </MobileSheetFrame>
  <!-- #endif -->
</template>

<style scoped lang="scss">
@use '../styles/typography.scss';

/* #ifdef APP && VUE3-VAPOR */
.mobile-native-sheet { display: flex; flex-direction: column; position: fixed; left: 0; top: 0; right: 0; bottom: 0; justify-content: flex-end; align-items: center; }
.mobile-native-sheet__scrim { position: absolute; left: 0; top: 0; right: 0; bottom: 0; background-color: rgba(0,0,0,.55); }
.mobile-native-sheet__scrim--motion {
  background-color: rgba(0,0,0,.32);
  transition-property: opacity;
  transition-duration: 200ms;
}
.mobile-native-sheet__surface--moving {
  transition-property: transform;
  transition-duration: 200ms;
  transition-timing-function: ease-in;
}
.mobile-native-sheet__surface--open {
  transition-duration: 300ms;
  transition-timing-function: cubic-bezier(.32,.72,0,1);
}
.mobile-native-sheet__surface { position: relative; width: 100%; }
.mobile-native-sheet__surface--glass { box-shadow: 0 -4px 18px rgba(0,0,0,.1); border-top-color: rgba(255,255,255,.48); border-top-width: 1px; }
/* #endif */

.mobile-sheet {
  --mobile-sheet-surface: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface, #fff)));
  --mobile-sheet-line: var(--mobile-workspace-line, var(--tms-line-subtle, var(--smis-line-subtle)));
  display: flex;
  flex-direction: column;
  min-width: 0;
  --mobile-sheet-bottom: var(--mobile-sheet-safe-bottom, var(--mobile-safe-bottom, env(safe-area-inset-bottom, 0px)));
  max-height: calc(var(--mobile-sheet-viewport-height, 100vh) - var(--mobile-sheet-bottom));
  /* #ifdef H5 */
  max-height: calc(var(--mobile-sheet-viewport-height, 100dvh) - var(--mobile-sheet-bottom));
  /* #endif */
  /* #ifdef MP-WEIXIN */
  // A native portal receives the page scale on its popup surface.
  @include typography.tokens();
  max-height: min(100vh, calc(var(--mobile-sheet-viewport-height, 100vh) - var(--mobile-capsule-top, calc(var(--mobile-safe-top, 0px) + 48px)) - var(--mobile-sheet-bottom)));
  /* #endif */
  background: var(--mobile-sheet-content-fill, var(--mobile-sheet-surface));
}

.mobile-sheet--tall {
  /* #ifndef APP && VUE3-VAPOR */
  height: min(90vh, 800px);
  height: min(90dvh, 800px);
  /* #endif */
  background: var(--mobile-workspace-canvas, var(--tms-surface-soft, var(--smis-surface-soft, #f2f3f6)));
}

/* #ifndef APP && VUE3-VAPOR */
.mobile-sheet--fullscreen {
  height: var(--mobile-sheet-viewport-height, 100vh);
  /* #ifdef H5 */
  height: var(--mobile-sheet-viewport-height, 100dvh);
  /* #endif */
}
/* #endif */
.mobile-sheet__heading { flex: 1; min-width: 0; }
/* #ifdef H5 */
// Anchored option lists already carry the dialog name and support Escape,
// back and outside dismissal. Never move an option between down and up by
// hiding a previously focused header. Full sheets retain the close button.
.mobile-sheet-frame--menu :is(.mobile-sheet:has(.glass-menu__list:not(.glass-menu__list--popover)),.mobile-sheet:has(.mobile-select__option)) .mobile-sheet__header {
  display:none;
}
.mobile-sheet-frame--menu .mobile-sheet:has(.glass-menu__list--popover) .mobile-sheet__header { border-bottom:none; padding-bottom:0; }
/* #endif */
.mobile-sheet__header--custom { position: relative; z-index: 120; }

.mobile-sheet__header, .mobile-sheet__toolbar, .mobile-sheet__footer {
  flex: none;
  padding-left: max(16px, var(--mobile-safe-left, 0px));
  padding-right: max(16px, var(--mobile-safe-right, 0px));
  background: var(--mobile-sheet-content-fill, var(--mobile-sheet-surface));
}

.mobile-sheet__header {
  display: flex;
  flex-direction: row;
  align-items: center;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 12px;
  /* #endif */
  padding-top: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--mobile-sheet-line);
}

.mobile-sheet__title {
  flex: 1;
  min-width: 0;
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong)));
  font-size: var(--mobile-type-title, 1.25rem);
  font-weight: 650;
  line-height: 1.3;
  /* #ifndef APP && VUE3-VAPOR */
  overflow-wrap: anywhere;
  /* #endif */
}

/* #ifndef APP && VUE3-VAPOR */
.mobile-sheet--compact-title .mobile-sheet__title {
  font-size: var(--mobile-type-heading, 16px);
}
.mobile-sheet--compact-title .mobile-sheet__header {
  gap: var(--mobile-space-3, 12px);
  padding-top: var(--mobile-space-2, 8px);
  padding-bottom: var(--mobile-space-2, 8px);
}
/* #endif */

.mobile-sheet__close.mobile-action {
  flex-shrink: 0;
  /* #ifdef APP && VUE3-VAPOR */
  margin-left: 12px;
  /* #endif */
  border-radius: var(--mobile-sheet-close-radius, var(--mobile-glass-radius, 14px));
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted)));
  background: var(--mobile-sheet-close-fill, var(--mobile-workspace-search-surface, var(--tms-surface-soft, var(--smis-surface-soft, #f2f3f6))));
  /* #ifdef H5 */
  box-shadow: var(--mobile-sheet-close-shadow, none);
  &:active:not(.mobile-action--disabled, .mobile-action--busy) {
    box-shadow: var(--mobile-sheet-close-pressed, var(--mobile-sheet-close-shadow, none));
  }
  /* #endif */
}

.mobile-sheet__body { flex: 0 1 auto; min-height: 0; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-sheet__body { overscroll-behavior: contain; }
/* #endif */
/* #ifdef H5 */
// Bound Uni's percentage-height scroll wrapper to the flex item's available space.
.mobile-sheet__body { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
/* #endif */
.mobile-sheet__body.mobile-sheet__body--tall { flex: 1; height: 0; }
.mobile-sheet__toolbar { padding-top: 8px; padding-bottom: 8px; }

.mobile-sheet__footer {
  padding-top: 8px;
  padding-bottom: 10px;
  border-top: 1px solid var(--mobile-sheet-line);
}
/* #ifdef MP-WEIXIN */
.mobile-sheet--keyboard > .mobile-sheet__footer {
  --mobile-comment-composer-display: flex;
  --mobile-comment-details-order: 1;
  --mobile-comment-input-height: 48px;
  --mobile-field-label-display: none;
  flex-shrink: 1;
  min-height: 0;
  overflow-y: auto;
  padding-block: 4px;
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-sheet { background-color: var(--mobile-workspace-surface, #fff); }
.mobile-sheet--tall { background-color: var(--mobile-workspace-canvas, #f2f3f6); }
.mobile-sheet__header, .mobile-sheet__toolbar, .mobile-sheet__footer {
  padding-left: var(--mobile-page-inset-left, 16px);
  padding-right: var(--mobile-page-inset-right, 16px);
  background-color: var(--mobile-workspace-surface, #fff);
}
.mobile-sheet__header, .mobile-sheet__footer { border-color: var(--mobile-workspace-line, #dbe4df); }
.mobile-sheet__title { color: var(--mobile-workspace-ink, #172033); }
.mobile-sheet__title--compact { font-size: var(--mobile-type-heading, 16px); }
.mobile-sheet__header--compact { padding-top: var(--mobile-space-2, 8px); padding-bottom: var(--mobile-space-2, 8px); }
.mobile-sheet__close.mobile-action {
  box-shadow: 0 2px 6px var(--mobile-directory-shadow, transparent);
  min-width: var(--mobile-sheet-close-size, 44px);
  min-height: var(--mobile-sheet-close-size, 44px);
  background-color: var(--mobile-sheet-close-fill, var(--mobile-workspace-search-surface, var(--tms-surface-soft, #f2f3f6)));
}
/* #ifdef APP-HARMONY */
.mobile-sheet__close--controls.mobile-action {
  border-radius: 22px;
  background-color: var(--mobile-workspace-canvas, #f2f2f7);
  box-shadow: 0 2px 6px rgba(28,28,30,.10);
}
/* #endif */
/* #endif */

/* Keep scrolling content opaque; only style the pinned controls. */
/* #ifndef APP && VUE3-VAPOR */
.mobile-sheet--glass-controls {
  .mobile-sheet__header { border-bottom: 0; }
  // Only collapse the gap when a toolbar continues the header.
  .mobile-sheet__header--controls { padding-bottom: 0; }
  .mobile-sheet__header, .mobile-sheet__toolbar, .mobile-sheet__footer {
    padding-left: max(var(--mobile-space-4, 16px), var(--mobile-safe-left, 0px));
    padding-right: max(var(--mobile-space-4, 16px), var(--mobile-safe-right, 0px));
    background: var(--mobile-workspace-surface, var(--mobile-sheet-surface));
  }
  .mobile-sheet__toolbar {
    padding-top: var(--mobile-space-1, 4px);
    padding-bottom: var(--mobile-space-3, 12px);
    border-bottom: var(--mobile-hairline, 1px) solid var(--mobile-sheet-line);
  }
  .mobile-sheet__close.mobile-action {
    border-radius: var(--mobile-pill-radius, 999px);
    background: var(--mobile-workspace-canvas, var(--mobile-sheet-surface));
  }
  /* #ifdef H5 */
  @supports (backdrop-filter: blur(1px)) {
    .mobile-sheet__header, .mobile-sheet__toolbar, .mobile-sheet__footer {
      background-color: var(--mobile-glass-rail, var(--mobile-workspace-surface));
      backdrop-filter: blur(14px) saturate(1.2);
      border-color: var(--mobile-glass-line, var(--mobile-sheet-line));
    }
    .mobile-sheet__close.mobile-action {
      box-shadow: 0 var(--mobile-hairline, 1px) var(--mobile-space-2, 8px) var(--mobile-glass-line, transparent);
    }
  }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
    .mobile-sheet__header, .mobile-sheet__toolbar, .mobile-sheet__footer {
      background-color: var(--mobile-workspace-surface, var(--mobile-sheet-surface));
      backdrop-filter: none;
      border-color: var(--mobile-sheet-line);
    }
    .mobile-sheet__close.mobile-action { box-shadow: none; }
  }
  /* #endif */
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-sheet__header--controls { padding-bottom: 0; border-bottom-width: 0; }
.mobile-sheet__toolbar--controls { padding-top: var(--mobile-space-1, 4px); }
.mobile-sheet__close--controls.mobile-action { border-radius: 22px; }
/* #endif */
/* #ifdef H5 */
@media not ((prefers-reduced-transparency:reduce) or (prefers-contrast:more) or (forced-colors:active)) {
  .mobile-sheet--portal-glass {
    :deep(.mobile-calendar__number--selected) { border-radius:999px; box-shadow:var(--lens-rim); }
    :deep(.mobile-calendar__action.mobile-action), :deep(.mobile-time__button.mobile-action) {
      isolation:isolate; position:relative; overflow:clip; overflow-clip-margin:14px;
      min-height:48px; border-radius:999px; box-shadow:var(--lens-rim);
    }
    :deep(.mobile-calendar__action--cancel.mobile-action), :deep(.mobile-time__button--first.mobile-action) {
      background:var(--lens-panel);
    }
    :deep(.mobile-action[data-glass-paint]) { background:transparent; box-shadow:none; }
  }
}
/* #endif */
</style>
