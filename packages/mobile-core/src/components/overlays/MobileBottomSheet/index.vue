<script setup lang="ts">
import MobileAction from "../../actions/MobileAction/index.vue"
// #ifdef H5 || APP && VUE3-VAPOR
import { onScopeDispose } from 'vue'
import { nativePullSettleMs } from '../../../composables/lists/pull-down-refresh'
// #endif
// #ifdef APP && VUE3-VAPOR
import { getCurrentInstance } from 'vue'
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
import { bindGlass } from '../../../utils/glass/render/glass-binding'
// #ifdef APP-ANDROID
import { releaseGlassSheetEditor } from '../../../utils/glass/render/glass-bridge'
// #endif
import { strokeImage } from '../../../utils/glass/native/native-glass-glyph'
import { createSelectMotion, createMenuStretch, popupGap } from '../../../utils/glass/motion/glass-select-motion'
// #ifdef APP-HARMONY
import { nativePreferenceSheetMaterial } from '../../../utils/platform/native/overlays/native-preference-sheet'
// #endif
// #ifdef APP-HARMONY || APP-ANDROID
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
import { openTrackCanvas } from '../../../utils/glass/native/native-glass-tracks'
import { bridgeHeight, bridgeTop, paintSelectBridge } from '../../../utils/platform/native/overlays/native-select-bridge'
// #endif
import type { PreferenceSheetMaterial } from '../../../utils/platform/native/overlays/native-preference-sheet'
import { useNativeOverlayPresentation } from '../../../composables/overlays/overlay-identity'
import { onBackPress } from '@dcloudio/uni-app'
// #endif

import { computed, inject, nextTick, provide, ref, useSlots, watch } from 'vue'
import { sheetVisibilityKey } from '../../../composables/overlays/overlay-identity'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileSheetFrame from './modules/MobileSheetFrame.vue'
import { fittedSheetStop, useSheetStops } from '../../../composables/overlays/sheet-stops'
import { useSheetPull } from '../../../composables/overlays/sheet-pull'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import { useOverlayFocus, type MenuFocus } from '../../../composables/overlays/overlay-focus'
// #ifdef H5
import { registerDrawerSurface, revealSheetItem } from '../../../composables/overlays/overlay-focus'
// #endif
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
import { keyboardFrame } from '../../../utils/forms/keyboard-layout'
import { useVisibleViewport } from '../../../composables/layout/visible-viewport'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const visible = defineModel<boolean>({ required: true })
const props = withDefaults(defineProps<{
  title: string
  closeLabel: string
  busy?: boolean
  tall?: boolean
  /** Align the native form header, footer and snap points with the H5 content viewport. */
  contentInsets?: boolean
  /** The Android backdrop filter cannot sample a separately composited map or video. */
  nativeSurfaceBehind?: boolean
  fullscreen?: boolean
  initialFocus?: string
  triggerId?: string
  anchorTouch?: { x: number; y: number }
  /** Only GlassMenu supplies an independent panel width. Select follows its field. */
  menuPlacement?: {
    width: number; align?: 'center' | 'end'; side?: 'top' | 'bottom' | 'left' | 'right'
    popover: boolean; branch: boolean; hasBranch: boolean; expanded: boolean; inset: number
    focus?: MenuFocus
  }
  dialogId?: string
  rootPortal?: boolean
  /** Already mounted in MobileWorkspace's overlay slot, outside the scroll tree. */
  nativeHosted?: boolean
  compactTitle?: boolean
  /** The heading slot already provides its own dismiss and confirm actions. */
  headerActions?: boolean
  anchored?: boolean
  /** An opt-in select menu with a pinned MobileSearch toolbar. */
  anchoredSearch?: boolean
  picker?: boolean
  opening?: 'stretch'|'morph'|'grow'
  resizable?: boolean
  snapPoints?: number[]
  snap?: number
  initialSnap?: number
  /** Desired opening height in px, including heading and footer but excluding the safe area. */
  fitHeight?: number
  /** Allow a single fitted menu or list to sample the dimmed page behind it. */
  menuBackdrop?: boolean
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
const reducedMotion = ref(false)
// #ifdef APP && VUE3-VAPOR
const sheetOwner = getCurrentInstance()!
const sheetSurfaceId = 'sheet-surface-' + sheetOwner.uid
const { host: nativeOverlayHost, presented: nativePresented, zIndex: nativeZIndex, handleBack: handleOverlayBack } = useNativeOverlayPresentation(
  () => visible.value, () => props.zIndex, () => reducedMotion.value ? 0 : bottomDrawer.value ? 340 : 240)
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
import { mountGlassControls } from '../../../utils/glass/web/render/web-glass-provider'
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
const animateSheet = computed(() => fluid && !reducedMotion.value)
const controlGlass = useControlGlass()
const glassDrawer = computed(() => !!(controlGlass.value && bottomDrawer.value
  && props.material !== 'solid'))
const fittedStop = ref(0)
const preferredStop = computed(() => {
  const requested = props.initialSnap
  if (requested != null && requested > 0 && requested <= 1) return requested
  if (props.tall) return .9
  if (props.refreshable || (props.picker && !props.resizable)) return .75
  return .6
})
const drawerPoints = computed(() => {
  if (props.snapPoints) return props.snapPoints
  if (fittedStop.value) {
    // A single-action menu already opens at its shortest usable height.
    return fittedStop.value < .45 ? [fittedStop.value, .6, .9] : [.4, fittedStop.value, .9]
  }
  const defaults = props.resizable ? [.3, .6, .9] : props.picker ? [.32, .6, .75, .9] : [.32, .6, .9]
  const opening = preferredStop.value
  return defaults.includes(opening) ? defaults : [...defaults, opening].sort((a, b) => a - b)
})
function openingStop() {
  // Measure only when opening. Never change the stop under a dragging finger
  // or after changing the displayed month. Explicit stops belong to the caller.
  if (visible.value && props.fitHeight && !props.snapPoints) {
    const info = uni.getWindowInfo()
    const bottom = Number.parseFloat(systemInsets.value['--mobile-safe-bottom']) || info.safeAreaInsets?.bottom || 0
    let height = info.windowHeight, editing = !!props.keyboardHeight
    // #ifdef APP-ANDROID && VUE3-VAPOR
    // Validation rows can arrive under the IME. The fitted stop takes effect
    // after dismissal, so use the unobstructed window for this measurement.
    if (editing && insetForm.value && nativeHeight > 0) {
      height = nativeHeight
      editing = false
    }
    // #endif
    const viewport = stopHeight(height, editing)
    // The native frame already reserves the gesture area below the menu.
    fittedStop.value = fittedSheetStop(viewport, props.fitHeight + (viewport < height ? 0 : bottom))
    return fittedStop.value
  }
  fittedStop.value = 0
  const initial = preferredStop.value
  // #ifdef H5
  if (props.picker && window.innerHeight <= 700) {
    // On short screens the toolbar and pinned actions can use the entire 75% stop.
    const min = window.innerHeight <= 480 && hasToolbar() && hasFooter() ? .9 : .75
    return drawerPoints.value.find(n => n >= Math.max(min, initial)) ?? initial
  }
  // #endif
  return initial
}
// Vapor may report a full-screen window. Preference drawer stops in H5
// describe the content area. Keep its grip and its frame on the same scale.
const preferenceDrawer = computed(() => {
  if (props.surfaceVariant !== 'preferences' || !bottomDrawer.value || props.picker || !props.snapPoints) return false
  // #ifdef APP-ANDROID
  // A tall preference editor owns both heading buttons. Keep its glass face
  // when the keyboard appears. stopHeight already accounts for the IME.
  if (props.headerActions && glassDrawer.value) return true
  // #endif
  return !props.keyboardHeight && !props.tall
})
const fittedMenu = computed(() => {
  // #ifdef APP-HARMONY && VUE3-VAPOR
  return !!(bottomDrawer.value && props.fitHeight && props.resizable && props.compactTitle &&
    !props.keyboardHeight && !props.snapPoints && !props.picker && !props.tall && props.material === 'glass')
  // #endif
  // #ifndef APP-HARMONY && VUE3-VAPOR
  return false
  // #endif
})
const insetForm = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (!props.contentInsets || !glassDrawer.value || props.headerActions || props.snapPoints) return false
  if (!props.picker) return true
  // A picker opts into either a fraction of usable height or a measured
  // content height. Combining the two would count the safe area twice.
  return props.initialSnap != null ? !props.fitHeight : (props.fitHeight ?? 0) > 0
  // #endif
  return false
})
const insetDrawer = computed(() => preferenceDrawer.value || fittedMenu.value || insetForm.value)
function stopHeight(height: number, editing = !!props.keyboardHeight) {
  // #ifdef APP && VUE3-VAPOR
  // An open keyboard has its own viewport. Never deduct its insets twice.
  if (insetDrawer.value && !editing) {
    const top = Number.parseFloat(systemInsets.value['--mobile-safe-top'] || '0')
    const bottom = Number.parseFloat(systemInsets.value['--mobile-safe-bottom'] || '0')
    if (height > top + bottom) return height - top - bottom
  }
  // #endif
  return height
}
const stops = useSheetStops(() => visible.value, () => drawerPoints.value, () => props.snap,
  value => emit('update:snap', value), close, openingStop, () => animateSheet.value, stopHeight)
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
  loader: () => import('../../../utils/glass/web/web-glass-vue').then(module => module.GlassSheet),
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
  && !props.keyboardHeight && !props.anchored, close, () => reducedMotion.value)
const { shade: pullShade } = pull
// #ifdef APP && VUE3-VAPOR
const nativeMounted = ref(false)
const nativeRaised = ref(false)
const nativeVisible = computed(() => fluid ? nativeMounted.value : nativePresented.value)
// #endif
// #ifdef H5 || APP && VUE3-VAPOR
// Opening a directory or searching can also set refreshing. Only an actual
// pull should insert the scroll-view's refresh header above the results.
const nativePulled = ref(false)
let pullTimer: ReturnType<typeof setTimeout> | undefined
function resetNativePull() {
  clearTimeout(pullTimer)
  pullTimer = undefined
  nativePulled.value = false
}
function refreshFromPull() {
  if (!visible.value || !props.refreshable || props.busy || nativePulled.value) return
  nativePulled.value = true
  // Even a declined or cached pull needs a full native animation cycle.
  pullTimer = setTimeout(() => {
    pullTimer = undefined
    if (!props.refreshing) nativePulled.value = false
  }, nativePullSettleMs)
  if (!props.refreshing) emit('refresh')
}
watch(() => props.refreshing, refreshing => {
  if (!refreshing && pullTimer === undefined) nativePulled.value = false
})
watch(() => visible.value && props.refreshable && !props.busy, enabled => {
  if (!enabled) resetNativePull()
}, { flush: 'sync' })
onScopeDispose(resetNativePull)
// #endif
// #ifdef APP && VUE3-VAPOR
// #ifdef APP-HARMONY || APP-ANDROID
const equalColumnGap = inject<() => number | undefined>('mobile-equal-column-gap', () => undefined)
// #endif
type NativeMenuBox = {
  left:number; top:number; width:number; size:number; above:boolean; popover:boolean
  searchHeight?:number; gap:number
  triggerHeight:number; triggerWidth:number; shiftX:number; shiftY:number
}
// Only measured menus opt in. Leave ordinary drawers, pickers and
// custom forms on their existing presentation and system-back stack.
const nativeAnchor = computed<NativeMenuBox | null>(() => {
  // #ifdef APP-HARMONY || APP-ANDROID
  const menu = props.menuPlacement
  if (!nativeVisible.value || !props.anchored || !props.triggerId || !props.bodyHeight ||
      props.keyboardHeight || !controlGlass.value || props.fullscreen || props.tall ||
      props.picker || props.material === 'solid' || (!menu && props.opening !== 'stretch')) return null
  try {
    const host = uni as unknown as { getElementById?: (id: string) => {
      getBoundingClientRect: () => { left: number; top: number; width: number; height: number }
    } | null }
    const rect = host.getElementById?.(props.triggerId)?.getBoundingClientRect()
    if (!rect || ![rect.top,rect.left,rect.width,rect.height].every(Number.isFinite) ||
        rect.width < (menu ? 32 : 44) || rect.height <= 0) return null
    const token = (key: string) => Number.parseFloat(systemInsets.value[key]) || 0
    const screen = uni.getWindowInfo()
    const width = token('--mobile-window-width') || screen.windowWidth
    const height = token('--mobile-window-height') || screen.windowHeight
    if (!(width > 0 && height > 0) || token('--mobile-type-body') > 18 || token('--mobile-type-input') > 18 ||
        (screen.windowHeight > 0 && screen.windowHeight + 96 < height)) return null
    const safe = (side:'left'|'right'|'top'|'bottom') =>
      Math.max(token('--mobile-safe-' + side), screen.safeAreaInsets?.[side] || 0)
    const min = Math.max(48, safe('top') + 8)
    const max = height - Math.max(24, safe('bottom') + 8)
    // Pin the search field on its original side even if the filtered list
    // shrinks. Reserve 6 + 40 + 1 + 6 above the list and 6 below it.
    const searchHeight = props.anchoredSearch ? Math.min(294, props.bodyHeight) : undefined
    if (searchHeight && rect.width < 200) return null
    const size = searchHeight ? 347 : props.bodyHeight + (menu ? menu.popover ? 40 : 0 : 4)
    if (!(size > 0 && size <= max - min)) return null
    const edge = !menu ? 12 : (menu.branch || menu.hasBranch) && width < 392 ? 8 : 16
    const start = Math.max(edge, safe('left') + 8)
    const end = width - Math.max(edge, safe('right') + 8)
    const available = end - start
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
    if (x + rect.width <= 0 || x >= width || y + rect.height <= 0 || y >= height) return null
    const gap = searchHeight ? 12 : props.opening === 'grow' ? 8 : popupGap
    const centerX = x + rect.width / 2, centerY = y + rect.height / 2
    const below = y + rect.height + gap, above = y - size - gap
    const clampY = (value:number) => Math.min(max - size, Math.max(min,value))
    let w = menu ? Math.min(menu.width, available) : rect.width
    let top = below + size <= max ? below : above
    let left = menu?.align === 'end' ? x + rect.width - w : centerX - w / 2
    if (menu?.branch) {
      // Submenus open beside the parent, aligned to the pressed row. A
      // parent that already fell back to a sheet cannot host a side panel.
      const parentWidth = rect.width + menu.inset * 2, parentLeft = x - menu.inset
      w = Math.min(w,available - parentWidth - 8)
      if (w < 140) return null
      const right = parentLeft + parentWidth + 8
      left = right + w > end && parentLeft - 8 - w >= start ? parentLeft - 8 - w : right
      top = clampY(y - 6)
    } else if (menu) {
      if (menu.hasBranch && available >= 296) w = Math.min(w,available - 148)
      if (w < (menu.popover ? 240 : menu.hasBranch ? 148 : 176)) return null
      const right = x + rect.width + gap, before = x - w - gap
      const sideways = menu.side === 'left' || menu.side === 'right'
      if (sideways && (right + w <= end || before >= start)) {
        left = (menu.side === 'right' && right + w <= end) || before < start ? right : before
        top = clampY(centerY - size / 2)
      } else {
        left = menu.align === 'end' ? x + rect.width - w : centerX - w / 2
        if (props.opening === 'morph') top = clampY(centerY - size / 2)
        else if (menu.side === 'top' && above >= min) top = above
      }
      if (menu.expanded) {
        // Make room for the second panel only while it is open.
        const child = Math.min(176,available - w - 8)
        if (child >= 140 && left - 8 - child < start) left = Math.min(left,end - w - 8 - child)
      }
    }
    if (!(w > 0 && w <= available && top >= min && top + size <= max)) return null
    left = Math.max(start,Math.min(left,end - w))
    return { top, above:top < y, size, gap, searchHeight, triggerHeight:rect.height, triggerWidth:rect.width,
      left, width:w, popover:!!menu?.popover, shiftX:centerX-left-w/2, shiftY:centerY-top-size/2 }
  } catch { return null } // A detached trigger has no native layout box.
  // #endif
  return null
})
// Keep the frame local to the menu. Do not remeasure the trigger or animate
// scroll offsets while a finger is selecting a row.
const menuTransform = ref('')
let menuMotion: ReturnType<typeof createSelectMotion> | undefined
// Match PANEL_DARK.controls on opaque native panels and the canvas seam.
const nativePanelFill = computed(() => {
  if (systemInsets.value['--mobile-glass-track'] === '#34353b') return '#333333'
  const surface = systemInsets.value['--mobile-workspace-surface']
  return surface && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(surface) ? surface : '#ffffff'
})
// #ifdef APP-HARMONY || APP-ANDROID
const bridgeId = 'select-bridge-' + sheetOwner.uid
const bridgeStyle = computed(() => {
  const m = nativeAnchor.value
  if (!m || props.opening !== 'stretch' || Math.abs(m.shiftX) > 2 || !animateSheet.value) return
  return {
    top: bridgeTop(m.top, m.size, m.above, m.gap) + 'px', left: (m.left - 4) + 'px',
    width: (m.width + 8) + 'px', height: bridgeHeight + 'px'
  }
})
// #endif
function animateMenu(open: boolean, menu: NativeMenuBox, finish: () => void) {
  const {width, triggerHeight, size, above} = menu
  const stretch = createMenuStretch(width, triggerHeight, size, above, menu.gap)
  // #ifdef APP-HARMONY || APP-ANDROID
  let active = true
  let canvas: CanvasRenderingContext2D | undefined
  void nextTick(() => {
    if (active && bridgeStyle.value) openTrackCanvas(bridgeId, sheetOwner.proxy, ctx => { if (active) canvas = ctx })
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
    const opacity = Math.min(1, shape.p * 10).toFixed(3)
    if (props.opening === 'stretch') {
      // #ifdef APP-HARMONY || APP-ANDROID
      if (canvas) {
        // A dropdown trigger can be narrower than its options.
        shape.bodyHalfWidth += (menu.triggerWidth - width) / 2
        try { paintSelectBridge(canvas, shape, nativePanelFill.value) } catch { canvas = undefined }
      }
      // #endif
      menuTransform.value = 'transform:translateY(' + shape.offset.toFixed(2) + 'px) scaleX(' +
        shape.scaleX.toFixed(4) + ') scaleY(' + shape.scaleY.toFixed(4) + ');border-radius:' +
        Math.min(size / 2, shape.radius / Math.max(shape.scaleY, .001)).toFixed(1) + 'px;opacity:' + opacity + ';'
      emit('menu-frame', { reveal: shape.reveal, out: state.out, trigger: shape.trigger })
    } else {
      // Grow from the trigger even after flipping sides or clamping to a safe edge.
      const rest = 1 - shape.p
      const x = shape.p + rest * Math.min(1, menu.triggerWidth / width)
      const y = shape.p + rest * Math.min(1, triggerHeight / size)
      menuTransform.value = 'transform:translateX(' + (menu.shiftX * rest).toFixed(2) + 'px) translateY(' +
        (menu.shiftY * rest).toFixed(2) + 'px) scaleX(' + x.toFixed(4) + ') scaleY(' + y.toFixed(4) +
        ');opacity:' + opacity + ';'
    }
    if (!state.done) return frames.schedule()
    if (!open) menuMotion = undefined
    finish()
    menuTransform.value = ''
    emit('menu-frame', undefined)
  }
  draw()
  return () => {
    frames.cancel()
    // #ifdef APP-HARMONY || APP-ANDROID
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
declare const __MOBILE_TMS_SC__: number[] | null
const nativeInsetHeading = computed(() => {
  // #ifdef APP-HARMONY || APP-ANDROID
  const list = !props.picker && props.menuBackdrop && props.hideFooter && props.glassControls
  // insetForm already checks picker stops and excludes independent panels.
  const standard = props.contentInsets && (props.picker || !props.menuBackdrop)
  // #ifdef APP-HARMONY
  // Tall editors keep their own frame width and heading gutter.
  if (props.tall && !props.picker && !props.menuBackdrop) return false
  // #endif
  const preference = preferenceDrawer.value && !!nativePreferenceMaterial.value?.surface
  return ((insetForm.value && (list || standard)) || preference) && !props.compactTitle && !hasHeading()
  // #endif
  // #ifndef APP-HARMONY || APP-ANDROID
  return false
  // #endif
})
const nativeSheetTitle = computed(() => {
  // Reading layouts use the browser's text preference for GlassSheet's
  // 1.15rem title. Leave custom headers and compact menus in their own roles.
  const readingSize = systemInsets.value['--mobile-glass-sheet-title-size']
  let fontSize = readingSize && glassDrawer.value && !props.compactTitle && !hasHeading()
    ? readingSize : undefined
  // #ifdef APP-HARMONY || APP-ANDROID
  const tallForm = insetForm.value && props.contentInsets && props.tall && !props.picker && !props.menuBackdrop
  if (!fontSize && (nativeInsetHeading.value || (tallForm && !props.compactTitle && !hasHeading()))) {
    // Layouts that retain Uni's H5 root still scale below the rpx breakpoint.
    const width = parseFloat(systemInsets.value['--mobile-window-width'])
    const size = 1.15 * 16 * (width > 0 && width <= 480 ? width / 375 : 1)
    fontSize = size.toFixed(2) + 'px'
  }
  // #endif
  if (!fontSize) return undefined
  const family = systemInsets.value['--mobile-display-family'] ||
    (typeof __MOBILE_TMS_SC__ !== 'undefined' && __MOBILE_TMS_SC__ ? 'TmsSC680' : undefined)
  return { fontSize, fontWeight: '680', lineHeight: 1.35,
    ...(family ? { fontFamily: family } : {}) }
})
// Match the GlassSheet tint and radius on the outer moving frame only.
// A nested sheet or solid theme keeps its own opaque surface.
const nativeMenuTint = computed(() => {
  // #ifdef APP-ANDROID
  // The content frame is the only sampling layer. Fields and tools stay above it.
  if (((insetForm.value && props.contentInsets) || preferenceDrawer.value) && glassDrawer.value && !parentSheet?.value && !nativeAnchor.value) {
    const dark = systemInsets.value['--mobile-glass-track'] === '#34353b'
    if (props.nativeSurfaceBehind) return dark ? 'rgba(22,24,33,.96)' : 'rgba(255,255,255,.96)'
    return dark ? 'rgba(22,24,33,.74)' : 'rgba(255,255,255,.74)'
  }
  // #endif
  // #ifdef APP-HARMONY
  const list = fittedMenu.value || (!props.picker && nativeInsetHeading.value)
  // The H5 preference drawer uses GlassSheet's 74% tint and 12px blur.
  // Leave the scrim outside the lens, as for list sheets. Keep the opaque
  // material for nested drawers or while the viewport is not measurable.
  const preference = preferenceDrawer.value && !!nativePreferenceMaterial.value?.surface
    && parseFloat(systemInsets.value['--mobile-window-width']) > 0
    && parseFloat(systemInsets.value['--mobile-window-height']) > 0
  if (((props.menuBackdrop && list) || preference) && glassDrawer.value && !parentSheet?.value && !nativeAnchor.value) {
    return systemInsets.value['--mobile-glass-track'] === '#34353b'
      ? 'rgba(22,24,33,.74)' : 'rgba(255,255,255,.74)'
  }
  // #endif
  return ''
})
const nativePreferenceContentStyle = computed(() => {
  const surface = nativeAnchor.value || nativeMenuTint.value || nativePreferenceMaterial.value?.surface
    ? { backgroundColor: 'transparent' } : undefined
  // #ifdef APP-HARMONY || APP-ANDROID
  if (insetForm.value) {
    // Match glass-controls.scss at 340px. Children opt into these insets
    // without narrowing the scrollport or padding a nested form twice.
    const tokens = systemInsets.value
    const width = parseFloat(tokens['--mobile-window-width'])
    const height = stopHeight(parseFloat(tokens['--mobile-window-height']))
    const short = height > 0 && height <= 560
    const gutter = width > 0 && width < 340 ? 20 : 24
    const left = Math.max(gutter, parseFloat(tokens['--mobile-safe-left']) || 0)
    const right = Math.max(gutter, parseFloat(tokens['--mobile-safe-right']) || 0)
    return {
      ...surface, '--sheet-left': left + 'px', '--sheet-right': right + 'px',
      // Slotted bodies use native-layout.sheet-content-insets on Vapor.
      '--mobile-page-inset-left': left + 'px', '--mobile-page-inset-right': right + 'px',
      '--sheet-heading-right': (right - 4) + 'px',
      // Custom headings already reserve a full control row in GlassSheet.
      '--sheet-heading-bottom': hasHeading() ? '0px' : nativeInsetHeading.value
        ? (height > 0 && height <= 720 ? '6px' : '14px')
        : (short ? '6px' : '10px'),
      '--sheet-footer-top': short ? '6px' : '12px',
      '--sheet-footer-bottom': short ? '8px' : '18px'
    }
  }
  // #endif
  return surface
})
const nativePreferenceCloseStyle = computed(() => nativePreferenceMaterial.value?.plainClose
  ? { backgroundColor: nativePreferenceMaterial.value.plainClose, borderRadius: '22px' } : undefined)
// Match the 18px H5 GlassSheet glyph without changing the button's 44px hit area.
const drawerCloseGlyph = computed(() => glassDrawer.value && !reducedMotion.value
  ? strokeImage('M6 6L18 18M18 6L6 18', systemInsets.value['--mobile-workspace-ink'] || '#172033', 2.3)
  : '')
const nativeShade = computed(() => nativeAnchor.value ? { opacity: 0 } : fluid
  ? { opacity: nativeRaised.value ? 1 : 0, ...pullShade.value }
  : {})
const nativeSheetWidth = computed(() => nativeInsetHeading.value ? '576px' : '560px')
// GlassSheet samples the underlying page without its dimmer. Paint the
// shade outside the moving list so the blur never samples the shade itself.
const nativeListShade = computed(() => {
  if (!nativeMenuTint.value) return
  const tokens = systemInsets.value
  const width = parseFloat(tokens['--mobile-window-width'])
  const height = parseFloat(tokens['--mobile-window-height'])
  if (!(width > 0 && height > 0)) return
  const side = Math.max(0, (width - parseFloat(nativeSheetWidth.value)) / 2)
  return {
    ...nativeShade.value,
    top: -height + 'px', left: -side + 'px', right: -side + 'px',
    borderTopWidth: height + 'px', borderLeftWidth: side + 'px', borderRightWidth: side + 'px',
    borderColor: fluid ? 'rgba(10,14,25,.28)' : 'rgba(0,0,0,.55)'
  }
})
// #endif
const popupStyle = computed(() => {
  // A root portal needs the page's tokens, not its painted canvas or box metrics.
  // In Vapor a later backgroundColor in the style string overrides the drawer tint.
  const insets = props.rootPortal ? Object.entries(systemInsets.value)
    .filter(([key]) => key.startsWith('--') || key === 'color')
    .map(([key, val]) => `${key}:${val};`).join('') : ''
  const fit = bounds.value
  const viewport = fit ? `bottom:${fit.bottom}px;--mobile-sheet-viewport-height:${fit.height}px;--mobile-sheet-safe-bottom:0px;` : ''
  // #ifdef APP && VUE3-VAPOR
  const bottom = fit ? '0px' : systemInsets.value['--mobile-safe-bottom'] || '0px'
  const menu = nativeAnchor.value
  if (menu) {
    return 'position:absolute;top:' + menu.top + 'px;left:' + menu.left + 'px;width:' + menu.width +
      'px;overflow:hidden;border-radius:' + (menu.popover ? 26 : 24) + 'px;background-color:' + nativePanelFill.value + ';' + insets + menuTransform.value
  }
  const radius = props.fullscreen ? 'border-radius:0;' : 'border-top-left-radius:32px;border-top-right-radius:32px;'
  const fill = nativeMenuTint.value || nativePreferenceMaterial.value?.surface || 'var(--mobile-workspace-surface,#fff)'
  const overflow = nativeListShade.value ? 'visible' : 'hidden'
  return 'width:100%;max-width:' + nativeSheetWidth.value + ';overflow:' + overflow + ';' + radius
    + `padding-bottom:${bottom};background-color:${fill};${insets}${viewport}`
    + (nativeMenuTint.value ? 'backdrop-filter:blur(12px);' : '')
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
    // Keep a searchable drawer at its selected fraction of the visible viewport.
    // Size from the keyboard frame so filtering down to zero rows cannot
    // move the field. Leave room for the header, search row and one option.
    if (props.keyboardHeight && glassDrawer.value && props.contentInsets && props.glassControls &&
      !props.fitHeight && hasToolbar() && (props.picker || (props.menuBackdrop && props.hideFooter))) {
      const target = Math.max(196, available * sheetSnap.value)
      return { maxHeight, height: Math.min(available, target) + 'px' }
    }
    if ((props.resizable || glassDrawer.value) && !props.keyboardHeight) return { maxHeight, height: Math.min(available, stopHeight(height) * (stops.drag.value || sheetSnap.value)) + 'px' }
    return props.tall ? { maxHeight, height: Math.min(available * 0.9, 800) + 'px' } : { maxHeight }
  }
  // #endif
  return {}
})
const bodyStyle = computed(() => {
  const height =
    // #ifdef APP && VUE3-VAPOR
    nativeAnchor.value?.searchHeight ??
    // #endif
    props.bodyHeight
  return height === undefined ? undefined : { height: `${height}px` }
})
// #ifdef APP && VUE3-VAPOR
// Keep native conditional slot content in this component's own render scope.
watch(nativePresented, async (open, previous, cleanup) => {
  // #ifdef APP-ANDROID
  // Release only this sheet's editor, before its native view is detached.
  if (!open && previous && nativeOverlayHost)
    releaseGlassSheetEditor(sheetSurfaceId, nativeOverlayHost.selector.slice(1))
  // #endif
  // Keep the same timing through dismissal, including the overlay host's
  // cover count. Re-read the system preference on the next presentation.
  if (open && fluid) reducedMotion.value = bindGlass('', '', false) === 0
  if (animateSheet.value) {
    if (!open && !nativeMounted.value) return
    const mounting = open && !nativeMounted.value
    if (mounting) nativeMounted.value = true
    const menu = nativeAnchor.value
    if (menu) {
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
  if (reducedMotion.value) {
    // A new presentation can interrupt an animated close.
    menuMotion = undefined
    menuTransform.value = ''
    emit('menu-frame', undefined)
    nativeMounted.value = nativeRaised.value = open
  }
  await nextTick()
  if (open !== nativePresented.value) return
  if (open) emit('after-enter')
  else emit('after-leave')
}, { immediate: true })
onBackPress(() => {
  if (!visible.value) return false
  // #ifdef APP-ANDROID
  // Decide while handling Back. The IME can report zero height before the
  // overlay callback runs, which must not close the sheet on that same tap.
  if (props.keyboardHeight && props.keyboardHeight > 0) {
    return handleOverlayBack(() => uni.hideKeyboard())
  }
  // #endif
  return handleOverlayBack(close)
})
// #endif
// #ifndef APP && VUE3-VAPOR
// The fallback frame is shared with mini programs, which own their refresher.
const frameRefreshing = computed(() => {
  // #ifdef H5
  return nativePulled.value
  // #endif
  // #ifndef H5
  return props.refreshing
  // #endif
})
function refreshFrame() {
  // #ifdef H5
  refreshFromPull()
  // #endif
  // #ifndef H5
  emit('refresh')
  // #endif
}
// #endif
useOverlayFocus(computed(() => visible.value && !vueDrawer.value), {
  panel: () => panel.value, get initial() { return props.initialFocus }, cancel: close,
  get menu() { return props.menuPlacement?.focus },
  trigger: () => {
    // #ifdef H5
    return props.triggerId ? document.getElementById(props.triggerId) : null
    // #endif
    return null
  }
})

function dismiss() {
  if (props.menuPlacement?.focus) props.menuPlacement.focus.leave('outside')
  else close()
}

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
      :class="{ 'mobile-native-sheet__scrim--fluid': fluid, 'mobile-native-sheet__scrim--motion': animateSheet, 'mobile-native-sheet__scrim--clear': !!nativeListShade }" aria-hidden="true" @click="close" @touchmove.stop.prevent />
    <view v-if="nativeVisible" :id="sheetSurfaceId" :flatten="false" class="mobile-native-sheet__surface" :style="popupStyle"
      :class="{ 'mobile-native-sheet__surface--moving': animateSheet && !nativeAnchor, 'mobile-native-sheet__surface--drawer-in': animateSheet && bottomDrawer && nativeRaised, 'mobile-native-sheet__surface--drawer-out': animateSheet && bottomDrawer && !nativeRaised, 'mobile-native-sheet__surface--menu': !!nativeAnchor, 'mobile-native-sheet__surface--open': animateSheet && nativeRaised && !nativeAnchor, 'mobile-native-sheet__surface--glass': !nativeAnchor && controlGlass && (glassSurface || glassDrawer) }">
    <!-- #ifdef APP-HARMONY || APP-ANDROID -->
    <view v-if="nativeListShade" class="mobile-native-sheet__list-shade" :style="nativeListShade"
      :class="{ 'mobile-native-sheet__scrim--motion': animateSheet }" aria-hidden="true" />
    <!-- Only the two outside corners need dimming. Keep the shade out of
         the sheet's backdrop sample, including during a drag. -->
    <view v-if="nativeListShade && !fullscreen" class="mobile-native-sheet__corners" :style="nativeShade"
      :class="{ 'mobile-native-sheet__scrim--motion': animateSheet }" aria-hidden="true">
      <view class="mobile-native-sheet__corner-ring" :style="{ borderColor: nativeListShade.borderColor }" />
    </view>
    <!-- #endif -->
    <view :id="dialogId" ref="panel" class="mobile-sheet" :style="[panelSize, nativePreferenceContentStyle]" :class="{ 'mobile-sheet--glass-controls': glassControls, 'mobile-sheet--tall': tall || fullscreen, 'mobile-sheet--fullscreen': fullscreen, 'mobile-sheet--compact-title': compactTitle, 'mobile-sheet--clip-list': !!nativeListShade }"
      role="dialog" aria-modal="true" :aria-label="title" :aria-busy="busy || undefined" tabindex="-1"
    >
      <view v-if="(resizable || glassDrawer) && !fullscreen && !keyboardHeight && !busy && sheetPoints.length > 1"
        class="mobile-sheet__grip" :class="{ 'mobile-sheet__grip--preference': insetDrawer, 'mobile-sheet__grip--form': insetForm && !nativeMenuTint }" role="button" aria-label="调整抽屉高度" @touchstart="stops.begin"
        @touchmove.stop.prevent="stops.move" @touchend="stops.finish" @touchcancel="stops.cancel">
        <view class="mobile-sheet__grip-line" />
      </view>
      <text v-if="nativeAnchor && nativeAnchor.popover" class="mobile-native-sheet__popover-title" role="heading" aria-level="2">{{ title }}</text>
      <view v-if="!nativeAnchor" class="mobile-sheet__header" :style="nativePreferenceContentStyle" @touchstart="pull.start" @touchmove="pull.move"
        @touchend="pull.end" @touchcancel="pull.cancel" :class="{ 'mobile-sheet__header--custom': hasHeading(), 'mobile-sheet__header--controls': glassControls && hasToolbar(), 'mobile-sheet__header--compact': compactTitle, 'mobile-sheet__header--preference': insetDrawer, 'mobile-sheet__header--paired': preferenceDrawer && headerActions, 'mobile-sheet__header--form': insetForm, 'mobile-sheet__header--without-grip': (insetForm || (preferenceDrawer && headerActions)) && (keyboardHeight || busy || sheetPoints.length < 2), 'mobile-sheet__header--pending': insetForm && hasHeading() && busy && !keyboardHeight && sheetPoints.length > 1 }">
        <view v-if="hasHeading()" class="mobile-sheet__heading"><slot name="heading" /></view>
        <text v-else class="mobile-sheet__title" :style="nativeSheetTitle" :class="{ 'mobile-sheet__title--compact': compactTitle }" role="heading" aria-level="2">{{ title }}</text>
        <MobileAction v-if="!headerActions"
          :variant="fullscreen && glassControls ? 'icon' : undefined"
          :glass-material="fullscreen && glassControls ? 'clear' : undefined"
          :native-round-icon="fullscreen && glassControls"
          class="mobile-action mobile-action--icon mobile-sheet__close" :class="{ 'mobile-sheet__close--controls': glassControls || (controlGlass && (glassSurface || glassDrawer)), 'mobile-sheet__close--preference': preferenceDrawer || insetForm }"
          :style="nativePreferenceCloseStyle"
          role="button" :tabindex="busy ? -1 : 0" :disabled="busy" :aria-label="closeLabel"
          hover-class="mobile-action--pressed"
          @click="close"
        >
          <image v-if="drawerCloseGlyph" class="mobile-sheet__close-glyph" :src="drawerCloseGlyph" mode="aspectFit" aria-hidden="true" />
          <MobileIcon v-else name="close" :size="insetDrawer ? '16px' : '20px'" :color="insetDrawer ? 'var(--mobile-workspace-ink, #172033)' : 'var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))'" aria-hidden="true" />
        </MobileAction>
      </view>
      <view v-if="hasToolbar()" class="mobile-sheet__toolbar" :style="nativePreferenceContentStyle" :class="{ 'mobile-sheet__toolbar--controls': glassControls, 'mobile-sheet__toolbar--search': anchoredSearch && !!nativeAnchor, 'mobile-sheet__toolbar--form': insetForm && glassControls }"><slot name="toolbar" /></view>
      <scroll-view :id="bodyId" class="mobile-sheet__body" :class="{ 'mobile-sheet__body--tall': resizable || glassDrawer || tall || fullscreen, 'mobile-sheet__body--form': insetForm }" :style="[bodyStyle, nativeMenuTint ? { backgroundColor: 'transparent' } : undefined]" :scroll-y="!fullscreen" enhanced :show-scrollbar="false"
        :scroll-into-view="bodyScrollTarget"
        :refresher-enabled="refreshable && !busy" :refresher-triggered="nativePulled"
        :refresher-default-style="refreshStyle || 'black'" refresher-background="transparent"
        :lower-threshold="64" @scrolltolower="emit('reach-bottom')"
        @refresherrefresh="refreshFromPull"><slot /></scroll-view>
      <view v-if="hasFooter()" class="mobile-sheet__footer" :style="nativePreferenceContentStyle" :class="{ 'mobile-sheet__footer--form': insetForm }">
        <!-- #ifdef APP-HARMONY || APP-ANDROID -->
        <view v-if="insetForm" class="mobile-sheet__footer-rule" aria-hidden="true" />
        <!-- #endif -->
        <slot name="footer" />
      </view>
      <slot name="overlay" />
    </view>
    <!-- #ifdef APP-HARMONY || APP-ANDROID -->
    <MobileGlassRim v-if="nativeAnchor" panel menu />
    <!-- #endif -->
    <!-- #ifdef APP-HARMONY -->
    <MobileGlassRim v-if="!nativeAnchor && controlGlass && (glassSurface || glassDrawer)" sheet />
    <!-- #endif -->
    </view>
    <!-- #ifdef APP-HARMONY || APP-ANDROID -->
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
        :scroll-into-view="bodyScrollTarget" :refresher-enabled="refreshable && !busy" :refresher-triggered="nativePulled"
        :refresher-default-style="refreshStyle || 'black'" refresher-background="transparent"
        :lower-threshold="64" @scrolltolower="emit('reach-bottom')" @refresherrefresh="refreshFromPull">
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
    @dismiss="dismiss" @after-enter="emit('after-enter')" @after-leave="emit('after-leave')"
  >
    <view :id="dialogId" ref="panel" class="mobile-sheet" :style="panelSize" :class="[portalAppearance, { 'mobile-sheet--glass-controls': glassControls, 'mobile-sheet--tall': tall || fullscreen, 'mobile-sheet--fullscreen': fullscreen, 'mobile-sheet--compact-title': compactTitle, 'mobile-sheet--keyboard': keyboardHeight, 'mobile-sheet--portal-glass': rootPortal && controlGlass }]"
      :role="menuPlacement?.focus ? 'menu' : 'dialog'" :aria-modal="menuPlacement?.focus ? undefined : 'true'"
      :aria-labelledby="menuPlacement?.focus ? triggerId : undefined" :aria-label="menuPlacement?.focus ? undefined : title"
      :aria-busy="busy || undefined" tabindex="-1"
    >
      <view class="mobile-sheet__header" @touchstart="pull.start" @touchmove="pull.move"
        @touchend="pull.end" @touchcancel="pull.cancel" :class="{ 'mobile-sheet__header--custom': hasHeading(), 'mobile-sheet__header--controls': glassControls && hasToolbar() }">
        <view v-if="hasHeading()" class="mobile-sheet__heading"><slot name="heading" /></view>
        <text v-else class="mobile-sheet__title" role="heading" aria-level="2">{{ title }}</text>
        <MobileAction v-if="!headerActions" variant="icon" glass-material="clear" class="mobile-sheet__close"
          :disabled="busy" :aria-label="closeLabel" @click="close">
          <MobileIcon name="close" size="20px" color="var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)))" aria-hidden="true" />
        </MobileAction>
      </view>
      <view v-if="hasToolbar()" class="mobile-sheet__toolbar"><slot name="toolbar" /></view>
      <scroll-view :id="bodyId" class="mobile-sheet__body" :class="{ 'mobile-sheet__body--tall': tall || fullscreen }" :style="bodyStyle" :scroll-y="!fullscreen" enhanced :show-scrollbar="false"
        :scroll-into-view="bodyScrollTarget"
        :refresher-enabled="refreshable && !busy" :refresher-triggered="frameRefreshing"
        :refresher-default-style="refreshStyle || 'black'" refresher-background="transparent"
        :lower-threshold="64" @scrolltolower="emit('reach-bottom')"
        @refresherrefresh="refreshFrame"><slot /></scroll-view>
      <view v-if="hasFooter()" class="mobile-sheet__footer"><slot name="footer" /></view>
      <slot name="overlay" />
    </view>
  </MobileSheetFrame>
  <!-- #endif -->
</template>

<style scoped lang="scss">
@use '../../../styles/base/typography.scss';

/* #ifdef APP && VUE3-VAPOR */
.mobile-sheet__grip { height: 32px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.mobile-sheet__grip-line { height: 5px; width: 40px; border-radius: 3px; background-color: var(--mobile-workspace-ink); opacity: .26; }
.mobile-native-sheet { display: flex; flex-direction: column; position: fixed; left: 0; top: 0; right: 0; bottom: 0; justify-content: flex-end; align-items: center; }
.mobile-native-sheet__scrim { position: absolute; left: 0; top: 0; right: 0; bottom: 0; background-color: rgba(0,0,0,.55); }
.mobile-native-sheet__scrim--fluid { background-color: rgba(10,14,25,.28); }
.mobile-native-sheet__scrim--clear { background-color: transparent; }
.mobile-native-sheet__list-shade { position: absolute; bottom: 0; border-style: solid; border-bottom-width: 0; pointer-events: none; }
/* #ifdef APP-HARMONY || APP-ANDROID */
.mobile-native-sheet__corners {
  position: absolute; top: 0; left: 0; right: 0; height: 32px;
  overflow: hidden; pointer-events: none;
}
// Clip the outside of a 64px radius ring to the top 32px. The inner
// curve follows the sheet without covering any of its transparent centre.
.mobile-native-sheet__corner-ring {
  position: absolute; top: -32px; left: -32px; right: -32px; height: 128px;
  box-sizing: border-box; border-width: 32px; border-style: solid; border-radius: 64px;
  pointer-events: none;
}
/* #endif */
.mobile-sheet--clip-list { overflow: hidden; border-top-left-radius: 32px; border-top-right-radius: 32px; }
.mobile-native-sheet__scrim--motion {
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
.mobile-native-sheet__popover-title {
  flex-shrink: 0;
  margin: 16px 20px 0;
  height: 24px;
  color: var(--mobile-workspace-ink, #172033);
  font-size: 16px;
  line-height: 24px;
  font-weight: 600;
}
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
.mobile-sheet-frame--menu :is(.mobile-sheet:has(.glass-menu__list:not(.glass-menu__list--popover)),.mobile-sheet:has(.mobile-select__option-list)) .mobile-sheet__header {
  display:none;
}
.mobile-sheet-frame--menu .mobile-sheet:has(.glass-menu__list--popover) {
  // Like GlassPopoverContent, only the inset content rides the spring.
  // The glass is drawn by the surrounding surface at its full width.
  margin:16px;
  // Give the scroll clip room for the 2px outline and its 2px offset.
  // The list pads back in, keeping the rows and the measured lens unchanged.
  .mobile-sheet__body { width:calc(100% + 8px); margin:0 -4px -4px; }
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
.mobile-sheet__close-glyph { width: 18px; height: 18px; flex-shrink: 0; pointer-events: none; }
.mobile-sheet__title--compact { font-size: var(--mobile-type-heading, 16px); }
.mobile-sheet__header--compact { padding-top: var(--mobile-space-2, 8px); padding-bottom: var(--mobile-space-2, 8px); }
.mobile-sheet__close.mobile-action {
  box-shadow: 0 2px 6px var(--mobile-directory-shadow, transparent);
  min-width: var(--mobile-sheet-close-size, 44px);
  min-height: var(--mobile-sheet-close-size, 44px);
  background-color: var(--mobile-sheet-close-fill, var(--mobile-workspace-search-surface, var(--tms-surface-soft, #f2f3f6)));
}
/* #ifdef APP-HARMONY || APP-ANDROID */
.mobile-sheet__close--controls.mobile-action {
  border-radius: 22px;
  background-color: rgba(125,128,142,.16);
  box-shadow: 0 0 0 transparent;
}
.mobile-sheet__grip--preference { height: 28px; }
.mobile-sheet__header--preference {
  padding-top: 0;
  padding-right: var(--sheet-heading-right, 20px);
  padding-left: var(--sheet-left, 24px);
  padding-bottom: 13px;
  border-bottom-width: 0;
}
/* Vapor has no ::before. Keep the glass tint over the opaque sheet and
   the footer hairline inside the same gutters as the web GlassSheet. */
.mobile-sheet__grip--form, .mobile-sheet__header--form, .mobile-sheet__body--form {
  background-color: rgba(125,128,142,.05);
}
.mobile-sheet__body--form {
  --mobile-evidence-add-inner-height: 46px;
  --mobile-evidence-add-label-size: var(--mobile-type-heading, 15px);
}
.mobile-sheet__footer--form {
  position: relative;
  padding-left: var(--sheet-left, 24px);
  padding-right: var(--sheet-right, 24px);
  padding-top: var(--sheet-footer-top, 12px);
  padding-bottom: var(--sheet-footer-bottom, 18px);
  border-top-width: 0;
}
.mobile-sheet__footer-rule {
  position: absolute;
  top: 0;
  left: var(--sheet-left, 24px);
  right: var(--sheet-right, 24px);
  height: 1px;
  background-color: var(--mobile-workspace-ink, #172033);
  opacity: .12;
  pointer-events: none;
}
.mobile-sheet__close--preference.mobile-action {
  width: 44px;
  height: 44px;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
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
/* #ifdef APP-HARMONY || APP-ANDROID */
.mobile-sheet__header--form { padding-bottom: var(--sheet-heading-bottom, 10px); }
/* #ifdef APP-ANDROID */
.mobile-sheet__header--paired {
  padding-right: var(--sheet-right, 24px);
  padding-bottom: 0;
  overflow: visible;
}
/* #endif */
.mobile-sheet__header--without-grip { padding-top: 12px; }
.mobile-sheet__header--pending { padding-top: 28px; }
/* #endif */
.mobile-sheet__toolbar--controls { padding-top: var(--mobile-space-1, 4px); }
.mobile-sheet__toolbar--form {
  padding-top: 8px;
  padding-bottom: 10px;
  padding-left: var(--sheet-left, 24px);
  padding-right: var(--sheet-right, 24px);
  background-color: rgba(125,128,142,.05);
}
.mobile-sheet__toolbar--search { padding: 6px 20px 0; }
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
