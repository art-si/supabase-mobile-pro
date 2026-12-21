<script setup lang="ts">
import { useDisplaySettings } from '../display-settings'
import { popupPositionStyle, popupScrimStyle } from '../popup-presentation'
import { nextTick, ref, watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { onBackPress } from '@dcloudio/uni-app'
import { useNativeOverlayPresentation } from '../overlay-identity'
// #endif
// #ifdef H5
import { onBeforeUnmount } from 'vue'
import { glassRenderer } from '../web-glass-provider'
import WdRootPortal from '@wot-ui/ui/components/wd-root-portal/wd-root-portal.vue'
import { useOverlayScrollLock } from '../overlay-scroll'
import { elementOf, type ElementTarget } from '../form-focus'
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
  opening?: 'stretch'|'morph'|'grow'
  resizable?: boolean
}>()
const emit = defineEmits<{ dismiss: []; 'after-enter': []; 'after-leave': [] }>()
const display = useDisplaySettings()
const enterDuration = 300
const leaveDuration = 200
// #ifdef APP && VUE3-VAPOR
const { host: nativeOverlayHost, presented: nativePresented, zIndex: nativeZIndex, isTop: nativeIsTop } = useNativeOverlayPresentation(() => props.open, () => props.zIndex)
watch(nativePresented, async (open, previous) => {
  if (!open && previous === undefined) return
  await nextTick()
  if (open !== nativePresented.value) return
  if (open) emit('after-enter')
  else emit('after-leave')
}, { immediate: true })
onBackPress(() => {
  if (!props.open || !nativeIsTop()) return false
  dismiss()
  return true
})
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
const height = ref('')
const dragging = ref(false)
const expanded = ref(false)
let startY = 0
let startHeight = 0
let startTime = 0

// Only the grip captures a gesture. Inner lists keep their normal scrolling.
function resizeStart(event: TouchEvent) {
  if (!props.open || !props.dismissible || event.touches.length !== 1) return
  startY = event.touches[0].clientY
  startHeight = elementOf(surface.value)?.offsetHeight || 0
  startTime = Date.now()
  dragging.value = true
}
function resizeMove(event: TouchEvent) {
  if (!dragging.value || !event.touches.length) return
  const size = startHeight + startY - event.touches[0].clientY
  height.value = Math.max(100, Math.min(window.innerHeight * .92, size)) + 'px'
}
function settle(large: boolean) {
  dragging.value = false
  expanded.value = large
  height.value = large ? '90dvh' : '56.25dvh'
}
function resizeEnd(event: TouchEvent) {
  if (!dragging.value) return
  const dy = event.changedTouches[0].clientY - startY
  const speed = dy / Math.max(1, Date.now() - startTime)
  dragging.value = false
  if (!props.dismissible) return settle(expanded.value)
  if (dy > 60 && (!expanded.value || speed > 1.3) && (dy > window.innerHeight * .17 || speed > .75)) dismiss()
  else if (Math.abs(dy) < 8) settle(!expanded.value)
  else settle(dy < -42 || (expanded.value && dy < 42))
}
function positionMenu() {
  const target = props.anchorId && document.getElementById(props.anchorId)
  const menu = elementOf(surface.value)
  placement.value = ''
  if (!target || !menu) return
  const rect = target.getBoundingClientRect()
  const select = target.dataset.mobilePopup === 'select'
  const dropdown = target.hasAttribute('data-dropdown')
  const centered = props.opening === 'morph'
  const compact = dropdown || props.opening === 'grow'
  const width = Math.min(select ? Math.max(200, target.offsetWidth) : compact ? (Number(target.dataset.menuWidth) || 176) : centered ? 288 : 200, window.innerWidth - 32)
  // The bottom-sheet header disappears once the compact layout is applied.
  // Exclude it on the first pass, then track wrapped labels and submenu height.
  const header = centered && !dropdown ? null : menu.querySelector<HTMLElement>('.mobile-sheet__header')
  const size = menu.offsetHeight - (header?.offsetHeight ?? 0)
  const gap = props.opening === 'grow' ? 8 : 12
  const below = rect.bottom + gap
  const side = target.dataset.side
  const right = rect.right + gap
  const leftEdge = rect.left - width - gap
  const fitsLeft = leftEdge >= 16
  const fitsRight = right + width <= window.innerWidth - 16
  const sideways = (side === 'left' || side === 'right') && (fitsLeft || fitsRight)
  const top = sideways ? Math.min(Math.max(48, rect.top+(rect.height-size)/2), window.innerHeight-size-24)
    : side === 'top' && rect.top-size-gap >= 48 ? rect.top-size-gap
    : centered ? Math.min(Math.max(48, rect.top + (rect.height - size) / 2), window.innerHeight - size - 24)
    : below + size < window.innerHeight - 24 ? Math.max(48, below) : rect.top - size - gap
  if (top < 48 || width < (compact ? 176 : 200)) { releasePopup(); return }
  const start = sideways ? ((side==='right' && fitsRight) || !fitsLeft ? right : leftEdge)
    : target.dataset.glassAlign === 'end' ? rect.right - width : rect.left + (rect.width - width) / 2
  const left = Math.max(16, Math.min(start, window.innerWidth - width - 16))
  const origin = Math.max(24,Math.min(width - 24,rect.left + rect.width / 2 - left))
  const shift = top >= below ? -rect.height / 2 - gap : rect.height / 2 + gap
  placement.value = '--glass-origin:' + origin + 'px;--glass-shift:' + shift + 'px;--glass-edge:' + (top >= below ? '0%' : '100%') + ';inset:auto;top:' + top + 'px;left:' + left + 'px;width:' + width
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
    if (props.resizable) settle(false)
    mounted.value = true
    presented.value = true
    await nextTick()
    if (cancelled) return
    // Establish the offscreen starting position only for a newly shown sheet.
    elementOf(surface.value)?.getBoundingClientRect()
  }
  if (open && props.anchorId) {
    positionMenu()
    window.addEventListener('resize', positionMenu)
    let observer: ResizeObserver | undefined
    onCleanup(() => {
      observer?.disconnect()
      window.removeEventListener('resize', positionMenu)
    })
    await nextTick()
    if (cancelled) return
    const anchor = document.getElementById(props.anchorId)
    const panel = elementOf(surface.value)
    if (placement.value && anchor && panel) {
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => { if (placement.value) positionMenu() })
        observer.observe(panel)
      }
      if (props.glass && !popup?.reopen()) popup = glassRenderer.popup(anchor, panel)
    }
  }
  raised.value = open

  const finish = () => {
    if (cancelled || open !== props.open) return
    clearTimeout(timer)
    if (open) emit('after-enter')
    else {
      releasePopup()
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
    timer = setTimeout(finish, open ? enterDuration : leaveDuration)
  }
}, { immediate: true })
// #endif
</script>

<template>
  <!-- #ifdef H5 -->
  <component :is="rootPortal ? WdRootPortal : 'div'" v-if="mounted">
    <view v-show="presented" class="mobile-sheet-frame" :class="{ 'mobile-sheet-frame--raised': raised, 'mobile-sheet-frame--menu': !!placement, 'mobile-sheet-frame--stretch': placement && opening === 'stretch', 'mobile-sheet-frame--morph': placement && opening === 'morph', 'mobile-sheet-frame--grow': placement && opening === 'grow', 'mobile-sheet-frame--resize': resizable, 'mobile-sheet-frame--dragging': dragging, 'mobile-sheet-frame--soft': !!display, 'mobile-sheet-frame--ultra': display?.settings.glass === '极致' }"
      :style="{ zIndex, '--mobile-sheet-motion-duration': (raised ? enterDuration : leaveDuration) + 'ms' }"
      :inert="!open || undefined">
      <view class="mobile-sheet-frame__scrim" :style="pullShade" aria-hidden="true" @click="dismiss" />
      <view ref="surface" class="wd-popup wd-popup--bottom mobile-sheet-frame__surface"
        :class="{ 'mobile-sheet-frame__surface--glass': glass && display?.settings.glass !== '无' }"
        :style="panelStyle + ';' + placement + (resizable ? 'height:' + height + ';' : '')">
        <button v-if="resizable" class="mobile-sheet-grip" :aria-label="expanded ? '收起面板' : '展开面板'"
          :aria-expanded="expanded" :disabled="!dismissible" @touchstart="resizeStart" @touchmove.stop.prevent="resizeMove"
          @touchend.prevent="resizeEnd" @touchcancel="settle(expanded)" @click="settle(!expanded)">
          <view class="mobile-sheet-grip__mark" />
        </button>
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
  <wd-popup :model-value="open" position="bottom" :root-portal="popupPortal(rootPortal)" :z-index="zIndex"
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
.mobile-sheet-frame--menu .mobile-sheet-frame__scrim { background: transparent; }
.mobile-sheet-frame--menu .mobile-sheet-frame__surface {
  opacity: 0;
  box-shadow: 0 8px 36px #10182026;
  transform: scale(.94);
  transition: transform 180ms ease-out, opacity 150ms ease;
}
.mobile-sheet-frame--menu.mobile-sheet-frame--raised .mobile-sheet-frame__surface { opacity: 1; transform: scale(1); }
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
    .mobile-sheet-frame--menu .mobile-sheet-frame__surface--glass {
      --mobile-sheet-frame-fill:var(--lens-panel,var(--mobile-workspace-surface));
      backdrop-filter:blur(10.25px) saturate(150%);
      box-shadow:inset 0 0 0 .3px var(--lens-panel-line,transparent),var(--lens-panel-shadow,0 8px 36px #10182026);
    }
    .mobile-sheet-frame--menu :deep(.mobile-sheet__body:has(.mobile-select__option-list,.glass-menu__list)) { height:auto !important; max-height:300px; }
    /* Group headings and separators need extra space for the last action. */
    .mobile-sheet-frame--menu :deep(.mobile-sheet__body:has(.glass-menu__group)) { max-height:min(360px, 100vh - 72px); }
    .mobile-sheet-frame--menu :deep(.mobile-select__option-list) { padding:6px; border-radius:18px; }
    .mobile-sheet-frame--menu :deep(.mobile-select__tick) { display:none; }
    .mobile-sheet-frame--menu :deep(.mobile-select__option) {
      min-height:40px; padding:6px 14px; border:0; border-radius:16px;
      font-size:max(15px,var(--mobile-type-action,15px)); font-weight:500; color:var(--mobile-workspace-ink);
    }
    .mobile-sheet-frame--menu :deep(.mobile-select__option[disabled]) { opacity:.4; background:transparent; }
    .mobile-sheet-frame--menu :deep(.mobile-select__option--selected) { background:transparent; font-weight:600; }
    /* Selection changes weight. A blank select never highlights the first option. */
    .mobile-sheet-frame--menu [data-glass-tone="dark"] { --glass-option-highlight:rgb(255 255 255 / 12%); }
    .mobile-sheet-frame--menu :deep(.mobile-select__option:is(:focus-visible,:active):not([disabled])) {
      background:var(--glass-option-highlight,rgb(0 0 0 / 8%));
      color:var(--mobile-workspace-ink);
    }
    @media (hover:hover) {
      .mobile-sheet-frame--menu :deep(.mobile-select__option:hover:not([disabled])) {
        background:var(--glass-option-highlight,rgb(0 0 0 / 8%));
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
}
.mobile-sheet-frame--dragging .mobile-sheet-frame__surface { transition: none; }
.mobile-sheet-frame--resize :deep(.mobile-sheet) { flex: 1; min-height: 0; }
.mobile-sheet-frame--resize :deep(.mobile-sheet__body) { flex: 1; height: 0; }
.mobile-sheet-grip {
  display: flex; justify-content: center; align-items: center; flex: none;
  width: 100%; height: 44px; margin: 0 0 -12px; padding: 0;
  background: transparent; border: none; touch-action: none;
}
.mobile-sheet-grip::after { border: none; }
.mobile-sheet-grip__mark { width: 38px; height: 5px; border-radius: 3px; background-color: var(--mobile-workspace-muted); opacity: .48; }
@media (prefers-reduced-motion: reduce) {
  .mobile-sheet-frame__scrim,
  .mobile-sheet-frame__surface {
    transition: none;
  }
}
/* #endif */
</style>
