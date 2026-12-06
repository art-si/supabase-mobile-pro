<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { onHide } from '@dcloudio/uni-app'
// #ifdef H5
import MobileImageViewer from './MobileImageViewer.vue'
// #endif
// #ifdef APP-HARMONY && VUE3-VAPOR
import MobileHarmonyImageViewer from './MobileHarmonyImageViewer.vue'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const index = ref(-1)
const label = ref('')
const images = shallowRef<string[]>([])
const trigger = shallowRef<HTMLElement | null>(null)
const failed = ref(false)
let systemViewerRequested = false
onHide(() => { index.value = -1 })

function close() {
  index.value = -1
  if (!systemViewerRequested) return
  systemViewerRequested = false
  try {
    uni.closePreviewImage({ fail: () => {} })
  } catch {
    // Some runtimes dispatch the dismissal and throw if the system viewer already closed.
  }
}
onBeforeUnmount(close)

function open(urls: readonly string[], title: string, start = 0, event?: Event) {
  if (!urls[start]) return
  failed.value = false
  // #ifdef APP-HARMONY && VUE3-VAPOR
  label.value = title
  images.value = [...urls]
  index.value = start
  // #endif
  // #ifdef H5
  if (typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function') {
    const target = event?.currentTarget ?? document.activeElement
    trigger.value = target instanceof HTMLElement ? target : null
    label.value = title
    images.value = [...urls]
    index.value = start
    return
  }
  // #endif
  // #ifndef APP-HARMONY && VUE3-VAPOR
  systemViewerRequested = true
  uni.previewImage({ current: start, urls: [...urls], fail: () => {
    systemViewerRequested = false
    failed.value = true
  } })
  // #endif
}

defineExpose({ open, close })
</script>

<template>
  <text v-if="failed" class="mobile-image-preview__error" role="alert">图片预览失败，请重新打开。</text>
  <!-- #ifdef H5 -->
  <MobileImageViewer v-model="index" :images="images" :label="label" :trigger="trigger" />
  <!-- #endif -->
  <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
  <MobileHarmonyImageViewer v-model="index" :images="images" :label="label" />
  <!-- #endif -->
</template>

<style scoped>
.mobile-image-preview__error {
  /* #ifndef APP */
  display: block;
  font-size: var(--mobile-type-label, .875rem);
  /* #endif */
  /* #ifdef APP */
  font-size: var(--mobile-type-label, 14px);
  /* #endif */
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted)));
  line-height: 1.45;
}
</style>
