<script setup lang="ts">
import { useDisplaySettings } from '../../../stores/appearance/display-settings'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileGlassBadge from '../../glass/controls/MobileGlassBadge/index.vue'
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
// #endif
import MobileAssistantMark from '../../assistant/MobileAssistantMark/index.vue'
import { resetRootBack } from '../../../composables/navigation/back/root-back'
// #ifdef APP && VUE3-VAPOR
import MobileAction from '../../actions/MobileAction/index.vue'
import { usePageCovers } from '../../../composables/overlays/overlay-identity'
const covers = usePageCovers()
// #endif
// #ifndef APP && VUE3-VAPOR
import { preventActionKey, activateButtonKey } from '../../../utils/forms/action-keyboard'
// #endif
import { computed, inject } from 'vue'
// #ifndef MP-WEIXIN
import { useLiquidDock } from '../../../composables/glass/dock/use-liquid-dock'
// #endif
// #ifdef H5
import { cancelQueuedTab, switchWebTab, useTabArrival } from '../../../composables/navigation/web-tab-transition'
// #endif
// #ifdef APP && VUE3-VAPOR || MP-WEIXIN
import { rememberNativeTab, tabNavigationFailed } from '../../../composables/layout/native-motion'
// #endif
// #ifdef APP && VUE3-VAPOR
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
import { nativeDockPalette, nativeWorkbenchRailHeight } from '../../../utils/platform/native/native-style-tokens'
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
const viewportWidth = computed(() => parseFloat(nativeInsets.value['--mobile-window-width'] || '0') || uni.getWindowInfo().windowWidth)
const dockDark = computed(() => nativeInsets.value['--mobile-glass-track'] === '#34353b')
const palette = computed(() => nativeDockPalette(nativeInsets.value, dockDark.value))
import { ref } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
const dockPageVisible = ref(true)
// Harmony retains the previous flex measurements when a fixed row gains
// the floating canvas layers while its page is hidden. Replace only the rail.
const railKey = computed(() => {
  // #ifdef APP-HARMONY
  return floating.value ? 'floating' : 'fixed'
  // #endif
  // #ifndef APP-HARMONY
  return 'rail'
  // #endif
})
// #ifdef APP-ANDROID
import { useDockShadow } from '../../../composables/glass/dock/native-dock-shadow'
onPageHide(() => { dockPageVisible.value = false })
onPageShow(() => { dockPageVisible.value = true })
// #endif
// #ifdef APP-HARMONY
import { getCurrentInstance, onBeforeUnmount, onMounted, watch } from 'vue'
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { openTrackCanvas } from '../../../utils/glass/native/native-glass-tracks'
import { paintDockFace, dockProjection } from '../../../utils/glass/dock/native-dock-face'
import { dockSurface, harmonyDock } from '../../../utils/glass/dock/native-harmony-dock'
import { useHarmonyDockRim } from '../../../composables/glass/dock/native-harmony-dock-rim'
// #endif
// #endif
// #ifndef MP-WEIXIN
const barStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const baseHeight = railHeight.value + 4
  if (fixedWorkbench.value && !layered.value) return {
    width: railWidth.value + 'px', height: railHeight.value + 'px',
    backgroundColor: nativeInsets.value['--mobile-workspace-surface'] || '#ffffff',
    borderColor: nativeInsets.value['--mobile-workspace-line'] || '#d5d9e0'
  }
  // #ifdef APP-HARMONY
  if (!floating.value && !fixedWorkbench.value) return { width: '100%', height: (baseHeight - 9) + 'px' }
  // #endif
  if (layered.value) return {
    height: railHeight.value + 'px', width: railWidth.value + 'px',
    // #ifdef APP-ANDROID
    // Vapor skips the filtered subtree when it draws the page into the
    // blur buffer. A separate filtered sibling also samples the dock ink.
    backdropFilter: covers.value > 0 ? 'none' : underlayStyle.value.backdropFilter,
    // #endif
    transform: dock.railTransform.value, '--mobile-workspace-muted': palette.value.muted
  }
  return { ...glassStyle.value, height: `${baseHeight - (floating.value ? 4 : 9)}px` }
  // #endif
  // #ifdef H5
  if (moving.value && fluid === 'travel') return { transform: dock.railTransform.value }
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return {}
  // #endif
})

// #endif
defineOptions({ options: { styleIsolation: 'apply-shared' } })

interface NavItem {
  key: string
  label: string
  icon: string
  /** Optional width for artwork such as a wide brand mark. Regular glyphs use 20px. */
  iconSize?: number
  iconLayers?: readonly string[]
  url?: string
  action?: boolean
  iconOnly?: boolean
  prominent?: boolean
  badge?: string
  accessibilityLabel?: string
}

const props = defineProps<{ active: string; items: readonly NavItem[]; inPlace?: boolean; liquid?: boolean; wideRail?: boolean; assistantColor?: string }>()
const display = useDisplaySettings()
const floating = computed(() => props.liquid && display?.settings.dock !== '固定')
// Workbench H5 leaves 8px above the safe area in both dock modes. Branded
// navigation has its own edge distance and independent icon alignment.
const workbenchRail = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return floating.value && nativeInsets.value['--mobile-workbench-nav-label'] === '1'
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return false
  // #endif
})
// On H5 a fixed workbench still has a centred rail. Only the travelling
// lens is disabled. Keep branded and plain system bars on their own layout.
const fixedWorkbench = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return !!props.liquid && display?.settings.dock === '固定' && nativeInsets.value['--mobile-workbench-nav-label'] === '1'
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return false
  // #endif
})
// #ifdef APP && VUE3-VAPOR
// A transport page can use workbench labels without adopting its 288px cap.
// Resolve both the paint bounds and the touch positions from the same rule.
const wideWorkbenchRail = computed(() => {
  return workbenchRail.value && (props.wideRail || nativeInsets.value['--mobile-transport-rail'] === '1')
})
// #endif
const workbenchPadding = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (fixedWorkbench.value || workbenchRail.value) {
    const vars = nativeInsets.value
    const inset = wideWorkbenchRail.value ? parseFloat(vars['--mobile-rail-inset'] || '12') : 8
    return {
      paddingLeft: Math.max(inset, parseFloat(vars['--mobile-safe-left'] || '0')) + 'px',
      paddingRight: Math.max(inset, parseFloat(vars['--mobile-safe-right'] || '0')) + 'px'
    }
  }
  // #endif
  return undefined
})
const navPadding = computed(() => {
  const sides = workbenchPadding.value
  // #ifdef APP-ANDROID && VUE3-VAPOR
  // Android's fixed overlay can lose the inherited inset in calc(). Bind
  // the final padding, not an additional offset. A page already clipped
  // above the gesture strip reports a zero bottom inset.
  const safe = parseFloat(nativeInsets.value['--mobile-safe-bottom'] || '0')
  const gap = sides ? 8 : floating.value ? 6 : 4
  return { ...sides, paddingBottom: (gap + safe) + 'px' }
  // #endif
  // #ifndef APP-ANDROID && VUE3-VAPOR
  return sides
  // #endif
})
function itemIconSize(item: NavItem) {
  return Math.min(item.iconSize ?? 20, floating.value ? 28 : 20)
}
function artworkStyle(item: NavItem) {
  const size = itemIconSize(item) + 'px'
  return { width: size, height: size }
}
const index = computed(() => props.items.findIndex(item => item.key === props.active))
// #ifndef MP-WEIXIN
const fluid = inject<boolean | 'travel'>('mobile-fluid-motion', false)
const moving = computed(() => fluid && floating.value && index.value >= 0)
const railHeight = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (fixedWorkbench.value || (moving.value && fluid === 'travel')) {
    return nativeWorkbenchRailHeight(nativeInsets.value, fixedWorkbench.value)
  }
  const input = Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16')
  return Math.max(64, 2.5 * input + 24) - 4
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return fluid === 'travel' ? 62 : 60
  // #endif
})
const railWidth = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const vars = nativeInsets.value
  const maxWidth = parseFloat(vars['--mobile-rail-max-width'] || '480')
  if (workbenchPadding.value) {
    const { paddingLeft, paddingRight } = workbenchPadding.value
    const limit = wideWorkbenchRail.value ? maxWidth : 288
    return Math.min(limit, viewportWidth.value - parseFloat(paddingLeft) - parseFloat(paddingRight))
  }
  return Math.min(viewportWidth.value - 2 * parseFloat(vars['--mobile-rail-inset'] || '12'), maxWidth)
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return 360
  // #endif
})
// #ifdef APP && VUE3-VAPOR
// The rail is centred in the usable width. Its hit map and backdrop must
// move by the same amount when a cutout is on only one side.
const railOffset = computed(() => {
  const padding = workbenchPadding.value
  return padding ? (parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight)) / 2 : 0
})
// #endif
const dock = useLiquidDock({
  fluid,
  isAction: i => !!props.items[i]?.action,
  covered: () => {
    // #ifdef APP && VUE3-VAPOR
    if (!dockPageVisible.value) return true
    return covers.value > 0
    // #endif
    // #ifndef APP && VUE3-VAPOR
    return false
    // #endif
  },
  active: () => index.value, key: () => props.active, count: () => props.items.length,
  enabled: () => moving.value, glass: () => display?.settings.glass !== '无',
  // #ifdef APP && VUE3-VAPOR
  dark: () => dockDark.value, palette: () => palette.value, viewport: () => viewportWidth.value,
  railOffset: () => railOffset.value,
  hasLabel: i => !props.items[i]?.iconOnly,
  // #endif
  width: () => railWidth.value, height: () => railHeight.value,
  select: i => { if (props.items[i]) go(props.items[i], true) }
})
const { style: indicator, preview, optical, refracting } = dock
// #ifdef H5
useTabArrival(() => props.active, dock.barId)
// #endif
const traveling = computed(() => fluid === 'travel' && refracting.value)
// #ifdef APP && VUE3-VAPOR
const glassAlpha = computed(() => display?.settings.glass === '极致' ? '99' : 'b3')
const glassStyle = computed(() => {
  if (!moving.value) return {}
  const vars = nativeInsets.value
  const fill = vars['--mobile-workspace-surface'] || '#ffffff'
  const level = display?.settings.glass || '标准'
  return {
    transform: dock.railTransform.value,
    width: railWidth.value + 'px',
    '--mobile-workspace-muted': vars['--mobile-workspace-muted'],
    backgroundColor: level !== '无' && /^#[0-9a-f]{6}$/i.test(fill) ? palette.value.plate ?? fill + glassAlpha.value : fill,
    borderColor: level === '无' ? vars['--mobile-workspace-line'] : palette.value.edge
  }
})
const { raisedStyle, shader, face, canLift } = dock
// #ifdef APP-ANDROID
// While the native lens completely covers the selection, avoid sending
// Vapor a second, invisible transform for every step of the same spring.
const coveredIndicator = { opacity: 0 }
// #endif
const restingStyle = computed(() => {
  // #ifdef APP-ANDROID
  if (shader.value && dock.cover.value === 1) return coveredIndicator
  // #endif
  return dock.restingStyle.value
})
// Keep the padded optical layer out of the clipped material. Android rounds
// the bar's own backdrop and explicitly allows the lifted ink to overflow.
const layered = computed(() => optical.value && (fixedWorkbench.value || (moving.value && fluid === 'travel')))
// H5 workbench-material.slider runs inside the 1px border and 4px padding.
// Move only the highlight. Reusing the drag lens would move the ink as well.
const fixedSelection = computed(() => {
  const count = props.items.length
  if (!fixedWorkbench.value || !layered.value || index.value < 0 || count < 2 || count > 5) return
  const width = (railWidth.value - 10) / count
  return {
    width: width + 'px', height: railHeight.value - 10 + 'px',
    // Match the inset highlight of the H5 slider without enlarging the tab.
    boxSizing: 'border-box' as const, borderStyle: 'solid' as const, borderWidth: '1px',
    borderColor: dockDark.value ? 'rgba(255,255,255,.30)' : 'rgba(255,255,255,.96)',
    transform: 'translateX(' + index.value * width + 'px)',
    transitionProperty: 'transform', transitionDuration: dock.reduced.value ? '0ms' : '220ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)'
  }
})
// Transform the common host once. Re-submitting the blur and shadow with
// every spring update invalidates both native backing layers independently.
const materialFrame = computed(() => ({ width: railWidth.value + 'px', height: railHeight.value + 'px' }))
const underlayStyle = computed(() => ({
  ...materialFrame.value,
  backdropFilter: display?.settings.glass === '极致' && nativeInsets.value['--mobile-workbench-rail'] !== '1'
    ? 'blur(22px)' : 'blur(14px)'
}))
const plateStyle = computed(() => ({
  // #ifdef APP-ANDROID
  // A consumer-supplied shadow still replaces the shared feed material.
  boxShadow: nativeInsets.value['--mobile-glass-shadow'] || (shadowFallback.value ? '0 4px 18px rgba(12,42,35,.12)' : 'none'),
  // #endif
  ...materialFrame.value, backgroundColor: palette.value.plate ?? palette.value.fill + glassAlpha.value, borderColor: palette.value.edge
}))
// An Android outer shadow shows through the centre of a translucent view.
// While the optical renderer is unavailable use the same composited rail
// colour as its back ray, with live projected labels above it.
const fallbackStyle = computed(() => ({
  ...raisedStyle.value, backgroundColor: '#' + palette.value.track.toString(16).padStart(6, '0'),
  borderColor: palette.value.edge
}))
// Reserve transparent space for the raised lens (16px lift, 8px drop).
// The content row still starts 8px from the rail edge and 5px from the top.
const inkFrame = computed(() => moving.value && fluid === 'travel' ? {
  position: 'absolute' as const, left: '-13px', top: '-17px',
  width: railWidth.value + 24 + 'px', height: railHeight.value + 32 + 'px'
} : {})
// #ifdef APP-ANDROID
const shadowId = dock.barId + '-shadow'
const castShadow = computed(() => layered.value && !nativeInsets.value['--mobile-glass-shadow'])
const { style: shadowStyle, fallback: shadowFallback } = useDockShadow(shadowId, dock.barId, castShadow, dockDark, railWidth, railHeight)
const inkRow = computed(() => moving.value && fluid === 'travel' ? {
  ...inkFrame.value,
  padding: '21px 20px', boxSizing: 'border-box' as const
} : {})
// #endif
// #ifdef APP-HARMONY
const rimId = dock.inkId + '-rim'
useHarmonyDockRim(rimId, computed(() => layered.value && dockPageVisible.value), dockDark, railWidth, railHeight)
watch(dockPageVisible, visible => {
  if (visible) dock.reduced.value = bindGlass('', '', false) === 0
}, { immediate: true })
const owner = getCurrentInstance()!
const canvasEnabled = computed(() => layered.value && moving.value)
const spectral = ref(false)
const artId = dock.inkId + '-art', surfaceId = dock.inkId + '-lens'
const optics = harmonyDock(artId, visible => {
  if (visible) dock.reportRefraction?.()
  spectral.value = visible
  shader.value = visible
}, dock.readInputPhase)
const canvasStyle = computed(() => ({ ...inkFrame.value, opacity: shader.value && !spectral.value ? dock.cover.value : 0 }))
const surfaceFrame = computed(() => dockSurface(railWidth.value, railHeight.value, uni.getWindowInfo().pixelRatio || 1))
const surfaceStyle = computed(() => ({ ...surfaceFrame.value, opacity: spectral.value ? dock.cover.value : 0 }))
let context: CanvasRenderingContext2D | undefined
let pending = false, version = 0
let prepareTimer: ReturnType<typeof setTimeout> | undefined
let mounted = false, needsInk = false, attempts = 0
function prepareInk() {
  if (!mounted || !optics || !needsInk || !canLift.value || refracting.value || prepareTimer != null) return
  const ticket = version
  prepareTimer = setTimeout(() => {
    prepareTimer = undefined
    if (ticket !== version || refracting.value) return
    needsInk = false
    openTrackCanvas(surfaceId, owner.proxy, async ctx => {
      if (ticket !== version) return
      if (refracting.value) { needsInk = true; return }
      try {
        if (await optics.prepare(ctx, railWidth.value, railHeight.value, props.items.map(item => !item.iconOnly), palette.value.label)) {
          if (!mounted || ticket !== version || !canLift.value) return
          if (dock.face.value) paintFace()
          else if (!refracting.value) void optics.prime(index.value, props.items.length, palette.value, dockDark.value)
          return
        }
      } catch (error) {
        if (ticket === version && attempts) console.warn('[mobile-core] Dock foreground unavailable', error)
      }
      // Brand art may still be decoding on first layout.
      if (ticket === version && attempts === 0) {
        attempts++
        needsInk = true
        prepareInk()
      }
    })
  }, attempts ? 200 : 70)
}
function detach() {
  version++
  clearTimeout(prepareTimer)
  prepareTimer = undefined
  optics?.clear()
  needsInk = false
  context = undefined
  pending = shader.value = false
}
function paintFace() {
  const lens = dock.face.value
  if (!canvasEnabled.value || !lens) {
    optics?.rest()
    prepareInk()
    shader.value = false
    return
  }
  // During the fade, project the live icon and label on the material.
  // A translucent copy of captured ink would double both contours.
  if (dock.cover.value === 1 && !needsInk) optics?.paint(lens, palette.value, dockDark.value)
  else optics?.rest()
  if (spectral.value) return
  if (context) {
    try {
      shader.value = paintDockFace(context, railWidth.value, railHeight.value, lens, palette.value, dockDark.value)
    } catch (error) {
      context = undefined
      shader.value = false
      pending = true
      console.warn('[mobile-core] Native dock canvas unavailable', error)
    }
  } else if (!pending) {
    const ticket = version
    pending = true
    openTrackCanvas(dock.inkId, owner.proxy, ctx => {
      if (ticket !== version) return
      context = ctx
      pending = false
      paintFace()
    })
  }
}
// A parent can recreate an equivalent palette on a tab render.
const inkPalette = computed(() => JSON.stringify(palette.value))
watch([canLift, canvasEnabled, railWidth, railHeight, inkPalette, workbenchRail,
  () => nativeInsets.value['--mobile-type-nav'], () => nativeInsets.value['--mobile-workspace-accent'],
  () => props.assistantColor, () => JSON.stringify(props.items)], () => {
  detach()
  needsInk = canLift.value && canvasEnabled.value
  attempts = 0
  prepareInk()
}, { immediate: true, flush: 'pre' })
// Selection can change the slot artwork before the spring settles. Discard
// the old ink and any in-flight result, keep the live projected row moving
// and capture the new colours only after the row returns to its resting pose.
watch(() => props.active, () => {
  version++
  clearTimeout(prepareTimer)
  prepareTimer = undefined
  pending = false
  optics?.clear()
  needsInk = canLift.value && canvasEnabled.value
  attempts = 0
  if (dock.face.value) paintFace()
  else prepareInk()
}, { flush: 'pre' })
watch([dock.face, dock.cover, inkPalette, refracting], paintFace, { flush: 'pre' })
onMounted(() => { mounted = true; prepareInk() })
onPageHide(() => { dockPageVisible.value = false; detach() })
onPageShow(() => { dockPageVisible.value = true })
onBeforeUnmount(() => { mounted = false; detach() })
// #endif
// A slot can supply a live brand mark. Keep its own rendering and sample
// each line at its actual offset from the optical centre of the lens.
function projectedInk(i: number, label: boolean) {
  // Match the web label's -.25em offset in the resting row and the lens.
  // Leave icon centres, fixed navigation and touch targets alone.
  const font = parseFloat(nativeInsets.value['--mobile-type-nav'] || '12')
  const shift = label && moving.value && fluid === 'travel' ? -font / 4 : 0
  // #ifdef APP-ANDROID
  // The Android CJK span truncates a fractional physical em. An integral
  // em needs no correction. Move only the ink, including the shader input.
  if (shift) {
    const fraction = parseFloat(nativeInsets.value['--mobile-type-nav-advance'] || '1')
    return { position: 'relative' as const, top: shift + font / 12 * fraction + 'px' }
  }
  // #endif
  // #ifdef APP-HARMONY
  const lens = dock.face.value
  const baseline = label ? { position: 'relative' as const, top: shift + 'px' } : {}
  if (!lens || !shader.value || spectral.value) return { ...baseline, transform: 'scale(1)' }
  const cell = (railWidth.value - 16) / props.items.length
  const x = 8 + (i + .5) * cell - (lens.x + 1)
  // Floating labels and their refracted copies share the bottom inset.
  // The workbench travel action has its own inset for the standalone icon.
  const y = props.items[i].iconOnly
    ? (workbenchRail.value && moving.value && fluid === 'travel' ? .5 : 0)
    : (label ? 15 + shift : -font * .56) - (floating.value ? 1 : 0)
  return { ...baseline, ...dockProjection(lens, x, y, Math.min(cell, lens.h) / 4) }
  // #endif
}
// Legacy controls apply RenderEffect to the whole bar. Keep the capture on
// a separate sibling in that case. Travel filters only its dedicated ink row.
const frostStyle = computed(() => ({
  ...underlayStyle.value, transform: dock.railTransform.value,
  left: ((viewportWidth.value - railWidth.value) / 2 + railOffset.value) + 'px'
}))
// #endif
// #endif
const emit = defineEmits<{ action: [key: string]; navigate: [key: string] }>()

function isPreview(i: number) {
  // #ifdef H5
  return moving.value && preview.value === i
  // #endif
  return false
}

function go(item: NavItem, gesture = false) {
  // #ifndef MP-WEIXIN
  if (!gesture && dock.suppressClick()) return
  // #endif
  resetRootBack()
  // #ifdef H5
  if (item.key === props.active || item.action) cancelQueuedTab(dock.barId)
  // #endif
  // #ifdef APP && VUE3-VAPOR || MP-WEIXIN
  if (item.key === props.active || item.action) rememberNativeTab('', 0)
  // #endif
  if (item.key === props.active) return
  if (item.action) {
    emit('action', item.key)
    return
  }
  if (!props.inPlace && !item.url) return
  const direction = props.items.findIndex(tab => tab.key === item.key) - index.value
  const navigate = () => {
    if (props.inPlace) emit('navigate', item.key)
    else if (item.url) {
      // #ifndef MP-WEIXIN
      dock.remember(item.key)
      // #endif
      uni.reLaunch({
        url: item.url,
        // #ifdef APP && VUE3-VAPOR || MP-WEIXIN
        fail: tabNavigationFailed(item.key)
        // #endif
      })
    }
  }
  // #ifdef H5
  switchWebTab(item.key, direction, display?.settings.motion !== '淡入', navigate, dock.barId, !!props.inPlace)
  // #endif
  // #ifdef APP && VUE3-VAPOR
  rememberNativeTab(item.key, direction, dock.reduced.value, props.active)
  // #endif
  // #ifdef MP-WEIXIN
  rememberNativeTab(item.key, direction, false, props.active)
  // #endif
  // #ifndef H5
  navigate()
  // #endif
}
</script>

<template>
  <view class="bottom-nav" :class="{ 'bottom-nav--liquid': floating, 'bottom-nav--fixed': !!display && !floating, 'bottom-nav--workbench': workbenchRail, 'bottom-nav--workbench-fixed': fixedWorkbench }" :style="navPadding">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="moving && optical && !layered" v-show="!covers" class="bottom-nav__frost" :style="frostStyle" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    <view class="bottom-nav__bar" :class="{ 'bottom-nav__bar--liquid': floating }" role="navigation" aria-label="主导航">
      <view v-if="floating && index >= 0" class="bottom-nav__track" aria-hidden="true">
        <view class="bottom-nav__selection" :style="{width:100/items.length+'%', transform:'translateX('+index*100+'%)'}" />
      </view>
    <!-- #endif -->
    <!-- #ifndef MP-WEIXIN -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <view :id="dock.barId" class="bottom-nav__bar" :class="{ 'bottom-nav__bar--liquid': floating, 'bottom-nav__bar--spring': moving, 'bottom-nav__bar--tab-travel': moving && fluid === 'travel' }"
      @touchstart="dock.touchStart" @touchmove="dock.touchMove" @touchend="dock.touchEnd" @touchcancel="dock.cancel" role="navigation" aria-label="主导航" :style="barStyle">
    <!-- #endif -->
    <!-- #endif -->
      <!-- #ifdef APP && VUE3-VAPOR -->
    <view :key="railKey" :id="dock.barId" class="bottom-nav__bar" :class="{ 'bottom-nav__bar--liquid': floating && !layered, 'bottom-nav__bar--layered': layered, 'bottom-nav__bar--tab-travel': moving && fluid === 'travel', 'bottom-nav__bar--workbench-fixed': fixedWorkbench }"
      @touchstart="dock.touchStart" @touchmove.stop.prevent="dock.touchMove" @touchend="dock.touchEnd" @touchcancel="dock.cancel" role="navigation" aria-label="主导航" :style="barStyle">
      <!-- #ifdef APP-HARMONY -->
      <view v-if="layered" v-show="!covers" class="bottom-nav__underlay" :style="underlayStyle" aria-hidden="true" />
      <!-- #endif -->
      <view v-if="layered" class="bottom-nav__plate" :style="plateStyle" aria-hidden="true" />
      <MobileGlassRim v-else-if="moving && optical" rail />
      <!-- #ifdef APP-HARMONY -->
      <canvas v-if="layered" :id="rimId" type="2d" class="bottom-nav__rim" :style="materialFrame" aria-hidden="true" />
      <!-- #endif -->
      <!-- #ifdef APP-ANDROID -->
      <view v-if="castShadow" :id="shadowId" :flatten="false" class="bottom-nav__shadow" :style="shadowStyle" aria-hidden="true" />
      <!-- #endif -->
      <!-- On H5 only the moving lens covers the foreground. The resting
           selection belongs above the plate and below all icon and label ink. -->
      <view v-if="moving" :id="dock.id" class="bottom-nav__indicator" :style="restingStyle" aria-hidden="true" />
      <view v-if="fixedSelection" class="bottom-nav__indicator bottom-nav__indicator--fixed" :style="fixedSelection" aria-hidden="true" />
      <view v-if="traveling && !shader && face" class="bottom-nav__indicator bottom-nav__indicator--travel" :style="fallbackStyle" aria-hidden="true" />
      <!-- #ifdef APP-ANDROID -->
      <view :id="dock.inkId" class="bottom-nav__ink" :style="inkRow">
      <!-- #endif -->
      <!-- #ifdef APP-HARMONY -->
      <canvas v-if="canvasEnabled" :id="dock.inkId" type="2d" class="bottom-nav__face"
        :style="canvasStyle" aria-hidden="true" />
      <view :id="artId" class="bottom-nav__art-row">
      <!-- #endif -->
      <MobileAction
        v-for="(item, i) in items"
        :key="item.key"
        class="mobile-action bottom-nav__item"
        :class="{
          'bottom-nav__item--active': item.key === props.active,
          'bottom-nav__item--liquid': floating || fixedWorkbench,
          'bottom-nav__item--fixed-active': fixedWorkbench && !fixedSelection && item.key === props.active,
          'bottom-nav__item--liquid-active': !moving && floating && item.key === props.active,
          'bottom-nav__item--action': item.action,
          'bottom-nav__item--prominent': item.prominent
        }"
        :aria-label="item.accessibilityLabel || item.label"
        :aria-current="item.key === props.active ? 'page' : undefined"
        :role="item.action ? 'button' : 'link'"
        tabindex="0"
        :native-hover-class="canLift && !item.action ? 'none' : 'bottom-nav__item--pressed'"
        @click="go(item)"
      >
        <view class="bottom-nav__content" :class="{
          'bottom-nav__content--preview': moving && preview === i,
          'bottom-nav__content--liquid': floating,
          'bottom-nav__content--workbench-fixed': fixedWorkbench && !item.iconOnly,
          'bottom-nav__content--workbench-action': workbenchRail && moving && fluid === 'travel' && item.iconOnly,
          'bottom-nav__content--only': item.iconOnly
        }"
          :style="dock.inkStyle(i)"
        >
          <view class="mobile-icon-box bottom-nav__icon-box" :class="{ 'bottom-nav__icon-box--action': item.action && !item.iconOnly, 'bottom-nav__icon-box--only': item.iconOnly, 'bottom-nav__icon-box--badged': !!item.badge }"
            :style="projectedInk(i, false)" aria-hidden="true">
            <view v-if="item.iconLayers?.length" class="bottom-nav__art" :style="artworkStyle(item)">
              <image v-for="src in item.iconLayers" :key="src" class="bottom-nav__layer" :src="src" mode="aspectFit" />
            </view>
            <slot v-else name="icon" :item="item" :active="item.key === props.active" :size="itemIconSize(item)">
              <MobileAssistantMark v-if="item.icon === 'assistant'" :color="assistantColor" />
              <MobileIcon v-else :name="item.icon" :size="itemIconSize(item)"
                :tone="item.action ? 'on-accent' : item.key === props.active ? 'accent' : 'muted'" />
            </slot>
            <view v-if="item.badge" class="bottom-nav__badge" aria-hidden="true">
              <MobileGlassBadge :label="item.badge" counter />
            </view>
          </view>
          <text v-if="!item.iconOnly" class="bottom-nav__label" :class="{ 'bottom-nav__label--active': item.key === props.active, 'bottom-nav__label--liquid': floating, 'bottom-nav__label--fixed': fixedWorkbench }"
            :style="projectedInk(i, true)">{{ item.label }}</text>
        </view>
      </MobileAction>
      <!-- #ifdef APP-ANDROID -->
      </view>
      <!-- #endif -->
      <!-- #ifdef APP-HARMONY -->
      </view>
      <canvas v-if="canvasEnabled && canLift && optics" :id="surfaceId" type="2d" class="bottom-nav__face"
        :style="surfaceStyle" aria-hidden="true" />
      <!-- #endif -->
    </view>
      <!-- #endif -->
      <!-- #ifndef APP && VUE3-VAPOR -->
      <!-- Keep the styled control in this component's WeChat style scope. -->
      <button
        v-for="(item, i) in items"
        :key="item.key"
        class="mobile-action bottom-nav__item"
        :class="{
          'bottom-nav__item--active': item.key === props.active,
          'bottom-nav__item--action': item.action,
          'bottom-nav__item--prominent': item.prominent
        }"
        :aria-label="item.accessibilityLabel || item.label"
        :aria-current="item.key === props.active ? 'page' : undefined"
        :role="item.action ? 'button' : 'link'"
        tabindex="0"
        hover-class="bottom-nav__item--pressed"
        @click="go(item)"
        @keydown="preventActionKey"
        @keyup="activateButtonKey"
      >
        <view class="bottom-nav__content" :class="{ 'bottom-nav__content--preview': isPreview(i), 'bottom-nav__content--only': item.iconOnly }">
          <view class="mobile-icon-box bottom-nav__icon-box" :class="{ 'bottom-nav__icon-box--action': item.action && !item.iconOnly, 'bottom-nav__icon-box--only': item.iconOnly, 'bottom-nav__icon-box--badged': !!item.badge }" aria-hidden="true">
            <view v-if="item.iconLayers?.length" class="bottom-nav__art" :style="artworkStyle(item)">
              <image v-for="src in item.iconLayers" :key="src" class="bottom-nav__layer" :src="src" mode="aspectFit" />
            </view>
            <template v-else>
              <!-- Render the fallback directly in WXML so the loop keeps its item scope. -->
              <!-- #ifndef MP-WEIXIN -->
              <slot name="icon" :item="item" :active="item.key === props.active" :size="itemIconSize(item)">
              <!-- #endif -->
              <MobileAssistantMark v-if="item.icon === 'assistant'" :color="assistantColor" />
              <MobileIcon v-else :name="item.icon" :size="itemIconSize(item)"
                :tone="item.action ? 'on-accent' : item.key === props.active ? 'accent' : 'muted'" />
              <!-- #ifndef MP-WEIXIN -->
              </slot>
              <!-- #endif -->
            </template>
            <view v-if="item.badge" class="bottom-nav__badge" aria-hidden="true">
              <MobileGlassBadge :label="item.badge" counter />
            </view>
          </view>
          <text v-if="!item.iconOnly" class="bottom-nav__label" :class="{ 'bottom-nav__label--active': item.key === props.active }">{{ item.label }}</text>
        </view>
      </button>
      <!-- #ifdef H5 -->
      <view v-if="moving" :id="dock.id" class="bottom-nav__indicator" :class="{ 'bottom-nav__indicator--travel': traveling }" :style="indicator" aria-hidden="true" />
      <!-- #endif -->
    <!-- #ifndef MP-WEIXIN -->
    </view>
    <!-- #endif -->
      <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    </view>
    <!-- #endif -->
  </view>
</template>

<style scoped lang="scss">
@use '../../../styles/base/spacing';
@use '../../../styles/workbench/workbench-material' as material;

.bottom-nav__art { position: relative; }
.bottom-nav__layer { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
.bottom-nav__icon-box--badged { position: relative; }
.bottom-nav__badge { position: absolute; left: 25px; top: -2px; z-index: 1; pointer-events: none; }

/* #ifndef APP */
.bottom-nav {
  --bottom-nav-accent: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  --bottom-nav-tint: var(--tms-primary-soft, var(--smis-primary-soft));
  --bottom-nav-line: var(--mobile-workspace-line, var(--tms-line-subtle, var(--smis-line-subtle)));

  position: fixed;
  inset: auto 0 0;
  z-index: 20;
  width: 100%;
  max-width: var(--mobile-workspace-max-width, 560px);
  /* #ifdef H5 */
  width: auto;
  inset-inline-end: var(--mobile-overlay-scroll-gap, 0px);
  /* #endif */
  height: var(--mobile-nav-height, calc(64px + var(--mobile-safe-bottom, 0px)));
  margin-inline: auto;
  padding: 4px max(8px, var(--mobile-safe-right, 0px)) calc(4px + var(--mobile-safe-bottom, 0px))
    max(8px, var(--mobile-safe-left, 0px));
  box-sizing: border-box;
  overflow: hidden;
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface)));
  border-top: 1px solid var(--bottom-nav-line);
}

.bottom-nav__bar {
  display: flex;
  width: 100%;
  height: 100%;
  background: transparent;
}

.bottom-nav__item {
  flex: 1 1 0;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  min-width: 0;
  min-height: 44px;
  color: var(--mobile-workspace-muted, #566174);
  font-weight: 600;
  line-height: 1.12;
}

/* #ifdef H5 */
/* At narrow widths, give longer labels a share of the shorter labels' spare
   space before wrapping. Keep text scaling and the whole button hit area. */
@media (max-width: 360px) {
  .bottom-nav__item {
    flex: 1 1 auto;
    min-width: 44px;
    padding-inline: 4px;
    box-sizing: border-box;
  }
}
/* #endif */

.bottom-nav__item--pressed,
.bottom-nav__item:active {
  background: var(--bottom-nav-tint);
  opacity: 1;
}

.bottom-nav__item--active {
  color: var(--bottom-nav-accent);
  font-weight: 700;
}

.bottom-nav__content {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding-top: 5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 3px;
}

.bottom-nav__icon-box {
  flex: none;
  width: 40px;
  height: 28px;
  border-radius: 14px;
}

.bottom-nav__label {
  flex: none;
  max-width: 100%;
  font-size: var(--mobile-type-nav, max(11px, .75rem));
  text-align: center;
  white-space: normal;
  overflow-wrap: anywhere;
}

.bottom-nav__item--prominent:not(.bottom-nav__item--active) .bottom-nav__icon-box {
  box-shadow: inset 0 0 0 1px var(--bottom-nav-line);
}

.bottom-nav__item--action .bottom-nav__icon-box--action {
  color: var(--mobile-workspace-on-accent, #fff);
  background: var(--bottom-nav-accent);
}

.bottom-nav__item:focus-visible {
  outline: 2px solid var(--bottom-nav-accent);
  outline-offset: -2px;
}

@media (hover: hover) {
  .bottom-nav__item:not(.bottom-nav__item--active):not(:active):hover {
    background: rgba(var(--tms-primary-rgb, var(--smis-primary-rgb)), 0.05);
  }
}

/* #endif */

/* #ifdef MP-WEIXIN || APP */
.bottom-nav__bar--liquid {
  box-sizing: border-box;
  width: 100%;
  max-width: var(--mobile-rail-max-width, #{spacing.$rail-width});
  align-items: center;
  border: 1px solid var(--mobile-workspace-line, #d5d9e0);
  border-radius: spacing.$pill;
  @include material.floating-surface(0 2px 6px rgba(0,0,0,.07), var(--mobile-workspace-surface, #fff));
}
/* #endif */
/* #ifdef MP-WEIXIN */
.bottom-nav.bottom-nav--liquid {
  height: calc(#{spacing.$navigation-height} + var(--mobile-safe-bottom, 0px));
  padding: 4px var(--mobile-rail-inset, 8px) calc(8px + var(--mobile-safe-bottom, 0px));
  background: transparent;
  border: 0;
  overflow: visible;
  pointer-events: none;
}
.bottom-nav__bar.bottom-nav__bar--liquid {
  position: relative;
  margin: 0 auto;
  padding: spacing.$control-inset;
  pointer-events: auto;
}
.bottom-nav__bar--liquid .bottom-nav__item { border-radius: spacing.$pill; }
.bottom-nav__track { position:absolute; inset:spacing.$control-inset; pointer-events:none; }
.bottom-nav__selection {
  height:100%; border-radius:spacing.$pill;
  background:var(--mobile-directory-active-fill, var(--mobile-workspace-accent-surface));
  box-shadow:0 1px 4px rgba(0,0,0,.08);
}
@media (prefers-reduced-motion:no-preference) {
  .bottom-nav__selection { transition:transform 320ms cubic-bezier(.2,.8,.2,1); }
}
.bottom-nav__bar--liquid .bottom-nav__content { padding: 0; justify-content: center; }
.bottom-nav__bar--liquid .bottom-nav__label { margin-top: 0; }
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 4px 8px;
  padding-bottom: calc(4px + var(--mobile-safe-bottom, 0px));
  background-color: var(--mobile-workspace-surface, #fff);
  border-top: 1px solid var(--mobile-workspace-line, #d5d9e0);
}
.bottom-nav__bar { display: flex; flex-direction: row; position: relative; }
/* #ifdef APP-ANDROID */
.bottom-nav__shadow { position: absolute; pointer-events: none; }
.bottom-nav__ink { display: flex; flex-direction: row; flex: 1; height: 100%; }
/* #endif */
/* #ifdef APP-HARMONY */
.bottom-nav__rim { position: absolute; left: -1px; top: -1px; pointer-events: none; }
.bottom-nav__face { position: absolute; pointer-events: none; }
.bottom-nav__art-row { display: flex; flex-direction: row; width: 100%; height: 100%; align-items: center; }
/* #endif */
.bottom-nav__indicator {
  position: absolute;
  border-radius: 32px;
  background-color: var(--mobile-dock-selection, rgba(0,0,0,.075));
  pointer-events: none;
}
.bottom-nav__item { flex: 1; height: 100%; min-height: 44px; border-radius: 12px; align-items: center; }
.bottom-nav__content { box-sizing: border-box; width: 100%; height: 100%; padding-top: 5px; align-items: center; justify-content: flex-start; }
.bottom-nav__icon-box { width: 40px; height: 28px; border-radius: 14px; align-items: center; justify-content: center; }
.bottom-nav__label { margin-top: 3px; font-size: var(--mobile-type-nav, 12px); line-height: 1.12; font-weight: 600; color: var(--mobile-workspace-muted, #566174); }
.bottom-nav__label--active { font-weight: 700; color: var(--mobile-workspace-accent, #4f46e5); }
.bottom-nav__icon-box--action { background-color: var(--mobile-workspace-accent, #4f46e5); }
.bottom-nav__item--pressed { opacity: .75; }
.bottom-nav--liquid {
  align-items: center; background-color: transparent; border-top: 0;
  overflow: visible;
  padding-left: var(--mobile-rail-inset, 8px);
  padding-right: var(--mobile-rail-inset, 8px);
  padding-bottom: calc(6px + var(--mobile-safe-bottom, 0px));
}
.bottom-nav__bar--liquid {
  padding: 0 spacing.$control-inset;
  box-shadow: var(--mobile-rail-elevation, 0 2px 6px rgba(0,0,0,.07));
  box-sizing: border-box;
  border-radius: spacing.$pill;
  border: 1px solid var(--mobile-glass-panel-edge, transparent);
}
.bottom-nav__bar--tab-travel {
  padding: 4px 7px;
  align-items: center;
}
.bottom-nav__bar--layered {
  box-sizing: border-box;
  /* #ifdef APP-ANDROID */
  border-radius: spacing.$pill;
  /* #endif */
  overflow: visible;
  border: 1px solid transparent;
}
.bottom-nav__plate, .bottom-nav__underlay {
  position: absolute;
  left: -1px;
  top: -1px;
  pointer-events: none;
  box-sizing: border-box;
  border-radius: spacing.$pill;
}
.bottom-nav__underlay { overflow: hidden; }
.bottom-nav__plate {
  border: 1px solid transparent;
  /* #ifdef APP-HARMONY */
  box-shadow: var(--mobile-glass-shadow, 0 4px 18px rgba(12,42,35,.12));
  /* #endif */
}
.bottom-nav__item--liquid { height: 100%; border-radius: spacing.$pill; }
.bottom-nav__content--liquid { padding: 1px 0 2px; justify-content: center; }
.bottom-nav__label--liquid { margin-top: 1px; }
.bottom-nav--workbench { padding-bottom: calc(8px + var(--mobile-safe-bottom, 0px)); }
.bottom-nav--workbench-fixed {
  align-items: center;
  background-color: transparent;
  border-top: 0;
  overflow: visible;
  padding-bottom: calc(8px + var(--mobile-safe-bottom, 0px));
}
.bottom-nav__bar--workbench-fixed {
  box-sizing: border-box;
  padding: spacing.$control-inset;
  border: 1px solid transparent;
  border-radius: spacing.$pill;
}
.bottom-nav__content--workbench-fixed { justify-content: center; padding: 0 0 2px; }
.bottom-nav__label--fixed { margin-top: 0; }
.bottom-nav__item--fixed-active { background-color: var(--mobile-workspace-accent-surface, #eef5f2); }
.bottom-nav__indicator--fixed {
  background-color: var(--mobile-directory-active-fill, var(--mobile-workspace-accent-surface, #eef5f2));
  box-shadow: 0 0 3px var(--mobile-directory-shadow, rgba(28,28,30,.13));
}
.bottom-nav__item--liquid-active {
  box-shadow: 0 0 3px var(--mobile-directory-shadow, rgba(28,28,30,.13));
  background-color: var(--mobile-directory-active-fill, var(--mobile-workspace-accent-surface, #eef5f2));
}
/* #endif */
/* The baseline adjustment for labelled items would shift a standalone icon. */
.bottom-nav__content--only { padding: 0; justify-content: center; }
/* #ifdef APP && VUE3-VAPOR */
/* H5 travel still applies its 1px top inset to the standalone centre icon. */
.bottom-nav__content--workbench-action { padding-top: 1px; }
/* #endif */
.bottom-nav__icon-box--only { width: 44px; height: 44px; border-radius: 22px; }
/* #ifdef H5 */
.bottom-nav__bar.bottom-nav__bar--spring {
  position: relative;
  isolation: isolate;
  touch-action: pan-y;
  user-select: none;
  overflow: visible;
  gap: 0;
  padding: 4px !important;
  &::before { display: none !important; }
  .bottom-nav__item { flex: 1 1 0; background: transparent !important; box-shadow: none !important; }
}
.bottom-nav__bar.bottom-nav__bar--tab-travel {
  // The reference's 62px track leaves the magnified label clear of the bevel.
  // Uni scales the document rem with screen width, even in landscape.
  // Use the same input type token as the native rail instead.
  box-sizing: border-box; height: spacing.$travel-rail-height;
  padding: 4px 7px !important; align-self: center;
}
.bottom-nav__bar--tab-travel .bottom-nav__content:not(.bottom-nav__content--only) {
  justify-content: center;
  padding: 1px 0 2px;
  gap: 1px;
}
/* Keep all short labels inside the lens, including in its foreground snapshot. */
.bottom-nav__bar--tab-travel .bottom-nav__label {
  position: relative;
  top: -.25em;
}
.bottom-nav__indicator {
  position: absolute;
  pointer-events: none;
  // GlassTabBar puts the resting fill behind the label, artwork and unread
  // count. Only the moving canvas should draw over the actual controls.
  z-index: -1;
  border-radius: 999px;
  // GlassTabBar has a neutral resting pill; only the active ink carries the brand.
  background: rgb(0 0 0 / 7.5%);
  box-shadow: none;
}
.mobile-appearance-dark .bottom-nav__indicator { background: rgb(0 0 0 / 34%); }
.bottom-nav__indicator--travel {
  // Release the magnified raster when the spring settles. Retaining that
  // layer can change the antialiasing of the same resting pill on return.
  will-change: transform;
  background-image: linear-gradient(155deg, rgba(255,255,255,.36), transparent 36%, transparent 69%, rgba(255,255,255,.2));
  box-shadow: inset 0 0 0 1px var(--glass-light, rgba(255,255,255,.75)),
    inset 1px 2px 3px rgba(255,255,255,.45), inset -1px -2px 3px var(--glass-shade, rgba(0,0,0,.12)),
    0 3px 8px var(--glass-shade, rgba(0,0,0,.12));
}
@media (prefers-reduced-motion: no-preference) {
  // Only the optical layer magnifies the ink. The DOM hit target and its label stay still.
  .bottom-nav__bar:not([data-glass-host='dock']) .bottom-nav__content--preview { transform: scale(1.06); }
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.bottom-nav__indicator--travel {
  border: 1px solid transparent;
}
.bottom-nav__frost {
  position: absolute;
  top: 4px;
  border-radius: 999px;
  overflow: hidden;
  pointer-events: none;
}
.bottom-nav__content--preview { transform: scale(1.06); }
/* #endif */
</style>
