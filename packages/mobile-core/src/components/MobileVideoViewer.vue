<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
// #endif

import { preventActionKey, activateButtonKey } from '../action-keyboard'
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import MobileIcon from './MobileIcon.vue'
import { useOverlayFocus } from '../overlay-focus'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { inject } from 'vue'
import { onBackPress } from '@dcloudio/uni-app'
import { useNativeOverlayPresentation } from '../overlay-identity'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
// #endif
// #ifdef H5
import { useOverlayScrollLock } from '../overlay-scroll'
// #endif
defineOptions({ options: { styleIsolation: 'apply-shared' } })
const props = defineProps<{
  src: string
  poster?: string
  trigger?: HTMLElement | null
  refreshSrc?: () => Promise<string | undefined>
}>()
const visible = defineModel<boolean>({ required: true })
const panel = ref<HTMLDialogElement>()
const stage = ref<HTMLElement>()
const failed = ref(false), attempt = ref(0)
const refreshing = ref(false)
const renewedSrc = ref('')
const playbackSrc = computed(() => renewedSrc.value || props.src)
const closeIconColor = '#f7f8fa'
const id = `mobile-video-viewer-${getCurrentInstance()!.uid}`
const nativeScope = getCurrentInstance()?.proxy
const shown = computed(() => visible.value && !!props.src)
// #ifdef APP-HARMONY && VUE3-VAPOR
const insets = inject(systemInsetsKey, useSystemInsets, true)
const { host, presented, zIndex, isTop } = useNativeOverlayPresentation(() => shown.value, () => 500)
// #endif
const nativeFrame = computed(() => {
  // #ifdef APP-HARMONY && VUE3-VAPOR
  return { top: insets.value['--mobile-safe-top'] || '0px', paddingTop: '0px', zIndex: zIndex.value }
  // #endif
  return undefined
})
// #ifdef H5
useOverlayScrollLock(() => shown.value)
// #endif
let opened = false
let retryGeneration = 0
let automaticRetryAvailable = true
function invalidateRetry() {
  retryGeneration++
  refreshing.value = false
  renewedSrc.value = ''
}
function stop() {
  if (!opened) return
  opened = false
  // #ifdef H5
  panel.value?.querySelector('video')?.pause()
  // #endif
  // #ifdef APP-HARMONY && VUE3-VAPOR
  // The teleported player belongs to the page's overlay host.
  uni.createVideoContext(id)?.pause()
  // #endif
  // #ifndef H5
  // #ifndef APP-HARMONY && VUE3-VAPOR
  uni.createVideoContext(id, nativeScope)?.pause()
  // #endif
  // #endif
}
function close() {
  invalidateRetry()
  stop()
  visible.value = false
}
// #ifdef APP-HARMONY && VUE3-VAPOR
onBackPress(() => {
  if (!shown.value || !isTop()) return false
  close()
  return true
})
// #endif
onHide(close)
async function retry() {
  if (!shown.value || !failed.value || refreshing.value) return
  // #ifdef H5
  if (stage.value?.contains(document.activeElement)) stage.value.focus({ preventScroll: true })
  // #endif
  if (props.refreshSrc) {
    const generation = ++retryGeneration
    refreshing.value = true
    try {
      const url = await props.refreshSrc()
      if (generation !== retryGeneration || !shown.value || !url?.trim()) return
      renewedSrc.value = url
    } catch {
      return
    } finally {
      if (generation === retryGeneration) refreshing.value = false
    }
  }
  failed.value = false
  attempt.value++
}
function onPlaybackError() {
  failed.value = true
  if (!automaticRetryAvailable || !props.refreshSrc) return
  automaticRetryAvailable = false
  void retry()
}
watch(() => props.src, () => {
  invalidateRetry()
  automaticRetryAvailable = true
  failed.value = false
  attempt.value++
}, { flush: 'sync' })
watch(visible, (open) => {
  if (!open) invalidateRetry()
}, { flush: 'sync' })
watch(shown, async (open) => {
  if (!open) { stop(); panel.value?.close?.(); return }
  opened = true
  automaticRetryAvailable = true
  failed.value = false
  await nextTick()
  // #ifdef H5
  if (shown.value && !panel.value?.open) panel.value?.showModal()
  // #endif
}, { flush: 'pre' })
useOverlayFocus(shown, { panel: () => panel.value, cancel: close, trigger: () => props.trigger || null })
onBeforeUnmount(() => {
  invalidateRetry()
  stop()
})
</script>
<template>
  <!-- #ifdef H5 -->
  <dialog ref="panel" class="mobile-video-viewer" aria-label="视频预览" aria-modal="true" @cancel.prevent="close">
    <template v-if="shown">
      <header class="mobile-video-viewer__bar"><h2>视频</h2><!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction class="mobile-action mobile-action--icon mobile-video-viewer__close" aria-label="关闭视频预览" @click="close" role="button" tabindex="0" hover-class="mobile-action--pressed"  ><MobileIcon name="close" size="22px" :color="closeIconColor" /></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button class="mobile-action mobile-action--icon mobile-video-viewer__close" aria-label="关闭视频预览" @click="close" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><MobileIcon name="close" size="22px" :color="closeIconColor" /></button>
<!-- #endif --></header>
      <div ref="stage" class="mobile-video-viewer__stage" tabindex="-1">
        <video v-if="!failed" :id="id" :key="attempt" :src="playbackSrc" :poster="poster" class="mobile-video-viewer__player" controls autoplay playsinline :show-fullscreen-btn="false" object-fit="contain" @error="onPlaybackError" />
        <div v-else class="mobile-video-viewer__error"><span role="alert">视频暂时无法播放</span><button class="mobile-action mobile-video-viewer__retry" :disabled="refreshing" @click="retry" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">{{ refreshing ? '正在重新加载' : '重新播放' }}</button></div>
      </div>
    </template>
  </dialog>
  <!-- #endif -->
  <!-- #ifndef H5 -->
  <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
  <Teleport v-if="presented" :to="host?.selector || ''" :disabled="!host">
  <!-- #endif -->
  <view v-if="shown" class="mobile-video-viewer mobile-video-viewer--native" :style="nativeFrame" role="dialog" aria-label="视频预览" aria-modal="true">
    <view class="mobile-video-viewer__bar"><text class="mobile-video-viewer__title">视频</text><!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction class="mobile-action mobile-action--icon mobile-video-viewer__close" aria-label="关闭视频预览" @click="close" role="button" tabindex="0" hover-class="mobile-action--pressed"  ><MobileIcon name="close" size="22px" :color="closeIconColor" /></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button class="mobile-action mobile-action--icon mobile-video-viewer__close" aria-label="关闭视频预览" @click="close" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><MobileIcon name="close" size="22px" :color="closeIconColor" /></button>
<!-- #endif --></view>
    <view class="mobile-video-viewer__stage">
      <video v-if="!failed" :id="id" :key="attempt" :src="playbackSrc" :poster="poster" class="mobile-video-viewer__player" controls autoplay :show-fullscreen-btn="false" object-fit="contain" @error="onPlaybackError" />
      <view v-else class="mobile-video-viewer__error"><text class="mobile-video-viewer__message" role="alert">视频暂时无法播放</text><button class="mobile-action mobile-video-viewer__retry" :disabled="refreshing" @click="retry" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">{{ refreshing ? '正在重新加载' : '重新播放' }}</button></view>
    </view>
  </view>
  <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
  </Teleport>
  <!-- #endif -->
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
/* #ifdef MP-WEIXIN */
.mobile-video-viewer--native {
  display: flex;
  flex-direction: column;
  align-items: stretch;
}
.mobile-video-viewer__bar { width: 100%; flex: none; box-sizing: border-box; }
.mobile-video-viewer__stage {
  display: flex;
  flex: 1;
  width: 100%;
  align-items: center;
  justify-content: center;
}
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
.mobile-video-viewer__error { align-items: center; padding: 24px; }
.mobile-video-viewer__retry.mobile-action { margin-top: 16px; }
.mobile-video-viewer__message { color: #f7f8fa; font-size: var(--mobile-type-body, 16px); }
.mobile-video-viewer__close.mobile-action, .mobile-video-viewer__retry.mobile-action { align-items: center; justify-content: center; min-width: 48px; min-height: 48px; color: #ffffff; background-color: #292f39; border-radius: 12px; }
/* #endif */
.mobile-video-viewer__retry { padding: 10px 16px; }
</style>
