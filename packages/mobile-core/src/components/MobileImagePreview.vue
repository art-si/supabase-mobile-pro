<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { onHide } from '@dcloudio/uni-app'
// #ifdef H5
import MobileImageViewer from './MobileImageViewer.vue'
// #endif
// #ifdef APP-HARMONY && VUE3-VAPOR
import MobileHarmonyImageViewer from './MobileHarmonyImageViewer.vue'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

type ImageSource = {
  prepare: () => Promise<readonly string[] | undefined>
  retry: (page: number) => Promise<string | undefined>
}

const index = ref(-1)
const label = ref('')
const images = shallowRef<string[]>([])
const trigger = shallowRef<HTMLElement | null>(null)
const failed = ref(false)
const preparing = ref(false)
const retrying = ref(false)
let retrySource: ImageSource['retry'] | undefined
let request = 0
let systemViewerRequested = false
function stopPreparing() {
  request++
  preparing.value = false
  retrying.value = false
  retrySource = undefined
}
watch(index, page => {
  if (page < 0) stopPreparing()
  else if (retrying.value) {
    request++
    retrying.value = false
  }
}, { flush: 'sync' })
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

async function retryImage(page: number) {
  if (index.value !== page || retrying.value) return false
  if (!retrySource) return true
  const opening = request
  retrying.value = true
  try {
    const url = await retrySource(page)
    if (!url || opening !== request || index.value !== page) return false
    if (images.value[page] !== url) images.value = images.value.map((previous, i) => i === page ? url : previous)
    return true
  } catch {
    return false
  } finally {
    if (opening === request) retrying.value = false
  }
}

async function open(urls: readonly string[], title: string, start = 0, event?: Event,
  source?: ImageSource) {
  if (!urls[start]) return
  const opening = ++request
  failed.value = false
  preparing.value = Boolean(source)
  retrying.value = false
  retrySource = undefined
  // #ifdef H5
  const target = event?.currentTarget ?? document.activeElement
  // #endif
  if (source) {
    try {
      const fresh = await source.prepare()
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
  retrySource = source?.retry
  label.value = title
  images.value = [...urls]
  index.value = start
  // #endif
  // #ifdef H5
  if (typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function') {
    retrySource = source?.retry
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
  <MobileImageViewer v-model="index" :images="images" :label="label" :trigger="trigger" :retrying="retrying" :refresh-image="retryImage" />
  <!-- #endif -->
  <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
  <MobileHarmonyImageViewer v-model="index" :images="images" :label="label" :retrying="retrying" :refresh-image="retryImage" />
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
