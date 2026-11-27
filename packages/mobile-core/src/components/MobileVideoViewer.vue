<script setup lang="ts">
import { preventActionKey, activateButtonKey } from '../action-keyboard'
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import MobileIcon from './MobileIcon.vue'
import { useOverlayFocus } from '../overlay-focus'
// #ifdef H5
import { useOverlayScrollLock } from '../overlay-scroll'
// #endif
defineOptions({ options: { styleIsolation: 'apply-shared' } })
const props = defineProps<{ src: string; poster?: string; trigger?: HTMLElement | null }>()
const visible = defineModel<boolean>({ required: true })
const panel = ref<HTMLDialogElement>()
const stage = ref<HTMLElement>()
const failed = ref(false), attempt = ref(0)
const id = `mobile-video-viewer-${getCurrentInstance()!.uid}`
const nativeScope = getCurrentInstance()?.proxy
const shown = computed(() => visible.value && !!props.src)
// #ifdef H5
useOverlayScrollLock(() => shown.value)
// #endif
let opened = false
function stop() {
  if (!opened) return
  // #ifdef H5
  panel.value?.querySelector('video')?.pause()
  // #endif
  // #ifndef H5
  uni.createVideoContext(id, nativeScope).pause()
  // #endif
  opened = false
}
function close() { stop(); visible.value = false }
onHide(close)
function retry() {
  // #ifdef H5
  if (stage.value?.contains(document.activeElement)) stage.value.focus({ preventScroll: true })
  // #endif
  failed.value = false
  attempt.value++
}
watch(shown, async (open) => {
  if (!open) { stop(); panel.value?.close?.(); return }
  opened = true
  failed.value = false
  await nextTick()
  // #ifdef H5
  if (shown.value && !panel.value?.open) panel.value?.showModal()
  // #endif
}, { flush: 'pre' })
useOverlayFocus(shown, { panel: () => panel.value, cancel: close, trigger: () => props.trigger || null })
onBeforeUnmount(stop)
</script>
<template>
  <!-- #ifdef H5 -->
  <dialog ref="panel" class="mobile-video-viewer" aria-label="视频预览" aria-modal="true" @cancel.prevent="close">
    <template v-if="shown">
      <header class="mobile-video-viewer__bar"><h2>视频</h2><button class="mobile-action mobile-action--icon mobile-video-viewer__close" aria-label="关闭视频预览" @click="close" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><MobileIcon name="close" size="22px" /></button></header>
      <div ref="stage" class="mobile-video-viewer__stage" tabindex="-1">
        <video v-if="!failed" :id="id" :key="attempt" :src="src" :poster="poster" class="mobile-video-viewer__player" controls autoplay playsinline :show-fullscreen-btn="false" object-fit="contain" @error="failed = true" />
        <div v-else class="mobile-video-viewer__error"><span role="alert">视频暂时无法播放</span><button class="mobile-action mobile-video-viewer__retry" @click="retry" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">重新播放</button></div>
      </div>
    </template>
  </dialog>
  <!-- #endif -->
  <!-- #ifndef H5 -->
  <view v-if="shown" class="mobile-video-viewer mobile-video-viewer--native" role="dialog" aria-label="视频预览" aria-modal="true">
    <view class="mobile-video-viewer__bar"><text class="mobile-video-viewer__title">视频</text><button class="mobile-action mobile-action--icon mobile-video-viewer__close" aria-label="关闭视频预览" @click="close" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><MobileIcon name="close" size="22px" /></button></view>
    <view class="mobile-video-viewer__stage">
      <video v-if="!failed" :id="id" :key="attempt" :src="src" :poster="poster" class="mobile-video-viewer__player" controls autoplay :show-fullscreen-btn="false" object-fit="contain" @error="failed = true" />
      <view v-else class="mobile-video-viewer__error"><text class="mobile-video-viewer__message" role="alert">视频暂时无法播放</text><button class="mobile-action mobile-video-viewer__retry" @click="retry" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">重新播放</button></view>
    </view>
  </view>
  <!-- #endif -->
</template>
<style scoped>
/* #ifndef APP */
.mobile-video-viewer { color: #f7f8fa; background: #181b21; border: 0; padding: 0; width: min(100%, 680px); height: 100vh; height: 100dvh; max-width: none; max-height: none; box-sizing: border-box; overscroll-behavior: contain; }
.mobile-video-viewer[open], .mobile-video-viewer--native { display: grid; grid-template-rows: auto minmax(0, 1fr); }
.mobile-video-viewer--native { position: fixed; inset: 0; width: 100%; z-index: 500; }
.mobile-video-viewer::backdrop { background: rgb(10 13 18 / 84%); }
.mobile-video-viewer__bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: max(10px, env(safe-area-inset-top, 0px)) max(14px, env(safe-area-inset-right, 0px)) 10px max(14px, env(safe-area-inset-left, 0px)); }
.mobile-video-viewer__bar h2 { margin: 0; font-size: var(--mobile-type-heading, max(16px, 1rem)); font-weight: 600; }
.mobile-video-viewer__close.mobile-action, .mobile-video-viewer__retry.mobile-action { display: grid; place-items: center; min-width: 48px; min-height: 48px; color: #fff; background: #292f39; border-radius: 12px; }
.mobile-video-viewer__close.mobile-action:focus-visible { outline: 2px solid #d2e8ff; outline-offset: 2px; }
.mobile-video-viewer__stage { min-height: 0; display: grid; place-items: center; background: #101217; }
.mobile-video-viewer--native .mobile-video-viewer__bar { padding-top: max(10px, var(--mobile-capsule-top, var(--mobile-safe-top, 0px))); }
.mobile-video-viewer--native .mobile-video-viewer__stage { box-sizing: border-box; padding-bottom: var(--mobile-safe-bottom, 0px); }
.mobile-video-viewer__player { display: block; width: 100%; height: 100%; min-height: 0; object-fit: contain; }
.mobile-video-viewer__error { display: grid; gap: 16px; justify-items: center; padding: 24px; font-size: var(--mobile-type-body, 1rem); }
/* #endif */
/* #ifdef APP */
.mobile-video-viewer--native {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 500;
  display: flex;
  flex-direction: column;
  background-color: #181b21;
  padding-top: var(--mobile-safe-top, 0px);
  padding-bottom: var(--mobile-safe-bottom, 0px);
}
.mobile-video-viewer__bar { display: flex; flex-direction: row; align-items: center; justify-content: space-between; padding: 10px 14px; }
.mobile-video-viewer__title { font-size: var(--mobile-type-heading, 16px); font-weight: 600; color: #f7f8fa; }
.mobile-video-viewer__stage { flex: 1; min-height: 0; align-items: center; justify-content: center; background-color: #101217; }
.mobile-video-viewer__player { width: 100%; height: 100%; }
.mobile-video-viewer__error { align-items: center; gap: 16px; padding: 24px; }
.mobile-video-viewer__message { color: #f7f8fa; font-size: var(--mobile-type-body, 16px); }
.mobile-video-viewer__close.mobile-action, .mobile-video-viewer__retry.mobile-action { align-items: center; justify-content: center; min-width: 48px; min-height: 48px; color: #ffffff; background-color: #292f39; border-radius: 12px; }
/* #endif */
.mobile-video-viewer__retry { padding: 10px 16px; }
</style>
