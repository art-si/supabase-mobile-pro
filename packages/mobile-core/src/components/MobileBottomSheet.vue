<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
import { createFrameScheduler } from '../frame-scheduler'
import { bindGlass } from '../glass-binding'
import { createSelectMotion, createMenuStretch, popupGap } from '../glass-select-motion'
// #ifdef APP-HARMONY
import { nativePreferenceSheetMaterial } from '../native-preference-sheet'
import MobileGlassRim from './MobileGlassRim.vue'
import { getCurrentInstance } from 'vue'
import { openTrackCanvas } from '../native-glass-tracks'
import { bridgeHeight, bridgeTop, paintSelectBridge } from '../native-select-bridge'
// #endif
import type { PreferenceSheetMaterial } from '../native-preference-sheet'
import { useNativeOverlayPresentation } from '../overlay-identity'
import { onBackPress } from '@dcloudio/uni-app'
// #endif

import { computed, inject, nextTick, provide, ref, useSlots, watch } from 'vue'
import { sheetVisibilityKey } from '../overlay-identity'
import MobileIcon from './MobileIcon.vue'
import MobileSheetFrame from './MobileSheetFrame.vue'
import { activateActionKey, preventActionKey } from '../action-keyboard'
import { fittedSheetStop, useSheetStops } from '../sheet-stops'
import { useSheetPull } from '../sheet-pull'
import { useControlGlass } from '../display-settings'
import { useOverlayFocus } from '../overlay-focus'
// #ifdef H5
import { registerDrawerSurface, revealSheetItem } from '../overlay-focus'
// #endif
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
  anchorTouch?: { x: number; y: number }
  dialogId?: string
  rootPortal?: boolean
  /** Already mounted in MobileWorkspace's overlay slot, outside the scroll tree. */
  nativeHosted?: boolean
  compactTitle?: boolean
  /** The heading slot already provides its own dismiss and confirm actions. */
  headerActions?: boolean
  anchored?: boolean
  picker?: boolean
  opening?: 'stretch'|'morph'|'grow'
  resizable?: boolean
  snapPoints?: number[]
  snap?: number
  initialSnap?: number
  /** Desired opening height in px, including heading and footer but excluding the safe area. */
  fitHeight?: number
  material?: 'solid' | 'glass'
  /** An opaque theme-matched preference surface on Harmony Vapor. */
  surfaceVariant?: 'preferences'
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
const emit = defineEmits<{ 'menu-frame': [value: { reveal: number; out: number; trigger: string } | undefined]; 'update:snap': [value: number]; 'after-enter': []; 'after-leave': []; refresh: []; 'reach-bottom': [] }>()
const slots = useSlots()
// Probe slot presence in JS; expose only a boolean to the native render condition.
function hasHeading() { return Boolean(slots.heading) }
// A stable named slot keeps Vapor from dropping content on the first open.
function hasToolbar() { return !props.hideToolbar && Boolean(slots.toolbar) }
function hasFooter() { return !props.hideFooter && Boolean(slots.footer) }
const bottomDrawer = computed(() => !props.anchored && !props.fullscreen)
const panel = ref<HTMLElement | { $el?: unknown }>()
const systemInsets = inject(systemInsetsKey, useSystemInsets, true)
const parentSheet = inject(sheetVisibilityKey, undefined)
provide(sheetVisibilityKey, visible)
// #ifdef APP && VUE3-VAPOR
const { host: nativeOverlayHost, presented: nativePresented, zIndex: nativeZIndex, isTop: nativeIsTop } = useNativeOverlayPresentation(() => visible.value, () => props.zIndex, () => bottomDrawer.value ? 340 : 240)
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
const portalAppearance = ref('')
// #ifdef H5
import { mountGlassControls } from '../web-glass-provider'
function focusDrawerTarget(frame: HTMLElement) {
  if (!visible.value || !props.initialFocus) return
  const active = document.activeElement
  // Opening may settle after a user has already tabbed or tapped a field.
  if (active && frame.contains(active) && !active.matches('.glass-sheet-handle')) return
  const selector = props.initialFocus === '.mobile-sheet__close' ? '.glass-sheet-close' : props.initialFocus
  const item = frame.querySelector<HTMLElement>(selector)
  item?.focus({ preventScroll: true })
  if (item) revealSheetItem(item)
}
function drawerComplete(open: boolean) {
  if (open) {
    const host = panel.value instanceof HTMLElement ? panel.value : panel.value?.$el
    if (host instanceof HTMLElement) focusDrawerTarget(host.closest<HTMLElement>('.glass-sheet-frame') ?? host)
    emit('after-enter')
  } else emit('after-leave')
}
const themeOrigin=ref<HTMLElement | { $el?: unknown }>()
// Body portals no longer inherit the opener's page-level theme. Copy only the
// presentation roles used by the sheet; never change the global document theme.
const portalThemeRoles = [
  '--glass-option-highlight', '--lens-rim', '--lens-panel', '--lens-panel-line', '--lens-panel-shadow',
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
  if (!open || (!portal && !vueDrawer.value) || typeof document === 'undefined') return
  const sync = () => {
    const scope = origin instanceof HTMLElement ? origin : origin?.$el
    const source = (trigger && document.getElementById(trigger)) || scope
    if (!(source instanceof HTMLElement)) { inheritedTheme.value = ''; portalAppearance.value = ''; return }
    const style = getComputedStyle(source)
    const owner = source.closest('.mobile-appearance-dark, .mobile-appearance-light')
    const dark = owner ? owner.classList.contains('mobile-appearance-dark') : style.colorScheme === 'dark'
    portalAppearance.value = dark ? 'mobile-appearance-dark' : 'mobile-appearance-light'
    const roles = portalThemeRoles.flatMap(role => {
      const value = style.getPropertyValue(role).trim()
      return value && !/[;{}<>\r\n]/.test(value) && !/url\s*\(/i.test(value) ? [role + ':' + value + ';'] : []
    })
    if (style.colorScheme === 'dark' || style.colorScheme === 'light') {
      roles.push('color-scheme:' + style.colorScheme + ';')
      roles.push('--mobile-sheet-tint:' + (style.colorScheme === 'dark' ? '#161821' : '#ffffff') + ';')
    }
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
const glassDrawer = computed(() => !!(controlGlass.value && bottomDrawer.value
  && props.material !== 'solid'))
const fittedStop = ref(0)
const drawerPoints = computed(() => {
  if (props.snapPoints) return props.snapPoints
  if (fittedStop.value) {
    // A single-action menu already opens at its shortest usable height.
    return fittedStop.value < .45 ? [fittedStop.value, .6, .9] : [.4, fittedStop.value, .9]
  }
  return props.resizable ? [.3, .6, .9] : props.picker ? [.32, .6, .75, .9] : [.32, .6, .9]
})
function openingStop() {
  // Measure only when opening. Never change the stop under a dragging finger
  // or after changing the displayed month. Explicit stops belong to the caller.
  if (visible.value && props.fitHeight && !props.snapPoints) {
    const info = uni.getWindowInfo()
    const bottom = Number.parseFloat(systemInsets.value['--mobile-safe-bottom']) || info.safeAreaInsets?.bottom || 0
    fittedStop.value = fittedSheetStop(info.windowHeight, props.fitHeight + bottom)
    return fittedStop.value
  }
  fittedStop.value = 0
  const initial = props.initialSnap ?? (props.tall ? .9 : props.picker && !props.resizable ? .75 : props.compactTitle && !props.resizable ? .32 : .6)
  // #ifdef H5
  if (props.picker && window.innerHeight <= 700) {
    // On short screens the toolbar and pinned actions can use the entire 75% stop.
    const min = window.innerHeight <= 480 && hasToolbar() && hasFooter() ? .9 : .75
    return drawerPoints.value.find(n => n >= Math.max(min, initial)) ?? initial
  }
  // #endif
  return initial
}
const stops = useSheetStops(() => visible.value, () => drawerPoints.value, () => props.snap,
  value => emit('update:snap', value), close, openingStop, () => fluid)
const { points: sheetPoints, selected: sheetSnap } = stops
const refitting = ref(false)
watch(visible, open => { if (open) refitting.value = false })
// An extra row (e.g. web map providers) may appear after opening.
// Resize only at the content stop, preserving a user's drag or explicit snap.
watch(() => props.fitHeight, (height, previous) => {
  if (!visible.value || !height || !previous || props.snapPoints || props.snap != null) return
  if (sheetSnap.value !== fittedStop.value || stops.drag.value) return
  refitting.value = true
  stops.select(openingStop())
})
const vueDrawer = ref(false)
// #ifdef H5
import { defineAsyncComponent, shallowRef } from 'vue'
// GlassSheet treats an initially open drawer as already resting at its snap.
// Mount it closed, then let the kit run its own bottom-up spring. The instance
// ref also resets on remount, and a cancelled lazy load cannot reopen a sheet.
const drawerInstance = shallowRef<unknown>()
const VueDrawer = defineAsyncComponent({
  loader: () => import('../web-glass-vue').then(module => module.GlassSheet),
  onError(_error, _retry, fail) {
    vueDrawer.value = false
    fail()
  },
})
// Choose one owner for focus and scrolling for the entire open/close cycle.
// Keep anchored menus and full-screen flows on their own interaction model.
const drawerStyle = computed(() => inheritedTheme.value + '--sheet-keyboard:' + (bounds.value?.bottom || 0) + 'px;')
const viewportSnap = computed(() => {
  return bounds.value ? sheetPoints.value[sheetPoints.value.length - 1] : sheetSnap.value
})
// Vapor H5 cannot mount the Vue kit's teleported drawer reliably: the trigger
// opens but no panel is rendered. Keep the same glass and motion preferences
// and use MobileSheetFrame, which owns focus, drag and dismissal on this target.
// #ifndef VUE3-VAPOR
watch(visible, open => {
  if (!open) return
  vueDrawer.value = glassDrawer.value &&
    !matchMedia('(prefers-reduced-motion:reduce),(prefers-reduced-transparency:reduce),(forced-colors:active)').matches
}, { immediate: true, flush: 'sync' })
// #endif
// #endif
// #ifdef H5
// The footer is a sibling of the viewport. Scope the entire frame until
// unmount so its exit animation cannot melt into the underlying page.
watch(panel, (host, _, cleanup) => {
  const el = host instanceof HTMLElement ? host : host?.$el
  const frame = el instanceof HTMLElement ? el.closest<HTMLElement>('.glass-sheet-frame') : null
  if (!vueDrawer.value || !frame) return
  const unregister = registerDrawerSurface(frame, visible)
  // Some uni-app H5 runtimes keep only the last watcher cleanup. Dispose both
  // together so a detached picker cannot block focus restoration in later dialogs.
  cleanup(() => {
    frame.removeEventListener('focusin', onFirstFocus)
    unregister()
  })
  if (!props.initialFocus) return
  // The kit initially focuses the handle, before the spring comes to rest.
  // Redirect only that first focus, so the handle is still keyboard accessible.
  function onFirstFocus() {
    if (!frame) return
    if (frame.isConnected && frame.contains(document.activeElement) && document.activeElement?.matches('.glass-sheet-handle')) {
      void nextTick(() => focusDrawerTarget(frame))
    }
  }
  if (frame.contains(document.activeElement)) onFirstFocus()
  else frame.addEventListener('focusin', onFirstFocus, { once: true })
}, { flush: 'post' })
watch([visible, panel, controlGlass, () => props.rootPortal], ([open, host, enabled, portal], _, cleanup) => {
  if (!open || !enabled || (!portal && !vueDrawer.value)) return
  const el = host instanceof HTMLElement ? host : host?.$el
  if (!(el instanceof HTMLElement) || el.closest('.mobile-workspace')) return
  const scope = el.closest<HTMLElement>('.mobile-sheet--vue') ?? el
  cleanup(mountGlassControls(scope))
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
// #ifdef APP-HARMONY
const equalColumnGap = inject<() => number | undefined>('mobile-equal-column-gap', () => undefined)
// #endif
// Short select menus follow the trigger when the host can measure it.
// Keep the sheet when the keyboard, safe areas or text size leave too little room.
const nativeAnchor = computed(() => {
  // #ifdef APP-HARMONY
  if (nativeVisible.value && props.anchored && props.triggerId && props.bodyHeight &&
      !props.keyboardHeight && controlGlass.value && !props.fullscreen && !props.tall) {
    const host = uni as unknown as { getElementById?: (id: string) => {
      getBoundingClientRect: () => { left: number; top: number; width: number; height: number }
    } | null }
    const rect = host.getElementById?.(props.triggerId)?.getBoundingClientRect()
    if (!rect || !Number.isFinite(rect.top) || !Number.isFinite(rect.left) || rect.width < 44 || !rect.height) return null
    const token = (key: string) => Number.parseFloat(systemInsets.value[key]) || 0
    const screen = uni.getWindowInfo()
    const width = token('--mobile-window-width') || screen.windowWidth
    const height = token('--mobile-window-height') || screen.windowHeight
    const min = Math.max(48, token('--mobile-safe-top') + 8)
    const max = height - Math.max(24, token('--mobile-safe-bottom') + 8)
    const size = props.bodyHeight + 4
    // Use measured geometry unless the trigger itself misses the tap.
    // In equal columns, pressing the caret must not shift the menu sideways.
    const tap = props.anchorTouch
    let x = rect.left, y = rect.top
    if (tap) {
      if (tap.x < x - 2 || tap.x > x + rect.width + 2 || tap.y < y - 2 || tap.y > y + rect.height + 2) {
        const gap = equalColumnGap()
        const split = gap !== undefined && rect.width * 2 + gap <= width
        const column = tap.x > width / 2 ? (width + (gap || 0)) / 2 : (width - (gap || 0)) / 2 - rect.width
        x = split && tap.x >= column && tap.x <= column + rect.width ? column : tap.x - rect.width / 2
        y = tap.y - rect.height / 3
      }
    }
    const below = y + rect.height + popupGap
    const top = below + size <= max ? below : y - size - popupGap
    if (top >= min && top + size <= max && rect.width <= width - 24) {
      return { top, above: top < y, size, triggerHeight: rect.height, left: Math.max(12, Math.min(x, width - 12 - rect.width)), width: rect.width }
    }
  }
  // #endif
  return null
})
// Keep the frame local to the menu. Do not remeasure the trigger or animate
// scroll offsets while a finger is selecting a row.
const menuTransform = ref('')
let menuMotion: ReturnType<typeof createSelectMotion> | undefined
// #ifdef APP-HARMONY
const sheetOwner = getCurrentInstance()!
const bridgeId = 'select-bridge-' + sheetOwner.uid
const bridgeStyle = computed(() => {
  const m = nativeAnchor.value
  if (!m || props.opening !== 'stretch' || !fluid) return
  return {
    top: bridgeTop(m.top, m.size, m.above, popupGap) + 'px', left: (m.left - 4) + 'px',
    width: (m.width + 8) + 'px', height: bridgeHeight + 'px'
  }
})
// #endif
function animateMenu(open: boolean, menu: {width:number; triggerHeight:number; size:number; above:boolean}, finish: () => void) {
  const {width, triggerHeight, size, above} = menu
  const stretch = createMenuStretch(width, triggerHeight, size, above)
  // #ifdef APP-HARMONY
  let active = true
  let canvas: CanvasRenderingContext2D | undefined
  const surface = systemInsets.value['--mobile-workspace-surface']
  const fill = surface && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(surface) ? surface
    : systemInsets.value['--mobile-glass-track'] === '#34353b' ? '#202124' : '#ffffff'
  void nextTick(() => {
    if (active) openTrackCanvas(bridgeId, sheetOwner.proxy, ctx => { if (active) canvas = ctx })
  })
  // #endif
  if (!menuMotion) menuMotion = createSelectMotion()
  const motion = menuMotion
  let last = Date.now()
  const frames = createFrameScheduler(draw)
  function draw() {
    const now = Date.now()
    const state = motion.step(open, Math.max(0, (now - last) / 1000))
    last = now
    const shape = stretch(state.time)
    // #ifdef APP-HARMONY
    if (canvas) {
      try { paintSelectBridge(canvas, shape, fill) } catch { canvas = undefined }
    }
    // #endif
    menuTransform.value = 'transform:translateY(' + shape.offset.toFixed(2) + 'px) scaleX(' +
      shape.scaleX.toFixed(4) + ') scaleY(' + shape.scaleY.toFixed(4) + ');border-radius:' +
      Math.min(size / 2, shape.radius / Math.max(shape.scaleY, .001)).toFixed(1) + 'px;opacity:' +
      Math.min(1, shape.p * 10).toFixed(3) + ';'
    emit('menu-frame', { reveal: shape.reveal, out: state.out, trigger: shape.trigger })
    if (!state.done) return frames.schedule()
    if (!open) menuMotion = undefined
    finish()
    menuTransform.value = ''
    emit('menu-frame', undefined)
  }
  draw()
  return () => {
    frames.cancel()
    // #ifdef APP-HARMONY
    active = false
    canvas = undefined
    // #endif
  }
}
const nativePreferenceMaterial = computed<PreferenceSheetMaterial | undefined>(() => {
  // #ifdef APP-HARMONY
  return nativePreferenceSheetMaterial(
    props, props.material !== 'solid' && controlGlass.value && (glassSurface.value || glassDrawer.value),
    systemInsets.value,
  )
  // #endif
  // #ifndef APP-HARMONY
  return undefined
  // #endif
})
const nativePreferenceContentStyle = computed(() => nativePreferenceMaterial.value?.surface
  ? { backgroundColor: 'transparent' } : undefined)
const nativePreferenceCloseStyle = computed(() => nativePreferenceMaterial.value?.plainClose
  ? { backgroundColor: nativePreferenceMaterial.value.plainClose, borderRadius: '22px' } : undefined)
const nativeShade = computed(() => nativeAnchor.value ? { opacity: 0 } : fluid
  ? { opacity: nativeRaised.value ? 1 : 0, ...pullShade.value }
  : {})
// #endif
const popupStyle = computed(() => {
  const insets = props.rootPortal ? Object.entries(systemInsets.value).map(([key, val]) => `${key}:${val};`).join('') : ''
  const fit = bounds.value
  const viewport = fit ? `bottom:${fit.bottom}px;--mobile-sheet-viewport-height:${fit.height}px;--mobile-sheet-safe-bottom:0px;` : ''
  // #ifdef APP && VUE3-VAPOR
  const bottom = fit ? '0px' : systemInsets.value['--mobile-safe-bottom'] || '0px'
  const menu = nativeAnchor.value
  if (menu) {
    return 'position:absolute;top:' + menu.top + 'px;left:' + menu.left + 'px;width:' + menu.width +
      'px;overflow:hidden;border-radius:24px;background-color:var(--mobile-workspace-surface,#fff);' + insets + menuTransform.value
  }
  const radius = props.fullscreen ? 'border-radius:0;' : 'border-top-left-radius:32px;border-top-right-radius:32px;'
  const fill = nativePreferenceMaterial.value?.surface || 'var(--mobile-workspace-surface,#fff)'
  return 'width:100%;max-width:560px;overflow:hidden;' + radius
    + `padding-bottom:${bottom};background-color:${fill};${insets}${viewport}`
    + (fluid ? pull.transform.value || (nativeRaised.value ? 'transform:translateY(0px);' : 'transform:translateY(100%);') : '')
  // #endif
  // Style the actual clipped frame, not a descendant inside the body portal.
  const popupRadius = props.fullscreen ? 'border-radius:0;' : glassDrawer.value ? 'border-radius:32px 32px 0 0;' : 'border-radius:var(--mobile-sheet-radius,24px) var(--mobile-sheet-radius,24px) 0 0;'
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
    if ((props.resizable || glassDrawer.value) && !props.keyboardHeight) return { maxHeight, height: Math.min(available, height * (stops.drag.value || sheetSnap.value)) + 'px' }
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
    const mounting = open && !nativeMounted.value
    if (mounting) nativeMounted.value = true
    const menu = nativeAnchor.value
    if (menu && props.opening === 'stretch' && bindGlass('', '', false) !== 0) {
      nativeRaised.value = open
      cleanup(animateMenu(open, menu, () => {
        if (open) emit('after-enter')
        else {
          nativeMounted.value = false
          emit('after-leave')
        }
      }))
      return
    }
    menuMotion = undefined
    menuTransform.value = ''
    emit('menu-frame', undefined)
    let start: ReturnType<typeof setTimeout> | undefined
    // Only a newly mounted surface needs a committed offscreen frame.
    // A closing surface can reverse from its current position immediately.
    const delay = mounting ? 32 : 0
    if (mounting) start = setTimeout(() => { nativeRaised.value = true }, delay)
    else nativeRaised.value = open
    const end = setTimeout(() => {
      if (open) emit('after-enter')
      else {
        nativeMounted.value = false
        emit('after-leave')
      }
    }, delay + (bottomDrawer.value ? (open ? 420 : 340) : (open ? 300 : 200)))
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
useOverlayFocus(computed(() => visible.value && !vueDrawer.value), {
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
  <view v-if="rootPortal || vueDrawer" ref="themeOrigin" aria-hidden="true" style="display:none" />
  <!-- #endif -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  <!-- Keep a hosted fixed root attached when Android restores this page.
       Only its contents need to be rebuilt for a new discussion. -->
  <Teleport v-if="nativeHosted || nativeVisible" :to="nativeOverlayHost?.selector || ''" :disabled="nativeHosted || !nativeOverlayHost">
  <view v-show="nativeVisible" class="mobile-native-sheet" :style="{ zIndex: nativeZIndex }">
    <view class="mobile-native-sheet__scrim" :style="nativeShade"
      :class="{ 'mobile-native-sheet__scrim--motion': fluid }" aria-hidden="true" @click="close" @touchmove.stop.prevent />
    <view v-if="nativeVisible" class="mobile-native-sheet__surface" :style="popupStyle"
      :class="{ 'mobile-native-sheet__surface--moving': fluid && !nativeAnchor, 'mobile-native-sheet__surface--drawer-in': fluid && bottomDrawer && nativeRaised, 'mobile-native-sheet__surface--drawer-out': fluid && bottomDrawer && !nativeRaised, 'mobile-native-sheet__surface--menu': !!nativeAnchor, 'mobile-native-sheet__surface--open': fluid && nativeRaised && !nativeAnchor, 'mobile-native-sheet__surface--glass': !nativeAnchor && controlGlass && (glassSurface || glassDrawer) }">
    <view :id="dialogId" ref="panel" class="mobile-sheet" :style="[panelSize, nativePreferenceContentStyle]" :class="{ 'mobile-sheet--glass-controls': glassControls, 'mobile-sheet--tall': tall || fullscreen, 'mobile-sheet--fullscreen': fullscreen, 'mobile-sheet--compact-title': compactTitle }"
      role="dialog" aria-modal="true" :aria-label="title" :aria-busy="busy || undefined" tabindex="-1"
    >
      <view v-if="(resizable || glassDrawer) && !fullscreen && !keyboardHeight && !busy && sheetPoints.length > 1"
        class="mobile-sheet__grip" role="button" aria-label="调整抽屉高度" @touchstart="stops.begin"
        @touchmove.stop.prevent="stops.move" @touchend="stops.finish" @touchcancel="stops.cancel">
        <view class="mobile-sheet__grip-line" />
      </view>
      <view v-if="!nativeAnchor" class="mobile-sheet__header" :style="nativePreferenceContentStyle" @touchstart="pull.start" @touchmove="pull.move"
        @touchend="pull.end" @touchcancel="pull.cancel" :class="{ 'mobile-sheet__header--custom': hasHeading(), 'mobile-sheet__header--controls': glassControls && hasToolbar(), 'mobile-sheet__header--compact': compactTitle }">
        <view v-if="hasHeading()" class="mobile-sheet__heading"><slot name="heading" /></view>
        <text v-else class="mobile-sheet__title" :class="{ 'mobile-sheet__title--compact': compactTitle }" role="heading" aria-level="2">{{ title }}</text>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction v-if="!headerActions"
          class="mobile-action mobile-action--icon mobile-sheet__close" :class="{ 'mobile-sheet__close--controls': glassControls || (controlGlass && (glassSurface || glassDrawer)) }"
          :style="nativePreferenceCloseStyle"
          role="button" :tabindex="busy ? -1 : 0" :disabled="busy" :aria-label="closeLabel"
          hover-class="mobile-action--pressed"
          @click="close"
        ><MobileIcon name="close" size="20px" color="var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))" aria-hidden="true" /></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button v-if="!headerActions"
          class="mobile-action mobile-action--icon mobile-sheet__close" :class="{ 'mobile-sheet__close--controls': glassControls }"
          role="button" :tabindex="busy ? -1 : 0" :disabled="busy" :aria-label="closeLabel"
          hover-class="mobile-action--pressed"
          @click="close" @keydown="preventActionKey" @keyup="activateActionKey($event, close)"
        ><MobileIcon name="close" size="20px" color="var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))" aria-hidden="true" /></button>
<!-- #endif -->
      </view>
      <view v-if="hasToolbar()" class="mobile-sheet__toolbar" :style="nativePreferenceContentStyle" :class="{ 'mobile-sheet__toolbar--controls': glassControls }"><slot name="toolbar" /></view>
      <scroll-view :id="bodyId" class="mobile-sheet__body" :class="{ 'mobile-sheet__body--tall': resizable || glassDrawer || tall || fullscreen }" :style="bodyStyle" :scroll-y="!fullscreen" enhanced :show-scrollbar="false"
        :scroll-into-view="bodyScrollTarget"
        :refresher-enabled="refreshable && !busy" :refresher-triggered="refreshing"
        :refresher-default-style="refreshStyle || 'black'" refresher-background="transparent"
        :lower-threshold="64" @scrolltolower="emit('reach-bottom')"
        @refresherrefresh="emit('refresh')"><slot /></scroll-view>
      <view v-if="hasFooter()" class="mobile-sheet__footer" :style="nativePreferenceContentStyle"><slot name="footer" /></view>
      <slot name="overlay" />
    </view>
    <!-- #ifdef APP-HARMONY -->
    <MobileGlassRim v-if="nativeAnchor" panel menu />
    <MobileGlassRim v-else-if="controlGlass && (glassSurface || glassDrawer)" sheet />
    <!-- #endif -->
    </view>
    <!-- #ifdef APP-HARMONY -->
    <canvas v-if="bridgeStyle" :id="bridgeId" type="2d" class="mobile-native-sheet__bridge" :style="bridgeStyle" aria-hidden="true" />
    <!-- #endif -->
  </view>
  </Teleport>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <!-- #ifdef H5 -->
  <teleport v-if="vueDrawer" to="body" :disabled="!rootPortal">
  <VueDrawer ref="drawerInstance" :model-value="!!drawerInstance && visible" @update:model-value="visible = $event"
    :id="dialogId" :title="title" :close-label="closeLabel"
    class="mobile-sheet mobile-sheet--vue mobile-sheet--portal-glass"
    :class="[portalAppearance, { 'mobile-sheet--glass-controls': glassControls, 'mobile-sheet--custom': hasHeading(), 'mobile-sheet--actions': headerActions, 'mobile-sheet--refit': refitting }]"
    :snap="viewportSnap" :snap-points="sheetPoints" handle-label="调整抽屉高度"
    :style="drawerStyle" :dismissible="!busy" :show-close="!busy && !headerActions" :draggable="!busy"
    @update:snap="stops.select" @open-change-complete="drawerComplete">
    <view ref="panel" class="mobile-sheet__viewport">
      <view v-if="hasHeading()" class="mobile-sheet__heading"><slot name="heading" /></view>
      <view v-if="hasToolbar()" class="mobile-sheet__toolbar"><slot name="toolbar" /></view>
      <scroll-view :id="bodyId" class="mobile-sheet__body mobile-sheet__body--tall" scroll-y enhanced :show-scrollbar="false"
        :scroll-into-view="bodyScrollTarget" :refresher-enabled="refreshable && !busy" :refresher-triggered="refreshing"
        :refresher-default-style="refreshStyle || 'black'" refresher-background="transparent"
        :lower-threshold="64" @scrolltolower="emit('reach-bottom')" @refresherrefresh="emit('refresh')">
        <slot />
      </scroll-view>
      <slot name="overlay" />
    </view>
    <template v-if="hasFooter()" #footer>
      <view class="mobile-sheet__footer"><slot name="footer" /></view>
    </template>
  </VueDrawer>
  </teleport>
  <!-- #endif -->
  <MobileSheetFrame v-if="!vueDrawer"
    :open="visible"
    :root-portal="rootPortal" :z-index="zIndex" :lock-scroll="lockScroll"
    :dismissible="!busy"
    :panel-style="popupStyle" :pull-shade="pullShade"
    :anchor-id="anchored ? triggerId : undefined" :opening="opening" :drawer="bottomDrawer" :picker="glassDrawer"
    :snap="sheetSnap" :snap-points="sheetPoints" @update:snap="stops.select"
    :resizable="(resizable || glassDrawer) && !anchored && !fullscreen && !keyboardHeight && !busy"
    :glass="glassSurface || glassDrawer"
    @dismiss="close" @after-enter="emit('after-enter')" @after-leave="emit('after-leave')"
  >
    <view :id="dialogId" ref="panel" class="mobile-sheet" :style="panelSize" :class="[portalAppearance, { 'mobile-sheet--glass-controls': glassControls, 'mobile-sheet--tall': tall || fullscreen, 'mobile-sheet--fullscreen': fullscreen, 'mobile-sheet--compact-title': compactTitle, 'mobile-sheet--keyboard': keyboardHeight, 'mobile-sheet--portal-glass': rootPortal && controlGlass }]"
      role="dialog" aria-modal="true" :aria-label="title" :aria-busy="busy || undefined" tabindex="-1"
    >
      <view class="mobile-sheet__header" @touchstart="pull.start" @touchmove="pull.move"
        @touchend="pull.end" @touchcancel="pull.cancel" :class="{ 'mobile-sheet__header--custom': hasHeading(), 'mobile-sheet__header--controls': glassControls && hasToolbar() }">
        <view v-if="hasHeading()" class="mobile-sheet__heading"><slot name="heading" /></view>
        <text v-else class="mobile-sheet__title" role="heading" aria-level="2">{{ title }}</text>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction v-if="!headerActions"
          class="mobile-action mobile-action--icon mobile-sheet__close"
          role="button" :tabindex="busy ? -1 : 0" :disabled="busy" :aria-label="closeLabel"
          hover-class="mobile-action--pressed"
          @click="close"
        ><MobileIcon name="close" size="20px" color="var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))" aria-hidden="true" /></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button v-if="!headerActions"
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
.mobile-sheet__grip { height: 32px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.mobile-sheet__grip-line { height: 5px; width: 40px; border-radius: 3px; background-color: var(--mobile-workspace-ink); opacity: .26; }
.mobile-native-sheet { display: flex; flex-direction: column; position: fixed; left: 0; top: 0; right: 0; bottom: 0; justify-content: flex-end; align-items: center; }
.mobile-native-sheet__scrim { position: absolute; left: 0; top: 0; right: 0; bottom: 0; background-color: rgba(0,0,0,.55); }
.mobile-native-sheet__scrim--motion {
  background-color: rgba(10,14,25,.28);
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
.mobile-native-sheet__surface--drawer-in {
  transition-duration: 420ms;
  transition-timing-function: cubic-bezier(.17,.56,.21,1);
}
.mobile-native-sheet__surface--drawer-out {
  transition-duration: 340ms;
  transition-timing-function: cubic-bezier(.21,.5,.25,1);
}
.mobile-native-sheet__surface { position: relative; width: 100%; }
.mobile-native-sheet__bridge { position: absolute; pointer-events: none; }
.mobile-native-sheet__surface--menu {
  border-top-width: 0;
  box-shadow: 0 8px 24px rgba(0,0,0,.16);
}
.mobile-native-sheet__surface--glass { box-shadow: 0 -4px 36px rgba(0,0,0,.14); border-top-color: var(--mobile-glass-control-reflection, rgba(255,255,255,.48)); border-top-width: 1px; }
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
.mobile-sheet-frame--menu .mobile-sheet:has(.glass-menu__list--popover) {
  // Like GlassPopoverContent, only the inset content rides the spring.
  // The glass is drawn by the surrounding surface at its full width.
  margin:16px;
  .mobile-sheet__header { border:0; padding:0; background:transparent; }
  .mobile-sheet__title {
    padding:0 4px;
    font-family:var(--glass-anchor-font,inherit);
    color:var(--glass-anchor-ink,var(--mobile-workspace-ink));
    font-size:max(16px, var(--mobile-type-heading,16px));
    font-weight:600;
    line-height:1.5;
    letter-spacing:-.025em;
  }
  .mobile-sheet__close { display:none; }
}
/* #endif */
.mobile-sheet__header--custom { position: relative; z-index: 120; }

.mobile-sheet__header, .mobile-sheet__toolbar, .mobile-sheet__footer {
  flex: none;
  padding-left: var(--sheet-left, max(16px, var(--mobile-safe-left, 0px)));
  padding-right: var(--sheet-right, max(16px, var(--mobile-safe-right, 0px)));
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
  background-color: rgba(125,128,142,.16);
  box-shadow: 0 0 0 transparent;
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
    padding-left: var(--sheet-left, max(var(--mobile-space-4, 16px), var(--mobile-safe-left, 0px)));
    padding-right: var(--sheet-right, max(var(--mobile-space-4, 16px), var(--mobile-safe-right, 0px)));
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
  // Root portals do not inherit the form's inset optics or input geometry.
  .mobile-sheet--portal-glass {
    --glass-inset-field:1;
    .mobile-sheet__toolbar:has(.mobile-search--liquid) {
      padding-top:8px;
      padding-bottom:10px;
      border-bottom:0;
    }
    :deep(.mobile-search.mobile-search--liquid) {
      --mobile-search-height:48px;
      min-height:48px;
      box-sizing:border-box;
      border-width:0;
      border-radius:999px;
      isolation:isolate;
      position:relative;
      overflow:clip;
      overflow-clip-margin:28px;
      box-shadow:var(--lens-rim),0 2px 6px #0001;
    }
    :deep(.mobile-search--liquid[data-glass-paint]) {
      background:transparent;
      box-shadow:none;
    }
    :deep(.mobile-search--liquid[data-glass-paint]:not(:where(.mobile-search--caret-focus)):focus-within) {
      outline:1px solid color-mix(in srgb,var(--mobile-workspace-accent) 38%,transparent);
      outline-offset:1px;
    }
    :deep(.mobile-search--liquid .mobile-search__clear:focus-visible) {
      outline:2px solid var(--mobile-workspace-accent);
      outline-offset:-4px;
    }
    :deep(.mobile-search--liquid .mobile-search__field) { font-size:max(16px,var(--mobile-type-input,16px)); }
    :deep(.mobile-search--liquid .mobile-search__clear) {
      width:48px;
      flex:0 0 48px;
      border-radius:50%;
      background:transparent;
      box-shadow:none;
    }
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
