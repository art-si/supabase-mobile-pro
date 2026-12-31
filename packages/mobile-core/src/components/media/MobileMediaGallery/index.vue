<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "../../actions/MobileAction/index.vue"
// #endif

import { preventActionKey, activateActionKey, activateButtonKey } from '../../../utils/forms/action-keyboard'
import { computed, inject, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import MobileIcon from '../../base/MobileIcon/index.vue'
import MobileImagePreview from '../MobileImagePreview/index.vue'
import MobileVideoViewer from '../MobileVideoViewer/index.vue'
import MobileLoadingStatus from '../../feedback/MobileLoadingStatus/index.vue'
import { captureVideoPoster, clearVideoPosterScope, createVideoPosterDelivery } from '../../../utils/media/video/video-poster'
import { createUploadCancellation } from '../../../utils/media/upload/upload-progress'
import type { MobileGalleryMedia } from '../../../utils/media/gallery-media'
import { useLongPressActionGuard } from '../../../composables/layout/long-press-action'
// #ifdef APP && VUE3-VAPOR
import { useNativeWidth } from '../../../composables/layout/native-width'
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
// #endif

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const props = defineProps<{
  media: readonly MobileGalleryMedia[]
  label: string
  full?: boolean
  compact?: boolean
  collapseUnavailable?: boolean
  /** Reserve the final tile geometry while private media URLs are being resolved. */
  pending?: boolean
  busy?: boolean
  inactive?: boolean
  scope?: string | number
  refreshImageUrls?: (ids: readonly string[], force?: boolean) => Promise<readonly string[] | undefined>
  refreshVideoSrc?: (id: string) => Promise<string | undefined>
}>()
const expanded = computed(() => props.full || (props.media.length === 1 && !props.compact))
const timed = computed(() => props.media.some(asset => asset.kind === 'video' && Boolean(duration(asset.duration))))
// #ifdef APP && VUE3-VAPOR
const insets = inject(systemInsetsKey, useSystemInsets, true)
const { nativeWidth, measureNativeWidth } = useNativeWidth('.mobile-media-gallery')
const nativeCaptionSize = computed(() => Number.parseFloat(insets.value['--mobile-type-caption'] || '') || 12)
const nativeColumns = computed(() => timed.value
  ? Math.min(3, Math.max(1, Math.floor(((nativeWidth.value || 304) + 8) / (64 + nativeCaptionSize.value * 3))))
  : 3)
watch([insets, expanded, () => props.media.length], () => { void nextTick(measureNativeWidth) })
// #endif
const emit = defineEmits<{ retry: []; ready: [value: boolean] }>()
const allowAction = useLongPressActionGuard()
const failed = ref<string[]>([]), loaded = ref<string[]>([]), attempt = ref(0)
// In a compact feed a failed batch needs one status, not a full row per file.
// Keep the source list for retries, preview indices and mixed success states.
const galleryItems = computed(() => {
  const items = props.media
  if (props.pending || !props.collapseUnavailable || props.full || items.length < 2) return items
  return items.every(item => !item.url || failed.value.includes(item.id)) ? items.slice(0, 1) : items
})
const posters = ref<Record<string, string>>({})
const posterPending = ref<string[]>([])
const dimensions = ref<Record<string, { width: number; height: number }>>({})
const selected = shallowRef<MobileGalleryMedia | null>(null), videoOpen = ref(false)
const trigger = shallowRef<HTMLElement | null>(null)
const imageViewer = ref<InstanceType<typeof MobileImagePreview>>()
let version = 0, visible = true
let controller: ReturnType<typeof createUploadCancellation> | undefined
const deliverPoster = createVideoPosterDelivery(nextTick)
function stopPosters() { version++; controller?.abort(); controller = undefined; posterPending.value = [] }
function loadPosters(force = false) {
  stopPosters()
  if (!visible) return
  const current = version
  controller = createUploadCancellation()
  const receivePoster = (id: string, poster: string) => {
    const apply = () => {
      if (current !== version || !visible) return
      posterPending.value = posterPending.value.filter(item => item !== id)
      if (poster) posters.value[id] = poster
    }
    // #ifdef MP-WEIXIN
    return deliverPoster(apply, () => current === version && visible)
    // #endif
    // #ifndef MP-WEIXIN
    apply()
    // #endif
  }
  for (const asset of props.media) {
    if (asset.poster && !force) void receivePoster(asset.id, asset.poster)
    else if (asset.kind === 'video' && asset.url && (force || !posters.value[asset.id])) {
      posterPending.value.push(asset.id)
      void captureVideoPoster(asset.url, { scope: props.scope, cacheKey: asset.id, signal: controller?.signal, force }).then(poster => receivePoster(asset.id, poster))
    }
  }
}
watch(() => [props.scope, props.media.map(asset => `${asset.id}:${asset.url || ''}:${asset.poster || ''}`).join('|')], () => {
  failed.value = []; loaded.value = []; posters.value = {}; dimensions.value = {}
  videoOpen.value = false; selected.value = null
  loadPosters()
}, { immediate: true })
watch(() => props.scope, (_scope, previous) => {
  imageViewer.value?.close()
  if (previous != null) clearVideoPosterScope(previous)
}, { flush: 'sync' })
watch(() => props.inactive, inactive => {
  if (inactive) imageViewer.value?.close()
}, { flush: 'sync' })
onHide(() => { visible = false; stopPosters() })
onShow(() => { if (!visible) { visible = true; loadPosters() } })
onBeforeUnmount(stopPosters)
const ready = computed(() => props.media.every(asset => asset.url && !failed.value.includes(asset.id) && (asset.kind === 'video' || loaded.value.includes(asset.id))))
watch(ready, value => emit('ready', value), { immediate: true })
function ratio(asset: MobileGalleryMedia) {
  const size = dimensions.value[asset.id] || asset
  const width = Number(size.width), height = Number(size.height)
  return width > 0 && height > 0 ? width / height : asset.kind === 'video' ? 16 / 9 : 4 / 3
}
const gridStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (!expanded.value) return { margin: '-4px' }
  // #endif
  return undefined
})
function tileStyle(asset: MobileGalleryMedia, index: number) {
  // #ifdef APP && VUE3-VAPOR
  const width = nativeWidth.value > 0 ? nativeWidth.value : 304
  if (!props.pending && (!asset.url || failed.value.includes(asset.id))) {
    return { width: expanded.value ? '100%' : `${width}px`, minHeight: '96px', flexShrink: 0,
      margin: expanded.value ? '0px' : '4px',
      marginBottom: expanded.value ? (index < props.media.length - 1 ? '8px' : '0px') : '4px' }
  }
  if (!expanded.value) {
    const columns = nativeColumns.value
    const size = Math.max(0, (width - (columns - 1) * 8) / columns)
    return { width: `${size}px`, height: `${size}px`, margin: '4px', flexShrink: 0 }
  }
  const windowHeight = Number.parseFloat(insets.value['--mobile-window-height'] || '')
  const height = Math.min(width / ratio(asset), windowHeight > 0 ? windowHeight * .78 : Infinity)
  return { width: '100%', height: `${height}px`, flexShrink: 0,
    marginBottom: index < props.media.length - 1 ? '8px' : '0px' }
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return { '--gallery-ratio': String(ratio(asset)) }
  // #endif
}
function imageLoaded(asset: MobileGalleryMedia, event: unknown) {
  if (!loaded.value.includes(asset.id)) loaded.value.push(asset.id)
  // Thumbnails use the reserved frame even when a legacy upload has missing
  // or incorrect dimensions. aspectFit preserves the whole single photo.
  if (!props.full) return
  const detail = (event as { detail?: { width?: number; height?: number } } | null)?.detail
  const width = Number(detail?.width), height = Number(detail?.height)
  if (width > 0 && height > 0) dimensions.value[asset.id] = { width, height }
}
function duration(value?: number) {
  if (!value || !Number.isFinite(value)) return ''
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`
}
async function refreshSelectedVideoSrc() {
  const asset = selected.value
  const scope = props.scope
  if (!videoOpen.value || !asset || !props.refreshVideoSrc) return undefined
  const url = await props.refreshVideoSrc(asset.id)
  if (!videoOpen.value || scope !== props.scope || selected.value !== asset) return undefined
  return url
}
function open(asset: MobileGalleryMedia, event?: Event) {
  if (props.inactive || !allowAction() || !asset.url) return
  if (asset.kind === 'video') {
    // #ifdef H5
    trigger.value = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // #endif
    selected.value = asset; videoOpen.value = true
  } else {
    const images = props.media.filter(item => item.kind !== 'video' && item.url)
    const refresh = props.refreshImageUrls
    imageViewer.value?.open(images.map(item => item.url!), props.label, images.findIndex(item => item.id === asset.id), event,
      refresh ? {
        prepare: () => refresh(images.map(item => item.id)),
        retry: async page => (await refresh([images[page].id], true))?.[0]
      } : undefined)
  }
}
function posterLoading(id: string) {
  return posterPending.value.includes(id) || Boolean(posters.value[id] && !loaded.value.includes(id))
}
function posterError(asset: MobileGalleryMedia) {
  delete posters.value[asset.id]
}
function retry(fromKeyboard = false) {
  if (!allowAction() || props.busy) return
  // #ifdef H5
  const active = fromKeyboard ? document.activeElement : null
  const container = active?.closest('.mobile-media-gallery')
  const index = props.media.findIndex(asset => failed.value.includes(asset.id) || !asset.url)
  // #endif
  failed.value = []; loaded.value = []; attempt.value++; loadPosters(true); emit('retry')
  // #ifdef H5
  if (active && container) void nextTick(() => {
    if (!container.isConnected || active.isConnected) return
    const focused = document.activeElement
    if (focused && focused !== document.body && focused !== document.documentElement) return
    const item = container.querySelectorAll('.mobile-media-gallery__item')[Math.max(0, index)]
    const preview = item?.querySelector<HTMLElement>('.mobile-media-gallery__preview') ?? container.querySelector<HTMLElement>('.mobile-media-gallery__preview')
    preview?.focus()
  })
  // #endif
}
</script>
<template>
  <view class="mobile-media-gallery" data-longpress-ignore="true" @longpress.stop>
    <view class="mobile-media-gallery__grid" :class="{ 'mobile-media-gallery__grid--expanded': expanded, 'mobile-media-gallery__grid--timed': timed && !expanded }" :style="gridStyle" :aria-label="label" :aria-busy="pending || undefined">
      <view v-for="(asset,index) in galleryItems" :key="`${asset.id}-${asset.url || ''}-${attempt}`" class="mobile-media-gallery__item"
        :class="{ 'mobile-media-gallery__item--expanded': expanded, 'mobile-media-gallery__item--unavailable': !pending && (!asset.url || failed.includes(asset.id)) }"
        :style="tileStyle(asset,index)">
        <view v-if="asset.kind !== 'video' && asset.url && !loaded.includes(asset.id) && !failed.includes(asset.id)"
          class="mobile-media-gallery__poster-loading" aria-hidden="true">
          <MobileIcon name="photo" size="24px" tone="muted" />
        </view>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction v-if="asset.url && !failed.includes(asset.id)" class="mobile-action mobile-media-gallery__preview" :aria-label="asset.kind === 'video' ? `播放视频，第${index + 1}项${duration(asset.duration) ? '，时长' + duration(asset.duration) : ''}` : `${label}，查看大图，第${index + 1}项`" @click="open(asset)" role="button" tabindex="0" hover-class="mobile-action--pressed"  >
          <template v-if="asset.kind === 'video'">
            <image v-if="posters[asset.id]" class="mobile-media-gallery__image" :src="posters[asset.id]" :mode="full || (!compact && media.length === 1) ? 'aspectFit' : 'aspectFill'" aria-hidden="true" @load="imageLoaded(asset,$event)" @error="posterError(asset)" />
            <view v-if="posterLoading(asset.id)" class="mobile-media-gallery__poster-loading">
              <MobileLoadingStatus label="正在加载视频封面" indicator-only />
            </view>
            <view v-else class="mobile-media-gallery__play" aria-hidden="true"><MobileIcon name="play" :size="32" color="#ffffff" /></view>
            <text v-if="duration(asset.duration)" class="mobile-media-gallery__duration" aria-hidden="true">{{ duration(asset.duration) }}</text>
          </template>
          <image v-else class="mobile-media-gallery__image" :src="asset.url" :mode="full || (!compact && media.length === 1) ? 'aspectFit' : 'aspectFill'" lazy-load aria-hidden="true" @load="imageLoaded(asset,$event)" @error="failed.push(asset.id)" />
        </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button v-if="asset.url && !failed.includes(asset.id)" class="mobile-action mobile-media-gallery__preview" :aria-label="asset.kind === 'video' ? `播放视频，第${index + 1}项${duration(asset.duration) ? '，时长' + duration(asset.duration) : ''}` : `${label}，查看大图，第${index + 1}项`" @click="open(asset, $event)" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">
          <template v-if="asset.kind === 'video'">
            <image v-if="posters[asset.id]" class="mobile-media-gallery__image" :src="posters[asset.id]" :mode="full || (!compact && media.length === 1) ? 'aspectFit' : 'aspectFill'" aria-hidden="true" @load="imageLoaded(asset,$event)" @error="posterError(asset)" />
            <view v-if="posterLoading(asset.id)" class="mobile-media-gallery__poster-loading">
              <MobileLoadingStatus label="正在加载视频封面" indicator-only />
            </view>
            <view v-else class="mobile-media-gallery__play" aria-hidden="true"><MobileIcon name="play" :size="32" color="#ffffff" /></view>
            <text v-if="duration(asset.duration)" class="mobile-media-gallery__duration" aria-hidden="true">{{ duration(asset.duration) }}</text>
          </template>
          <image v-else class="mobile-media-gallery__image" :src="asset.url" :mode="full || (!compact && media.length === 1) ? 'aspectFit' : 'aspectFill'" lazy-load aria-hidden="true" @load="imageLoaded(asset,$event)" @error="failed.push(asset.id)" />
        </button>
<!-- #endif -->
        <view v-else-if="pending" class="mobile-media-gallery__poster-loading" aria-hidden="true">
          <MobileIcon :name="asset.kind === 'video' ? 'play' : 'photo'" size="24px" tone="muted" />
        </view>
        <view v-else class="mobile-media-gallery__unavailable" role="status"><MobileIcon name="photo" size="24px" tone="muted" /><text class="mobile-media-gallery__unavailable-label">{{ galleryItems.length < media.length ? media.length + ' 个附件暂不可用' : asset.kind === 'video' ? '视频暂不可用' : '照片暂不可用' }}</text></view>
      </view>
    </view>
    <template v-if="!pending">
    <!-- #ifdef APP && VUE3-VAPOR -->
      <MobileAction v-if="failed.length || media.some(asset => !asset.url)" variant="link"
        class="mobile-media-gallery__retry mobile-media-gallery__retry--separate" :disabled="busy" @click="retry()">
        <text class="mobile-media-gallery__retry-label">{{ busy ? '正在读取…' : '重新读取附件' }}</text>
      </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
      <button v-if="failed.length || media.some(asset => !asset.url)"
        class="mobile-action mobile-action--link mobile-media-gallery__retry mobile-media-gallery__retry--separate"
        :disabled="busy" @click="retry()" role="button" :tabindex="busy ? -1 : 0" :aria-disabled="busy || undefined"
        hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateActionKey($event,()=>retry(true))">
        <text class="mobile-media-gallery__retry-label">{{ busy ? '正在读取…' : '重新读取附件' }}</text>
      </button>
<!-- #endif -->
    </template>
    <MobileImagePreview ref="imageViewer" />
    <MobileVideoViewer v-model="videoOpen" :src="selected?.url || ''" :poster="selected ? posters[selected.id] : undefined" :trigger="trigger" :refresh-src="refreshVideoSrc ? refreshSelectedVideoSrc : undefined" />
  </view>
</template>
<style scoped>
.mobile-media-gallery { display: flex; flex-direction: column; min-width: 0; }
.mobile-media-gallery__grid { min-width: 0; }
.mobile-media-gallery__item { position: relative; min-width: 0; overflow: hidden; border-radius: 12px; background: var(--tms-surface-muted,var(--tms-bg)); }
/* #ifndef APP */
.mobile-media-gallery { gap: 8px; }
.mobile-media-gallery__grid { gap: 8px; }
.mobile-media-gallery__item { aspect-ratio: 1; }
.mobile-media-gallery__item.mobile-media-gallery__item--unavailable { grid-column: 1 / -1; aspect-ratio: auto; }
.mobile-media-gallery__grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); }
/* Leave space below the centered 36px play mark for the duration and its inset. */
.mobile-media-gallery__grid--timed { grid-template-columns: repeat(auto-fill,minmax(min(100%,max(calc((100% - 16px) / 3),calc(56px + var(--mobile-type-caption, .75rem) * 3))),1fr)); }
.mobile-media-gallery__grid--expanded { grid-template-columns: minmax(0,1fr); }
.mobile-media-gallery__item--expanded { aspect-ratio: var(--gallery-ratio); max-height: 78vh; }
/* #endif */
/* #ifdef APP */
.mobile-media-gallery__grid { display: flex; flex-direction: row; flex-wrap: wrap; }
.mobile-media-gallery__item { width: 31%; }
.mobile-media-gallery__item--expanded { width: 100%; }
.mobile-media-gallery__retry--separate { margin-top: 8px; }
.mobile-media-gallery__unavailable-label { margin-top: 8px; }
/* #endif */
.mobile-media-gallery__preview.mobile-action { display: flex; width: 100%; height: 100%; min-width: 0; min-height: 48px; padding: 0; border-radius: 12px; background: transparent; color: var(--mobile-workspace-text,var(--tms-text)); }
.mobile-media-gallery__image { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.mobile-media-gallery__play, .mobile-media-gallery__poster-loading { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); }
.mobile-media-gallery__play { width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: #18211edb; color: #fff; }
.mobile-media-gallery__duration { position: absolute; right: 6px; bottom: 6px; border-radius: 4px; background: #18211edb; color: #fff; padding: 1px 5px; font-size: var(--mobile-type-caption, .75rem); line-height: 1.5; }
.mobile-media-gallery__unavailable { display: flex; flex-direction: column; justify-content: center; align-items: center; min-height: 96px; color: var(--mobile-workspace-muted,var(--tms-muted)); font-size: var(--mobile-type-label, .875rem); padding: 8px; box-sizing: border-box; }
.mobile-media-gallery__unavailable-label { flex-shrink: 0; color: var(--mobile-workspace-muted,var(--tms-muted)); font-size: var(--mobile-type-label, .875rem); line-height: 1.5; text-align: center; }
.mobile-media-gallery__retry.mobile-action { align-self: flex-start; min-height: 48px; padding: 8px 0; color: var(--mobile-workspace-accent,var(--tms-primary)); font-size: var(--mobile-type-action, .875rem); }
.mobile-media-gallery__retry-label { color: var(--mobile-workspace-accent,var(--tms-primary)); font-size: var(--mobile-type-action, .875rem); line-height: 1.5; }
/* #ifndef APP */
.mobile-media-gallery__duration { font-variant-numeric: tabular-nums; }
.mobile-media-gallery__unavailable { gap: 8px; }
/* #endif */
</style>
