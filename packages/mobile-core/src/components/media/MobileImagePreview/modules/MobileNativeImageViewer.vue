<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from 'vue'
import { onBackPress } from '@dcloudio/uni-app'
import { useNativeOverlayPresentation } from '../../../../composables/overlays/overlay-identity'
import { systemInsetsKey, useSystemInsets } from '../../../../composables/layout/system-insets'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { imageZoomFrame } from '../../../../utils/media/images/image-viewer-zoom'
// #ifdef APP-HARMONY
import { imagePanTrack } from '../../../../utils/media/images/image-viewer-zoom'
import MobileNativeDragHandle from '../../../overlays/MobileNativeDragHandle/index.vue'
// #endif
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{ images: readonly string[]; label: string; retrying?: boolean; refreshImage?: (page: number) => Promise<boolean> }>()
const index = defineModel<number>({ required: true })
const shown = computed(() => index.value >= 0 && index.value < props.images.length)
const { host, presented, zIndex, isTop } = useNativeOverlayPresentation(() => shown.value, () => 500)
const insets = inject(systemInsetsKey, useSystemInsets, true)
const glass = useControlGlass()
const controlStyle = computed(() => glass.value ? { borderRadius: '22px' } : undefined)
const footerStyle = computed(() => ({
  paddingBottom: Math.max(10, parseFloat(insets.value['--mobile-safe-bottom'] || '0') || 0) + 'px'
}))
const stage = ref<{ getBoundingClientRect?: () => { width: number; height: number } }>()
const loaded = ref<Record<number, { width: number; height: number }>>({})
const failed = ref<Record<number, boolean>>({})
const attempt = ref<Record<number, number>>({})
const zoomFrame = ref<ReturnType<typeof imageZoomFrame>>()
// #ifdef APP-HARMONY
const panTrack = computed(() => zoomFrame.value && imagePanTrack(zoomFrame.value))
// #endif
// #ifndef APP-HARMONY
const zoomLoaded = ref(false)
// #endif
const iconColor = '#f7f8fa'

function close() { index.value = -1 }
onBackPress(() => {
  if (!shown.value || !isTop()) return false
  close()
  return true
})
watch(() => props.images, (images, previous) => {
  previous.forEach((url, page) => {
    if (url === images[page]) return
    if (index.value === page) zoomFrame.value = undefined
    delete loaded.value[page]
    delete failed.value[page]
    delete attempt.value[page]
  })
}, { flush: 'sync' })
watch(index, page => {
  zoomFrame.value = undefined
  if (page < 0) {
    loaded.value = {}
    failed.value = {}
    attempt.value = {}
  }
}, { flush: 'sync' })

function step(offset: number) {
  index.value = (index.value + offset + props.images.length) % props.images.length
}
function imageLoaded(page: number, event: unknown) {
  // uni-image supplies the intrinsic size in detail. A plain load event has
  // no dimensions, so imageZoomFrame will use the stage aspect ratio.
  const { detail } = event as { detail?: { width: number; height: number } }
  loaded.value[page] = { width: detail?.width ?? 0, height: detail?.height ?? 0 }
}
async function retry(page: number) {
  if (props.retrying) return
  const previous = props.images[page]
  if (props.refreshImage && !await props.refreshImage(page)) return
  await nextTick()
  if (index.value !== page || props.images[page] !== previous) return
  failed.value[page] = false
  delete loaded.value[page]
  attempt.value[page] = (attempt.value[page] ?? 0) + 1
}
function zoom() {
  if (zoomFrame.value) {
    zoomFrame.value = undefined
    return
  }
  if (!loaded.value[index.value] || failed.value[index.value]) return
  const rect = stage.value?.getBoundingClientRect?.()
  // #ifndef APP-HARMONY
  zoomLoaded.value = false
  // #endif
  if (rect) zoomFrame.value = imageZoomFrame(rect, loaded.value[index.value])
}
function zoomFailed() {
  if (!zoomFrame.value) return
  zoomFrame.value = undefined
  failed.value[index.value] = true
}
</script>

<template>
  <Teleport v-if="presented" :to="host?.selector || ''" :disabled="!host">
    <view class="mobile-native-image-viewer" :style="{ top: insets['--mobile-safe-top'] || '0px', zIndex }"
      role="dialog" :aria-label="`预览${label}`" aria-modal="true">
      <view class="mobile-native-image-viewer__bar">
        <view class="mobile-native-image-viewer__heading">
          <text class="mobile-native-image-viewer__title" role="heading">{{ label }}</text>
          <text class="mobile-native-image-viewer__count" role="status">{{ index + 1 }} / {{ images.length }}</text>
        </view>
        <MobileAction variant="icon" glass-material="tinted" :style="controlStyle"
          class="mobile-native-image-viewer__icon" aria-label="关闭预览" @click="close">
          <MobileIcon name="close" size="20px" :color="iconColor" />
        </MobileAction>
      </view>
      <view ref="stage" class="mobile-native-image-viewer__stage">
        <!-- #ifdef APP-HARMONY -->
        <view v-if="zoomFrame && panTrack" class="mobile-native-image-viewer__track" :style="panTrack.style">
          <MobileNativeDragHandle :model-value="panTrack.origin" :bounds="panTrack.bounds"
            :width="zoomFrame.width" :height="zoomFrame.height">
            <image class="mobile-native-image-viewer__picture" :src="images[index]" mode="aspectFit"
              :aria-label="`第 ${index + 1} 张${label}`" @error="zoomFailed" />
          </MobileNativeDragHandle>
        </view>
        <!-- #endif -->
        <!-- #ifndef APP-HARMONY -->
        <scroll-view v-if="zoomFrame" direction="all" :scroll-left="zoomLoaded ? zoomFrame.left : 0" :scroll-top="zoomLoaded ? zoomFrame.top : 0" class="mobile-native-image-viewer__page">
          <image class="mobile-native-image-viewer__picture" :style="{ width: zoomFrame.width + 'px', height: zoomFrame.height + 'px' }"
            :src="images[index]" mode="aspectFit" @load="zoomLoaded = true" @error="zoomFailed"
            :aria-label="`第 ${index + 1} 张${label}`" />
        </scroll-view>
        <!-- #endif -->
        <swiper v-else class="mobile-native-image-viewer__page" :current="index" :circular="images.length > 1"
          :disable-programmatic-animation="true" @change="index = $event.detail.current">
          <swiper-item v-for="(url, page) in images" :key="page">
            <view class="mobile-native-image-viewer__page">
              <image v-if="!failed[page]" :key="attempt[page] ?? 0" :src="url" mode="aspectFit"
                class="mobile-native-image-viewer__picture" :aria-label="`第 ${page + 1} 张${label}`"
                @load="imageLoaded(page, $event)" @error="failed[page] = true" />
              <view v-if="!loaded[page] || failed[page]" class="mobile-native-image-viewer__feedback">
                <text v-if="failed[page] && retrying" class="mobile-native-image-viewer__message" role="status">正在重新加载…</text>
                <text v-else-if="failed[page]" class="mobile-native-image-viewer__message" role="alert">图片加载失败</text>
                <text v-else class="mobile-native-image-viewer__message" role="status">正在载入…</text>
                <MobileAction v-if="failed[page]" :disabled="retrying"
                  class="mobile-native-image-viewer__action mobile-native-image-viewer__retry"
                  @click="retry(page)"><text class="mobile-native-image-viewer__action-label">重试加载</text></MobileAction>
              </view>
            </view>
          </swiper-item>
        </swiper>
      </view>
      <view class="mobile-native-image-viewer__bar mobile-native-image-viewer__footer" :style="footerStyle">
        <MobileAction v-if="images.length > 1" variant="icon" glass-material="tinted" :style="controlStyle"
          class="mobile-native-image-viewer__icon mobile-native-image-viewer__step-back"
          aria-label="上一张" @click="step(-1)">
          <view class="mobile-native-image-viewer__previous"><MobileIcon name="chevron" size="20px" :color="iconColor" /></view>
        </MobileAction>
        <MobileAction glass-material="tinted" :style="controlStyle" class="mobile-native-image-viewer__action"
          :disabled="!loaded[index] || failed[index]" @click="zoom">
          <text class="mobile-native-image-viewer__action-label">{{ zoomFrame ? '恢复原始大小' : '放大图片' }}</text>
        </MobileAction>
        <MobileAction v-if="images.length > 1" variant="icon" glass-material="tinted" :style="controlStyle"
          class="mobile-native-image-viewer__icon mobile-native-image-viewer__step-forward"
          aria-label="下一张" @click="step(1)">
          <MobileIcon name="chevron" size="20px" :color="iconColor" />
        </MobileAction>
      </view>
    </view>
  </Teleport>
</template>

<style scoped lang="scss">
@use '../../../../styles/controls/image-viewer' as viewer;
.mobile-native-image-viewer {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  background-color: viewer.$surface;
  overflow: hidden;
}
.mobile-native-image-viewer__bar {
  display: flex;
  flex: none;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
}
.mobile-native-image-viewer__heading { flex: 1; min-width: 0; margin-right: viewer.$control-gap; }
.mobile-native-image-viewer__title { color: viewer.$ink; font-size: var(--mobile-type-heading, 16px); line-height: 1.35; font-weight: 600; }
.mobile-native-image-viewer__count { margin-top: 2px; color: viewer.$muted; font-size: var(--mobile-type-label, 13px); }
.mobile-native-image-viewer__stage { position: relative; flex: 1; min-height: 0; overflow: hidden; background-color: viewer.$stage; }
/* #ifdef APP-HARMONY */
.mobile-native-image-viewer__track { position: absolute; }
/* #endif */
.mobile-native-image-viewer__page, .mobile-native-image-viewer__picture { width: 100%; height: 100%; }
.mobile-native-image-viewer__footer { justify-content: center; flex-wrap: wrap; }
.mobile-native-image-viewer__step-back.mobile-action { margin-right: viewer.$control-gap; }
.mobile-native-image-viewer__step-forward.mobile-action { margin-left: viewer.$control-gap; }
.mobile-native-image-viewer__previous { transform: rotate(180deg); }
.mobile-native-image-viewer__icon.mobile-action, .mobile-native-image-viewer__action.mobile-action {
  min-width: viewer.$control-size;
  min-height: viewer.$control-size;
  border-radius: viewer.$control-radius;
  background-color: viewer.$control;
  border-width: 0;
}
.mobile-native-image-viewer__icon.mobile-action { width: viewer.$control-size; height: viewer.$control-size; }
.mobile-native-image-viewer__action.mobile-action { padding: 0 14px; }
.mobile-native-image-viewer__action-label { color: viewer.$ink; font-size: var(--mobile-type-action, 14px); }
.mobile-native-image-viewer__feedback {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  justify-content: center;
  align-items: center;
  padding: 12px;
}
.mobile-native-image-viewer__message { color: viewer.$feedback; font-size: var(--mobile-type-label, 14px); }
.mobile-native-image-viewer__retry.mobile-action { margin-top: 12px; }
</style>
