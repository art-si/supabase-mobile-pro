<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useOverlayFocus } from '../../../composables/overlays/overlay-focus'
import { useOverlayScrollLock } from '../../../composables/overlays/overlay-scroll'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'

const props = defineProps<{ images: readonly string[]; label: string; trigger: HTMLElement | null
  retrying?: boolean; refreshImage?: (page: number) => Promise<boolean> }>()
const index = defineModel<number>({ required: true })
const shown = computed(() => index.value >= 0 && index.value < props.images.length)
useOverlayScrollLock(() => shown.value)
const panel = ref<HTMLDialogElement>()
const stage = ref<HTMLElement>()
const failed = ref(false)
const loaded = ref(false)
const zoomed = ref(false)
const attempt = ref(0)
const url = computed(() => props.images[index.value])
let touch: { x: number; y: number } | undefined

function close() { index.value = -1 }

watch(shown, (open) => {
  if (open) panel.value?.showModal()
  else panel.value?.close()
}, { flush: 'post' })

useOverlayFocus(shown, { panel: () => panel.value, cancel: close, trigger: () => props.trigger })
watch(zoomed, (zoom) => {
  const viewport = stage.value
  if (!viewport) return
  // Center by scrolling. CSS centering an oversized image leaves the
  // leading half of its overflow outside the scrollable area.
  viewport.scrollTo(
    zoom ? (viewport.scrollWidth - viewport.clientWidth) / 2 : 0,
    zoom ? (viewport.scrollHeight - viewport.clientHeight) / 2 : 0,
  )
}, { flush: 'post' })
watch([index, url], () => {
  failed.value = false
  loaded.value = false
  zoomed.value = false
  attempt.value++
  stage.value?.scrollTo(0, 0)
})
function step(offset: number) {
  if (props.images.length > 1) index.value = (index.value + offset + props.images.length) % props.images.length
}
async function retry() {
  const page = index.value
  if (props.retrying) return
  const previous = url.value
  const retryControl = document.activeElement
  const hadFocus = panel.value?.contains(retryControl)
  const refreshed = props.refreshImage ? await props.refreshImage(page) : true
  await nextTick()
  if (index.value !== page) return
  const active = document.activeElement
  const restore = hadFocus && (active === retryControl || active === panel.value || active === document.body)
  if (!refreshed) {
    if (restore && retryControl instanceof HTMLElement) retryControl.focus({ preventScroll: true })
    return
  }
  if (url.value === previous) {
    failed.value = false
    loaded.value = false
    attempt.value++
  }
  if (restore) stage.value?.focus({ preventScroll: true })
}
function key(event: KeyboardEvent) {
  if (event.isComposing || zoomed.value) return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  step(event.key === 'ArrowLeft' ? -1 : 1)
}
function start(event: TouchEvent) {
  const finger = event.touches[0]
  touch = !zoomed.value && event.touches.length === 1 && finger ? { x: finger.clientX, y: finger.clientY } : undefined
}
// This stage owns horizontal page turns, not native scrolling or zoom.
// Otherwise Chrome can treat the swipe as a fling and suppress the next
// deliberate tap on a *different* control (for example Magnify).
function horizontal(finger: Touch | undefined, threshold: number) {
  if (!touch || !finger) return 0
  const dx = finger.clientX - touch.x
  return Math.abs(dx) > threshold && Math.abs(dx) > Math.abs(finger.clientY - touch.y) * 1.4 ? dx : 0
}
function move(event: TouchEvent) {
  if (event.touches.length !== 1) { touch = undefined; return }
  if (horizontal(event.touches[0], 8) && event.cancelable) event.preventDefault()
}
function end(event: TouchEvent) {
  const dx = horizontal(event.changedTouches[0], 48)
  touch = undefined
  if (!dx) return
  if (event.cancelable) event.preventDefault()
  step(dx < 0 ? 1 : -1)
}
</script>

<template>
  <dialog ref="panel" class="mobile-image-viewer" :aria-label="`预览${label}`" aria-modal="true"
    @cancel.prevent="close" @keydown="key">
    <template v-if="shown">
      <header class="mobile-image-viewer__bar">
        <div class="mobile-image-viewer__heading">
          <h2>{{ label }}</h2>
          <span class="mobile-image-viewer__count" role="status">{{ index + 1 }} / {{ images.length }}</span>
        </div>
        <MobileAction variant="icon" glass-material="tinted" aria-label="关闭预览" class="mobile-image-viewer__control" @click="close">
          <MobileIcon name="close" size="20px" />
        </MobileAction>
      </header>
      <div ref="stage" tabindex="-1" class="mobile-image-viewer__stage" :class="{ 'mobile-image-viewer__stage--zoomed': zoomed }"
        @touchstart.passive="start" @touchmove="move" @touchend="end" @touchcancel="touch = undefined">
        <img v-if="!failed" :key="attempt" :src="url" :alt="`第 ${index + 1} 张${label}`"
          :class="{ 'mobile-image-viewer__loaded': loaded }" draggable="false"
          @load="loaded = true" @error="failed = true">
        <div v-if="failed" class="mobile-image-viewer__feedback">
          <span v-if="retrying" role="status">正在重新加载…</span>
          <span v-else role="alert">图片加载失败</span>
          <MobileAction variant="link" class="mobile-image-viewer__control mobile-image-viewer__text-action"
            :disabled="retrying" :aria-busy="retrying" @click="retry">重试加载</MobileAction>
        </div>
        <span v-else-if="!loaded" class="mobile-image-viewer__feedback" role="status">正在载入…</span>
      </div>
      <footer class="mobile-image-viewer__bar mobile-image-viewer__footer">
        <MobileAction v-if="images.length > 1" native-button-keys variant="icon" glass-material="tinted" class="mobile-image-viewer__control" aria-label="上一张" @click="step(-1)">
          <span class="mobile-image-viewer__previous"><MobileIcon name="chevron" size="20px" /></span>
        </MobileAction>
        <MobileAction native-button-keys glass-material="tinted" class="mobile-image-viewer__control mobile-image-viewer__text-action" :disabled="!loaded || failed"
          @click="zoomed = !zoomed">{{ zoomed ? '恢复原始大小' : '放大图片' }}</MobileAction>
        <MobileAction v-if="images.length > 1" native-button-keys variant="icon" glass-material="tinted" class="mobile-image-viewer__control" aria-label="下一张" @click="step(1)">
          <MobileIcon name="chevron" size="20px" />
        </MobileAction>
      </footer>
    </template>
  </dialog>
</template>

<style scoped lang="scss">
@use '../../../styles/controls/image-viewer' as viewer;
.mobile-image-viewer {
  color: viewer.$ink;
  background: viewer.$surface;
  border: 0;
  padding: 0;
  width: min(100%, 680px);
  height: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  box-sizing: border-box;
  // Focus and scrollIntoView must not scroll the dialog by the glass rim's
  // overflow. Only the zoomed stage is a scroll container.
  overflow: hidden;
  overflow: clip;
  overscroll-behavior: contain;
}
.mobile-image-viewer[open] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.mobile-image-viewer::backdrop { background: rgb(10 13 18 / 84%); }
.mobile-image-viewer__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: viewer.$control-gap;
  padding: max(10px, env(safe-area-inset-top, 0px)) max(14px, env(safe-area-inset-right, 0px)) 10px max(14px, env(safe-area-inset-left, 0px));
}
.mobile-image-viewer__heading { min-width: 0; display: grid; gap: 2px; overflow-wrap: anywhere; }
.mobile-image-viewer__heading h2 { margin: 0; font-size: var(--mobile-type-heading, max(16px, 1rem)); line-height: 1.35; }
.mobile-image-viewer__count { color: viewer.$muted; font-size: var(--mobile-type-label, max(13px, .8125rem)); font-variant-numeric: tabular-nums; }
.mobile-image-viewer__stage { position: relative; min-height: 0; overflow: hidden; display: grid; place-items: center; background: viewer.$stage; overscroll-behavior: contain; touch-action: pan-y pinch-zoom; }
.mobile-image-viewer__stage img { display: block; width: 100%; height: 100%; min-width: 0; min-height: 0; object-fit: contain; visibility: hidden; }
/* The global reduced-motion duration can turn even a sizing change into
   a transition. The zoom watcher needs the final scroll extent immediately. */
.mobile-image-viewer__stage,
.mobile-image-viewer__stage img { transition-property: none; }
.mobile-image-viewer__stage img.mobile-image-viewer__loaded { visibility: visible; }
.mobile-image-viewer__stage--zoomed { display: block; place-items: start; overflow: auto; scrollbar-width: none; touch-action: auto; }
.mobile-image-viewer__stage--zoomed::-webkit-scrollbar { display: none; }
.mobile-image-viewer__stage--zoomed img { width: 200%; height: 200%; max-width: none; }
.mobile-image-viewer__footer { justify-content: center; flex-wrap: wrap; padding-top: 10px; padding-bottom: max(10px, env(safe-area-inset-bottom, 0px)); }
.mobile-image-viewer__control.mobile-action {
  --mobile-action-focus-color: #d2e8ff;
  min-width: viewer.$control-size;
  min-height: viewer.$control-size;
  color: #fff;
}
.mobile-image-viewer__control.mobile-action:not(.mobile-action--link) {
  border-radius: viewer.$control-radius;
  background: viewer.$control;
}
.mobile-image-viewer__control.mobile-action[data-glass-host="button"] { border-radius: 999px; }
.mobile-image-viewer__control.mobile-action:focus-visible { outline: 2px solid #d2e8ff; outline-offset: 2px; }
.mobile-image-viewer__text-action.mobile-action { display: grid; place-items: center; padding: 8px 14px; text-align: center; font-size: var(--mobile-type-action, max(14px, .875rem)); }
.mobile-image-viewer__previous { display: flex; transform: rotate(180deg); }
.mobile-image-viewer__feedback { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 12px; color: viewer.$feedback; font-size: var(--mobile-type-label, max(14px, .875rem)); }
</style>
