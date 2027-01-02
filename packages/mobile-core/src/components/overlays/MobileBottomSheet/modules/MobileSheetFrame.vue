<script setup lang="ts">
import { useDisplaySettings } from '../../../../stores/appearance/display-settings'
import { popupPositionStyle, popupScrimStyle } from '../../../../utils/layout/popup-presentation'
import { computed, nextTick, ref, watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { onBackPress } from '@dcloudio/uni-app'
import { useNativeOverlayPresentation } from '../../../../composables/overlays/overlay-identity'
// #endif
// #ifdef H5
import { onBeforeUnmount, shallowRef } from 'vue'
import { activateActionKey, preventActionKey } from '../../../../utils/forms/action-keyboard'
import { popupGap } from '../../../../utils/glass/motion/glass-select-motion'
import { glassRenderer } from '../../../../utils/glass/web/render/web-glass-provider'
import WdRootPortal from '@wot-ui/ui/components/wd-root-portal/wd-root-portal.vue'
import { useOverlayScrollLock } from '../../../../composables/overlays/overlay-scroll'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{
  pullShade?: { opacity?: number; transitionDuration?: string }
  open: boolean
  rootPortal?: boolean
  zIndex: number
  panelStyle: string
  lockScroll: boolean
  dismissible: boolean
  glass?: boolean
  anchorId?: string
  drawer?: boolean
  picker?: boolean
  opening?: 'stretch'|'morph'|'grow'
  resizable?: boolean
  snap: number
  snapPoints: number[]
}>()
const emit = defineEmits<{ 'update:snap': [value: number]; dismiss: []; 'after-enter': []; 'after-leave': [] }>()
const display = useDisplaySettings()
const enterDuration = computed(() => props.drawer ? 540 : 300)
const leaveDuration = computed(() => props.drawer ? 128 : 200)
// #ifdef APP && VUE3-VAPOR
const { host: nativeOverlayHost, presented: nativePresented, zIndex: nativeZIndex, handleBack: handleOverlayBack } = useNativeOverlayPresentation(() => props.open, () => props.zIndex)
watch(nativePresented, async (open, previous) => {
  if (!open && previous === undefined) return
  await nextTick()
  if (open !== nativePresented.value) return
  if (open) emit('after-enter')
  else emit('after-leave')
}, { immediate: true })
onBackPress(() => handleOverlayBack(dismiss))
// #endif

function dismiss() {
  if (props.open && props.dismissible) emit('dismiss')
}

function popupPortal(requested?: boolean) {
  // #ifdef APP && VUE3-VAPOR
  // Native rendering uses the workspace root Teleport target above.
  return false
  // #endif
  return requested
}

// #ifdef H5
const mounted = ref(false)
// A page-level portal cannot cover a drawer in the browser top layer.
// Keep the anchor and its menu in the same modal focus boundary, and
// promote only the menu frame so it escapes the drawer's scroll clip.
const inDrawer = ref(false)
function drawerMenuHost() {
  return inDrawer.value ? elementOf(surface.value)?.parentElement : undefined
}
const presented = ref(false)
const raised = ref(false)
const surface = ref<ElementTarget>()
const placement = ref('')
let popup: ReturnType<typeof glassRenderer.popup>
function releasePopup() {
  popup?.remove()
  popup = undefined
}
onBeforeUnmount(releasePopup)
// The Vue kit and the accessible fallback share the parent's snap state.
const dragging = ref(false)
const dragHeight = ref(0)
const expanded = computed(() => props.snap === props.snapPoints[props.snapPoints.length - 1])
const height = computed(() => dragging.value ? dragHeight.value + 'px' : props.snap * 100 + 'dvh')
let startY = 0, startHeight = 0, startTime = 0
function cycle() {
  if (!props.dismissible || !props.open) return
  emit('update:snap', props.snapPoints[(props.snapPoints.indexOf(props.snap) + 1) % props.snapPoints.length])
}
// Only the grip captures a gesture. Inner lists keep their normal scrolling.
function resizeStart(event: TouchEvent) {
  if (!props.open || !props.dismissible || event.touches.length !== 1) return
  startY = event.touches[0].clientY
  startHeight = elementOf(surface.value)?.offsetHeight || 0
  startTime = Date.now()
  dragHeight.value = startHeight
  dragging.value = true
}
function resizeMove(event: TouchEvent) {
  if (!dragging.value || !event.touches.length) return
  const size = startHeight + startY - event.touches[0].clientY
  const limit = props.snapPoints[props.snapPoints.length - 1] * window.innerHeight
  dragHeight.value = Math.max(100, Math.min(limit, size))
}
function resizeEnd(event: TouchEvent) {
  if (!dragging.value) return
  dragging.value = false
  if (!props.dismissible || !event.changedTouches.length) return
  const dy = event.changedTouches[0].clientY - startY
  if (Math.abs(dy) < 8) return cycle()
  const fraction = (startHeight - dy) / window.innerHeight
  if (fraction < props.snapPoints[0] * .68 || (dy > 60 && dy / Math.max(1, Date.now() - startTime) > 1.3)) return dismiss()
  emit('update:snap', props.snapPoints.reduce((a, b) => Math.abs(b - fraction) < Math.abs(a - fraction) ? b : a))
}
// GlassMenuSubContent fades beside its row. It never grows out of the trigger.
const branchParent = shallowRef<HTMLElement | null>(null)
const frameDuration = computed(() => branchParent.value
  ? (raised.value ? 150 : 100)
  : (raised.value ? enterDuration.value : leaveDuration.value))
function resetBranch() {
  branchParent.value?.style.removeProperty('translate')
  branchParent.value = null
}
onBeforeUnmount(resetBranch)
function positionMenu() {
  const target = props.anchorId && document.getElementById(props.anchorId)
  const menu = elementOf(surface.value)
  placement.value = ''
  if (!target || !menu) return
  // The icon inside a grouped lens sways on press. Position against the
  // stable outer shell, matching the host used by the popup renderer.
  const shell = target.closest<HTMLElement>('.glass-menu[data-glass-anchor]')
  const rect = (shell ?? target).getBoundingClientRect()
  const select = target.dataset.mobilePopup === 'select'
  const dropdown = target.hasAttribute('data-dropdown')
  const centered = props.opening === 'morph'
  if ((centered && !dropdown) || select) {
    // Root portals lose the typography inherited by the trigger.
    const style = getComputedStyle(target)
    menu.style.setProperty('--glass-anchor-font',style.fontFamily)
    menu.style.setProperty('--glass-anchor-ink',style.color)
  }
  const compact = dropdown || props.opening === 'grow'
  // At 320px keep room for two panels, an 8px gap and both screen edges.
  const branchRoot = compact && menu.querySelector('[data-glass-branch]')
  const limit = branchRoot ? Math.max(148,window.innerWidth-164) : window.innerWidth-32
  // The React popup's matchWidth follows the field even in two-column
  // forms. Position and draw with the same width, including narrow fields.
  const width = Math.min(limit,select ? target.offsetWidth : compact ? (Number(target.dataset.menuWidth) || 176) : centered ? 288 : 200, window.innerWidth - 32)
  // The bottom-sheet header disappears once the compact layout is applied.
  // Exclude it on the first pass, then track wrapped labels and submenu height.
  const header = centered && !dropdown ? null : menu.querySelector<HTMLElement>('.mobile-sheet__header')
  const size = menu.offsetHeight - (header?.offsetHeight ?? 0)
  // GlassMenuSubContent is offset 14px from the row (6px inset), -6px
  // vertically. Keep both cards on-screen when neither side has enough space.
  const parent = branchParent.value
  if (parent) {
    const edge = window.innerWidth >= 392 ? 16 : 8
    const available = window.innerWidth - edge*2
    const w = Math.min(width,Math.max(140,available-parent.offsetWidth-8))
    const base = parent.offsetLeft
    const onLeft = base+parent.offsetWidth+8+w > window.innerWidth-edge && base >= edge+8+w
    const x = onLeft ? base-8-w : Math.min(base+parent.offsetWidth+8,window.innerWidth-edge-w)
    const dx = onLeft ? 0 : Math.min(0,Math.max(edge-base,x-8-parent.offsetWidth-base))
    parent.style.translate = dx+'px 0'
    const y = Math.max(16,Math.min(rect.top-6,window.innerHeight-size-16))
    placement.value = 'inset:auto;top:'+y+'px;left:'+x+'px;width:'+w+'px;margin:0;border-radius:24px;transform-origin:'+(onLeft?'right':'left')+' top;'
    return
  }
  // A compact searchable select has a 40px input, a 1px rule and three
  // 6px insets. Shorten its scrolling list before switching to a sheet.
  // Pick the side using the unfiltered height so typing cannot flip it.
  const search = select && !!menu.querySelector('.mobile-select__option-list--search')
  const gap = props.opening === 'grow' ? 8 : select && !search ? popupGap : 12
  const below = rect.bottom + gap
  const searchChrome = 40 + 1 + 3 * 6
  const lowerRoom = window.innerHeight - 24 - Math.max(48, below)
  const upperEdge = Math.min(rect.top - gap, window.innerHeight - 24)
  const upperRoom = upperEdge - 48
  const searchBelow = lowerRoom >= searchChrome + 288 || lowerRoom >= upperRoom
  const searchRoom = Math.floor(searchBelow ? lowerRoom : upperRoom)
  if (search && searchRoom < searchChrome + 2 * 40) { releasePopup(); return }
  const side = target.dataset.side
  const right = rect.right + gap
  const leftEdge = rect.left - width - gap
  const fitsLeft = leftEdge >= 16
  const fitsRight = right + width <= window.innerWidth - 16
  const sideways = (side === 'left' || side === 'right') && (fitsLeft || fitsRight)
  const top = search ? (searchBelow ? Math.max(48,below) : upperEdge - Math.min(size,searchRoom))
    : sideways ? Math.min(Math.max(48, rect.top+(rect.height-size)/2), window.innerHeight-size-24)
    : side === 'top' && rect.top-size-gap >= 48 ? rect.top-size-gap
    : centered ? Math.min(Math.max(48, rect.top + (rect.height - size) / 2), window.innerHeight - size - 24)
    : below + size < window.innerHeight - 24 ? Math.max(48, below) : rect.top - size - gap
  if (top < 48 || width < (select ? 44 : branchRoot ? 148 : compact ? 176 : 200)) { releasePopup(); return }
  const start = sideways ? ((side==='right' && fitsRight) || !fitsLeft ? right : leftEdge)
    : target.dataset.glassAlign === 'end' ? rect.right - width : rect.left + (rect.width - width) / 2
  // Keep the panel edge on a physical pixel at odd viewport widths.
  const dpr = window.devicePixelRatio || 1
  // The grouped dropdown centres on the whole lens. UI SDK's default
  // collisionPadding leaves 8px before clamping that centre to the screen.
  const margin = shell && centered && dropdown ? 8 : 16
  const left = Math.max(margin, Math.min(Math.round(start * dpr) / dpr, window.innerWidth - width - margin))
  const origin = Math.max(24,Math.min(width - 24,rect.left + rect.width / 2 - left))
  const shift = top >= below ? -rect.height / 2 - gap : rect.height / 2 + gap
  const listHeight = search ? '--glass-select-list-height:' + Math.min(288,searchRoom-searchChrome) + 'px;' : ''
  placement.value = listHeight + '--glass-origin:' + origin + 'px;--glass-shift:' + shift + 'px;--glass-edge:' + (top >= below ? '0%' : '100%') + ';inset:auto;top:' + top + 'px;left:' + left + 'px;width:' + width
    + 'px;margin:0;border-radius:' + (centered && !dropdown ? 26 : 24) + 'px;transform-origin:' + (top >= below ? 'var(--glass-origin) top;' : 'var(--glass-origin) bottom;')
}

useOverlayScrollLock(() => (props.open || presented.value) && props.lockScroll)

watch(() => props.open, async (open, _, onCleanup) => {
  if (typeof window === 'undefined' || (!open && !presented.value)) return
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => {
    cancelled = true
    clearTimeout(timer)
  })

  if (open && !presented.value) {
    placement.value = ''
    dragging.value = false
    const anchor = props.anchorId && document.getElementById(props.anchorId)
    if (anchor && anchor.hasAttribute('data-glass-branch')) {
      branchParent.value = anchor.closest<HTMLElement>('.mobile-sheet-frame--menu .mobile-sheet-frame__surface')
    }
    inDrawer.value = !!(anchor && 'showPopover' in HTMLElement.prototype && anchor.closest('.glass-sheet'))
    mounted.value = true
    presented.value = true
    await nextTick()
    if (cancelled) return
    const host = drawerMenuHost()
    if (host?.isConnected && !host.matches(':popover-open')) host.showPopover()
    // Establish the offscreen starting position only for a newly shown sheet.
    elementOf(surface.value)?.getBoundingClientRect()
  }
  // A search picker opened with a visible keyboard starts without an anchor.
  if (open && (props.anchorId || props.opening === 'stretch')) {
    let observer: ResizeObserver | undefined
    let restore: ReturnType<typeof setTimeout> | undefined
    const attachMenu = async () => {
      restore = undefined
      positionMenu()
      await nextTick()
      if (cancelled || !placement.value || !props.anchorId) return
      const anchor = document.getElementById(props.anchorId)
      const panel = elementOf(surface.value)
      if (!anchor || !panel) return
      if (typeof ResizeObserver !== 'undefined') {
        observer ??= new ResizeObserver(() => { if (placement.value) positionMenu() })
        observer.observe(panel)
      }
      if (!branchParent.value && props.glass && !popup?.reopen()) popup = glassRenderer.popup(anchor, panel)
    }
    // A searchable picker drops its anchor while the keyboard is up. On
    // browsers that resize only visualViewport, window.resize never fires.
    // Keep the input mounted and let the sheet's visible bounds take over.
    const stopAnchor = watch(() => props.anchorId, id => {
      clearTimeout(restore)
      restore = undefined
      observer?.disconnect()
      releasePopup()
      placement.value = ''
      // Blur can precede the click on an option. Don't move the row between
      // touch-down and activation, or during the closing keyboard animation.
      if (id) restore = setTimeout(attachMenu, 200)
    }, { flush: 'post' })
    const resizeMenu = () => {
      if (!props.anchorId || restore !== undefined) return
      if (placement.value) positionMenu()
      // A short window can fall back to a sheet without changing anchorId.
      // Restore its lens and observer when there is room again.
      else void attachMenu()
    }
    window.addEventListener('resize', resizeMenu)
    onCleanup(() => {
      stopAnchor()
      clearTimeout(restore)
      observer?.disconnect()
      window.removeEventListener('resize', resizeMenu)
    })
    if (props.anchorId) await attachMenu()
    if (cancelled) return
  }
  raised.value = open

  const finish = () => {
    if (cancelled || open !== props.open) return
    clearTimeout(timer)
    if (open) emit('after-enter')
    else {
      // Keep both panels aligned through the fade, including a rapid reopen.
      resetBranch()
      releasePopup()
      const host = drawerMenuHost()
      if (host?.matches(':popover-open')) host.hidePopover()
      presented.value = false
      emit('after-leave')
    }
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await nextTick()
    finish()
  } else if (!open && popup?.close(finish)) {
    // The engine ends the hold animation once the glass rejoins its anchor.
    // A suspended renderer must still release the portal and its scroll lock.
    timer = setTimeout(finish, 850)
  } else {
    timer = setTimeout(finish, frameDuration.value)
  }
}, { immediate: true })
// #endif
</script>

<template>
  <!-- #ifdef H5 -->
  <component :is="rootPortal && !inDrawer ? WdRootPortal : 'div'" v-if="mounted">
    <view v-show="presented" :popover="inDrawer ? 'manual' : undefined" class="mobile-sheet-frame" :class="{ 'mobile-sheet-frame--raised': raised, 'mobile-sheet-frame--menu': !!placement, 'mobile-sheet-frame--branch': !!branchParent, 'mobile-sheet-frame--drawer':drawer && !placement, 'mobile-sheet-frame--picker':picker && !placement, 'mobile-sheet-frame--stretch': placement && opening === 'stretch', 'mobile-sheet-frame--morph': placement && opening === 'morph', 'mobile-sheet-frame--grow': placement && opening === 'grow' && !branchParent, 'mobile-sheet-frame--resize': resizable, 'mobile-sheet-frame--dragging': dragging, 'mobile-sheet-frame--soft': !!display, 'mobile-sheet-frame--ultra': display?.settings.glass === '极致' }"
      :style="{ zIndex, '--mobile-sheet-motion-duration': frameDuration + 'ms' }"
      :inert="!open || undefined">
      <view class="mobile-sheet-frame__scrim" :style="pullShade" aria-hidden="true" @click="dismiss" />
      <view ref="surface" class="wd-popup wd-popup--bottom mobile-sheet-frame__surface"
        :class="{ 'mobile-sheet-frame__surface--glass': glass && display?.settings.glass !== '无' }"
        :style="panelStyle + ';' + placement + (resizable ? 'height:' + height + ';' : '')">
        <view v-if="resizable" class="mobile-sheet-grip" role="button" :aria-label="expanded ? '收起面板' : '展开面板'"
          :aria-expanded="expanded" :aria-disabled="!dismissible" :tabindex="dismissible ? 0 : -1"
          @keydown="preventActionKey" @keyup="activateActionKey($event, cycle)"
          @touchstart="resizeStart" @touchmove.stop.prevent="resizeMove"
          @touchend.prevent="resizeEnd" @touchcancel="dragging = false" @click="cycle">
          <view class="mobile-sheet-grip__mark" />
        </view>
        <slot />
      </view>
    </view>
  </component>
  <!-- #endif -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  <Teleport v-if="nativePresented" :to="nativeOverlayHost?.selector || ''" :disabled="!nativeOverlayHost">
  <view class="mobile-native-sheet-frame" :style="{ zIndex: nativeZIndex }">
    <view class="mobile-native-sheet-frame__scrim" aria-hidden="true" @click="dismiss" @touchmove.stop.prevent />
    <view class="mobile-native-sheet-frame__surface" :style="panelStyle"><slot /></view>
  </view>
  </Teleport>
  <!-- #endif -->
  <!-- #ifndef H5 || APP && VUE3-VAPOR -->
  <wd-popup :model-value="open" position="bottom" :custom-class="drawer ? 'mobile-bottom-drawer' : ''" :root-portal="popupPortal(rootPortal)" :z-index="zIndex"
    :duration="open ? enterDuration : leaveDuration" :lock-scroll="lockScroll"
    :close-on-click-modal="dismissible" :custom-style="popupPositionStyle('bottom') + panelStyle"
    :modal-style="popupScrimStyle()"
    @update:model-value="dismiss" @after-enter="emit('after-enter')" @after-leave="emit('after-leave')">
    <slot />
  </wd-popup>
  <!-- #endif -->
</template>

<style scoped>
/* #ifdef APP && VUE3-VAPOR */
.mobile-native-sheet-frame { display: flex; flex-direction: column; position: fixed; left: 0; top: 0; right: 0; bottom: 0; justify-content: flex-end; align-items: center; }
.mobile-native-sheet-frame__scrim { position: absolute; left: 0; top: 0; right: 0; bottom: 0; background-color: rgba(0,0,0,.55); }
.mobile-native-sheet-frame__surface { position: relative; width: 100%; }
/* #endif */
/* #ifdef H5 */
.mobile-sheet-frame {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.mobile-sheet-frame[popover] {
  width: auto;
  height: auto;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
}
.mobile-sheet-frame__scrim {
  position: absolute;
  inset: 0;
  background: var(--wot-overlay-bg, rgb(0 0 0 / 55%));
  opacity: 0;
  transition: opacity var(--mobile-sheet-motion-duration) ease;
}
.mobile-sheet-frame__surface {
  position: absolute;
  inset-inline: 0;
  bottom: 0;
  max-height: 100%;
  transform: translateY(100%);
  transition: transform var(--mobile-sheet-motion-duration) cubic-bezier(.4, 0, 1, 1);
}
/* Body portals do not match workbench ancestor selectors. Scope the material
   to the frame itself and use the opener's shared theme roles. */
.mobile-sheet-frame__surface--glass :deep(.mobile-sheet__close.mobile-action) {
  border-radius: 50%;
  background-color: var(--mobile-workspace-canvas, var(--mobile-workspace-surface));
}
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .mobile-sheet-frame__surface--glass {
    --mobile-sheet-frame-fill: var(--mobile-glass-rail, var(--mobile-workspace-surface, #fff));
    --mobile-sheet-content-fill: transparent;
    box-shadow: inset 0 0 0 1px var(--mobile-glass-line, var(--mobile-workspace-line)),
      var(--mobile-glass-shadow, 0 8px 24px rgb(0 0 0 / 16%));
    -webkit-backdrop-filter: blur(16px) saturate(1.2);
    backdrop-filter: blur(16px) saturate(1.2);
  }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
  .mobile-sheet-frame__surface--glass {
    --mobile-sheet-frame-fill: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface, #fff)));
    --mobile-sheet-content-fill: var(--mobile-sheet-surface);
    box-shadow: none;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
.mobile-sheet-frame--raised .mobile-sheet-frame__scrim {
  opacity: 1;
  pointer-events: auto;
}
.mobile-sheet-frame--soft .mobile-sheet-frame__scrim { background: rgb(0 0 0 / 32%); }
@media (prefers-reduced-transparency: no-preference) and (prefers-contrast: no-preference) {
  .mobile-sheet-frame--ultra .mobile-sheet-frame__surface--glass {
    backdrop-filter: blur(24px) saturate(165%);
  }
}
.mobile-sheet-frame--raised .mobile-sheet-frame__surface {
  transform: translateY(0);
  transition-timing-function: cubic-bezier(.32, .72, 0, 1);
  pointer-events: auto;
}
/* GlassPopup's GOOEY spring, sampled from stepSpring at 5% intervals.
   The bottom edge replaces the field as the origin. Clamp the return
   at the first crossing so the sheet cannot bounce back into view. */
@media (prefers-reduced-motion:no-preference) {
  .mobile-sheet-frame--drawer .mobile-sheet-frame__surface {
    transform-origin:center bottom;
    transition-timing-function:cubic-bezier(.21,.06,.32,1);
    transition-timing-function:linear(0,0.0128,0.0473,0.0981,0.1605,0.2307,0.3052,0.3814,0.457,0.5302,0.5999,0.6649,0.7246,0.7787,0.8271,0.8696,0.9065,0.9381,0.9646,0.9865,1);
  }
  .mobile-sheet-frame--drawer:not(.mobile-sheet-frame--raised) .mobile-sheet-frame__surface {
    /* Preserve horizontal spacing while the engine measures neighbouring
       buttons. A scaled gap below COHESION.reachMax merges their edges. */
    transform:translateY(100%) scaleY(.66);
  }
  .mobile-sheet-frame--drawer.mobile-sheet-frame--raised .mobile-sheet-frame__surface {
    transition-timing-function:cubic-bezier(.22,.35,.22,1);
    transition-timing-function:linear(0,0.0369,0.1222,0.2284,0.3392,0.4453,0.5417,0.6264,0.6991,0.7603,0.8111,0.8529,0.8869,0.9144,0.9364,0.954,0.968,0.9791,0.9878,0.9946,1);
  }
  .mobile-sheet-frame--drawer :deep(.mobile-sheet__body) {
    opacity:0;
    transition:opacity 100ms ease;
  }
  .mobile-sheet-frame--drawer.mobile-sheet-frame--raised :deep(.mobile-sheet__body) {
    opacity:1;
    transition:opacity 220ms ease 297ms;
  }
}
.mobile-sheet-frame--picker :deep(.mobile-time-wheel__web) {
  background:transparent;
  border-radius:18px;
}
.mobile-sheet-frame--picker :deep(.mobile-search--liquid) {
  border:0; border-radius:999px; min-height:46px; background:var(--lens-panel);
  box-shadow:inset 0 1px 4px rgb(0 0 0 / 8%),0 3px 9px rgb(0 0 0 / 7%);
}
.mobile-sheet-frame--picker :deep(.mobile-search--liquid[data-glass-paint]) { background:transparent; box-shadow:none; }
.mobile-sheet-frame--picker :deep(.mobile-city-picker__city),
.mobile-sheet-frame--picker :deep(.mobile-city-picker__locate) { border-radius:16px; }
.mobile-sheet-frame--picker :deep(.mobile-city-picker__city.is-selected) {
  background:color-mix(in srgb,var(--mobile-workspace-ink) 8%,transparent); color:var(--mobile-workspace-ink);
}
.mobile-sheet-frame--picker :deep(.mobile-calendar__actions),
.mobile-sheet-frame--picker :deep(.mobile-time__actions) { padding-block:0; }
/* Keep the reference row on desktop. Give touch lists distinct hit
   areas so a tap near an edge never triggers the neighbouring row. */
@media (any-pointer:coarse) {
  .mobile-sheet-frame--menu { --mobile-glass-menu-row: max(44px, var(--mobile-touch-min, 44px)); }
}
.mobile-sheet-frame--menu .mobile-sheet-frame__scrim { background: transparent; }
.mobile-sheet-frame--menu .mobile-sheet-frame__surface {
  opacity: 0;
  box-shadow: 0 8px 36px #10182026;
  transform: scale(.94);
  transition: transform 180ms ease-out, opacity 150ms ease;
}
.mobile-sheet-frame--menu.mobile-sheet-frame--raised .mobile-sheet-frame__surface { opacity: 1; transform: scale(1); }
/* The popup owns each row's opacity. Uni's fixed disabled and pressed
   states otherwise reveal text too early or dim it twice during closing. */
.mobile-sheet-frame--menu [data-glass-popup] :deep([data-glass-item][aria-disabled="true"]) {
  --glass-base:.4;
}
.mobile-sheet-frame--menu .mobile-sheet-frame__surface[data-glass-popup]:not([data-glass-off]) :deep(.mobile-action[data-glass-item]) {
  opacity:calc(var(--glass-base,1) * var(--glass-in,1));
}
.mobile-sheet-frame--menu .mobile-sheet-frame__surface[data-glass-popup]:not([data-glass-off]) {
  --mobile-sheet-content-fill:transparent;
  background:transparent !important;
  transform:none !important;
  opacity:1;
  transition:none !important;
  box-shadow:none !important;
  -webkit-backdrop-filter:none !important;
  backdrop-filter:none !important;
  &::before { display:none; }
}
@supports (backdrop-filter:blur(1px)) {
  @media not ((prefers-reduced-transparency:reduce) or (prefers-contrast:more) or (forced-colors:active)) {
    .mobile-sheet-frame--picker .mobile-sheet-frame__surface--glass,
    .mobile-sheet-frame--menu .mobile-sheet-frame__surface--glass {
      --mobile-sheet-frame-fill:var(--lens-panel,var(--mobile-workspace-surface));
      -webkit-backdrop-filter:blur(10.25px) saturate(150%);
      backdrop-filter:blur(10.25px) saturate(150%);
      box-shadow:inset 0 0 0 .3px var(--lens-panel-line,transparent),var(--lens-panel-shadow,0 8px 36px #10182026);
    }
    /* Calendar digits and business options may sit above very bright or
       dark content. Keep the compact kit menu on its original surface. */
    .mobile-sheet-frame--picker .mobile-sheet-frame__surface--glass,
    .mobile-sheet-frame--menu .mobile-sheet-frame__surface--glass:has(.mobile-select__option-list:not(.mobile-select__option-list--dense)) {
      --mobile-sheet-frame-fill:color-mix(in srgb,var(--lens-panel) 40%,var(--mobile-workspace-surface));
    }
    .mobile-sheet-frame--picker .mobile-sheet-frame__surface--glass :deep(.mobile-sheet),
    .mobile-sheet-frame--picker .mobile-sheet-frame__surface--glass :deep(.mobile-sheet > :is(.mobile-sheet__header,.mobile-sheet__toolbar,.mobile-sheet__footer)) {
      background:transparent;
      box-shadow:none;
    }
    .mobile-sheet-frame--menu :deep(.mobile-sheet__body:has(.mobile-select__option-list,.glass-menu__list)) { height:auto !important; max-height:300px; }
    /* Keep the animated lens out of the scroll range. Size the content by
       its rows so longer menus still scroll in the outer uni-scroll-view. */
    .mobile-sheet-frame--menu :deep(.mobile-sheet__body .uni-scroll-view-content:has(.glass-menu__list)) {
      display: flow-root;
      height: auto !important;
      overflow: clip;
      overflow-anchor: none;
    }
    /* Group headings and separators need extra space for the last action. */
    .mobile-sheet-frame--menu :deep(.mobile-sheet__body:has(.glass-menu__group)) { max-height:min(360px, 100vh - 72px); }
    .mobile-sheet-frame--menu :deep(.mobile-select__option-list) { padding:6px; border-radius:18px; }
    .mobile-sheet-frame--menu :deep(.mobile-sheet__toolbar:has(.mobile-search--menu)) {
      padding: 6px 20px 0;
      border-bottom: 0;
      background: transparent;
      backdrop-filter: none;
    }
    .mobile-sheet-frame--menu :deep(.mobile-sheet__body:has(.mobile-select__option-list--search)) {
      max-height: var(--glass-select-list-height,288px);
      margin-bottom: 6px;
    }
    .mobile-sheet-frame--menu :deep(.mobile-select__option-list--search.mobile-select__option-list) { padding-block: 0; }
    .mobile-sheet-frame--menu :deep(.mobile-select__option) {
      min-height:var(--mobile-glass-menu-row,44px); padding:6px 14px; border:0; border-radius:16px;
      font-size:max(15px,var(--mobile-type-action,15px)); font-weight:500; color:var(--mobile-workspace-ink);
    }
    .mobile-sheet-frame--menu :deep(.mobile-select__option[disabled]) { opacity:.4; background:transparent; }
    .mobile-sheet-frame--menu :deep(.mobile-select__option--selected) { font-weight:600; }
    /* Touch has no persistent hover. Reopening restores the selected row. */
    .mobile-sheet-frame--menu [data-glass-tone="dark"] { --glass-option-highlight:rgb(255 255 255 / 12%); }
    .mobile-sheet-frame--picker :deep(.mobile-select__option--selected:not([disabled])),
    .mobile-sheet-frame--menu :deep(.mobile-select__option--selected:not([disabled])),
    .mobile-sheet-frame--menu :deep(.mobile-select__option[data-highlighted]),
    .mobile-sheet-frame--menu :deep(.mobile-select__option:is(:focus-visible,:active):not([disabled])) {
      background-color:var(--glass-option-highlight,rgb(0 0 0 / 8%)) !important;
      color:var(--mobile-workspace-ink);
    }
    /* The compact select uses the moving row highlight as its focus cue.
       The trigger and high-contrast modes retain their separate outlines. */
    .mobile-sheet-frame--menu :deep(.mobile-select__option-list--dense .mobile-action.mobile-select__option:focus-visible) {
      outline: none;
    }
    .mobile-sheet-frame--menu :deep(.mobile-select__option-list--search .mobile-select__option--selected:not([data-highlighted])),
    .mobile-sheet-frame--menu :deep(.mobile-select__option-list:has(.mobile-select__option:focus-visible:not(.mobile-select__option--selected)) .mobile-select__option--selected) {
      background-color:transparent !important;
    }
    @media (hover:hover) {
      .mobile-sheet-frame--menu :deep(.mobile-select__option-list:has(.mobile-select__option:hover:not([disabled])) .mobile-select__option:not(:hover):not(:focus-visible)) {
        background-color:transparent !important;
      }
      .mobile-sheet-frame--menu :deep(.mobile-select__option:hover:not([disabled])) {
        background-color:var(--glass-option-highlight,rgb(0 0 0 / 8%)) !important;
      }
    }
  }
}
@media (prefers-reduced-motion:no-preference) {
  .mobile-sheet-frame--menu .mobile-sheet-frame__surface--glass {
    transition: transform .28s cubic-bezier(.23,1.14,.4,1), opacity .16s, border-radius .27s;
  }
  .mobile-sheet-frame--stretch:not(.mobile-sheet-frame--raised) .mobile-sheet-frame__surface--glass {
    transform:translateY(var(--glass-shift)) scale(.64,.13);
  }
  .mobile-sheet-frame--morph:not(.mobile-sheet-frame--raised) .mobile-sheet-frame__surface--glass {
    transform:translateY(var(--glass-shift)) scale(.8,.21);
    border-radius:48px !important;
  }
  .mobile-sheet-frame--grow:not(.mobile-sheet-frame--raised) .mobile-sheet-frame__surface--glass {
    transform:translateY(var(--glass-shift)) scale(.16);
  }
  .mobile-sheet-frame--branch .mobile-sheet-frame__surface {
    opacity:0;
    transform:scale(.97);
    transition-property:opacity,transform;
    transition-duration:var(--mobile-sheet-motion-duration);
    transition-timing-function:cubic-bezier(.23,1,.32,1);
  }
  .mobile-sheet-frame--stretch.mobile-sheet-frame--raised .mobile-sheet-frame__surface--glass::before {
    content:''; position:absolute; left:var(--glass-origin); top:calc(var(--glass-edge) - 18px);
    width:44px; height:36px; border-radius:50%; pointer-events:none;
    background:var(--mobile-sheet-frame-fill); animation:glass-bridge .34s ease-out forwards;
  }
  @keyframes glass-bridge {
    from { transform:translate(-50%,var(--glass-shift)) scale(1.8,1); }
    to { transform:translate(-50%,0) scale(.05,1.2); opacity:0; }
  }
}
.mobile-sheet-frame--resize .mobile-sheet-frame__surface {
  display: flex;
  flex-direction: column;
  transition-property: transform, height;
  /* Focusing a field must only scroll the body. A hidden overflow ancestor
     can still be scrolled by the browser and take the grip off screen. */
  overflow-anchor: none;
}
@supports (overflow: clip) {
  .mobile-sheet-frame--resize .mobile-sheet-frame__surface { overflow: clip !important; }
}
.mobile-sheet-frame--dragging .mobile-sheet-frame__surface { transition: none; }
.mobile-sheet-frame--resize :deep(.mobile-sheet) { flex: 1; min-height: 0; }
.mobile-sheet-frame--resize :deep(.mobile-sheet__body) { flex: 1; height: 0; }
.mobile-sheet-grip {
  display: flex; justify-content: center; align-items: center; flex: none;
  width: 100%; height: 44px; margin: 0 0 -12px; padding: 0;
  background: transparent; border: none; touch-action: none;
}
.mobile-sheet-grip[aria-disabled="false"] { cursor: pointer; }
.mobile-sheet-grip:focus-visible { outline: none; }
.mobile-sheet-grip:focus-visible .mobile-sheet-grip__mark {
  opacity: 1;
  outline: 2px solid var(--mobile-workspace-focus, currentColor);
  outline-offset: 3px;
}
.mobile-sheet-grip__mark { width: 40px; height: 5px; border-radius: 3px; background-color: var(--mobile-workspace-ink, currentColor); opacity: .26; }
@media (prefers-reduced-motion: reduce) {
  .mobile-sheet-frame--branch .mobile-sheet-frame__surface {
    transform:none;
    transition:none;
  }
  .mobile-sheet-frame__scrim,
  .mobile-sheet-frame__surface {
    transition: none;
  }
}
/* #endif */
</style>

<!-- #ifdef MP-WEIXIN -->
<style>
/* Wot completes its lifecycle on transitionend. Keep the event when motion is reduced. */
@media (prefers-reduced-motion: reduce) {
  .mobile-bottom-drawer { transition-duration: 1ms !important; }
}
</style>
<!-- #endif -->
