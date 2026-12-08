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
const preparing = ref(false)
let request = 0
let systemViewerRequested = false
function stopPreparing() {
  request++
  preparing.value = false
}
onHide(() => { stopPreparing(); index.value = -1 })

function close() {
  stopPreparing()
  failed.value = false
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

async function open(urls: readonly string[], title: string, start = 0, event?: Event,
  refresh?: () => Promise<readonly string[] | undefined>) {
  if (!urls[start]) return
  const opening = ++request
  failed.value = false
  preparing.value = Boolean(refresh)
  // #ifdef H5
  const target = event?.currentTarget ?? document.activeElement
  // #endif
  if (refresh) {
    try {
      const fresh = await refresh()
      if (opening !== request) return
      if (fresh?.length !== urls.length || !fresh[start]) {
        failed.value = true
        return
      }
      urls = fresh
    } catch {
      if (opening === request) failed.value = true
      return
    } finally {
      if (opening === request) preparing.value = false
    }
  }
  // #ifdef APP-HARMONY && VUE3-VAPOR
  label.value = title
  images.value = [...urls]
  index.value = start
  // #endif
  // #ifdef H5
  if (typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function') {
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
    if (opening !== request) return
    systemViewerRequested = false
    failed.value = true
  } })
  // #endif
}

defineExpose({ open, close })
</script>

<template>
  <text v-if="preparing" class="mobile-image-preview__status" role="status">正在打开图片…</text>
  <text v-else-if="failed" class="mobile-image-preview__status" role="alert">图片预览失败，再次点击图片重试。</text>
  <!-- #ifdef H5 -->
  <MobileImageViewer v-model="index" :images="images" :label="label" :trigger="trigger" />
  <!-- #endif -->
  <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
  <MobileHarmonyImageViewer v-model="index" :images="images" :label="label" />
  <!-- #endif -->
</template>

<style scoped>
.mobile-image-preview__status {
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
