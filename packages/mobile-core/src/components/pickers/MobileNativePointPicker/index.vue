<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import MobileNativeMap from '../../map/MobileNativeMap/index.vue'
import MobileLoadingStatus from '../../feedback/MobileLoadingStatus/index.vue'
import type { NativeMapEvent, NativeMapLocation } from '../../../utils/map/native-map'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const props = defineProps<{
  mapId: string
  initial?: NativeMapLocation
  overview: NativeMapLocation
  pin: string
  width: number
  height: number
  allowed: boolean
  tilted?: boolean
}>()
const emit = defineEmits<{ pick: [point: NativeMapLocation]; ready: []; failure: []; moving: [active: boolean] }>()
const surface = ref<InstanceType<typeof MobileNativeMap>>()
const ready = ref(false)
const camera = ref(props.initial || props.overview)
const zoom = ref(props.initial ? 16 : 4)
let revision = 0
let deadline: ReturnType<typeof setTimeout> | undefined
function invalidate() {
  clearTimeout(deadline)
  return ++revision
}
onBeforeUnmount(invalidate)
watch(() => props.allowed, allowed => {
  if (allowed) return
  invalidate()
  ready.value = false
  emit('moving', false)
})

// Search and explicit GPS actions always take precedence over an old camera read.
function recenter(point: NativeMapLocation) {
  if (!props.allowed) return
  invalidate()
  emit('moving', false)
  camera.value = { longitude: point.longitude, latitude: point.latitude }
  zoom.value = zoom.value < 15 ? 16 : zoom.value
}
function changeZoom(step: number) {
  if (!ready.value || !props.allowed) return
  zoom.value = Math.min(20, Math.max(3, Math.round(zoom.value) + step))
}
defineExpose({ recenter, changeZoom })

function onReady() {
  if (ready.value || !props.allowed) return
  ready.value = true
  emit('ready')
}
function fail() {
  invalidate()
  emit('moving', false)
  emit('failure')
}
function select(point: Partial<NativeMapLocation>, tapped: boolean, scale?: number) {
  const { longitude, latitude } = point
  if (typeof longitude !== 'number' || !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
      typeof latitude !== 'number' || !Number.isFinite(latitude) || Math.abs(latitude) > 90) {
    fail()
    return
  }
  invalidate()
  const selected = { longitude, latitude }
  // Keep the last native camera in sync. Re-selecting the original search
  // result after a drag must produce a real change to the bound coordinates.
  if (tapped) recenter(selected)
  else {
    camera.value = selected
    if (typeof scale === 'number' && Number.isFinite(scale) && scale >= 3 && scale <= 20) zoom.value = scale
    emit('moving', false)
  }
  emit('pick', selected)
}
function tap(event: NativeMapEvent) {
  if (!ready.value || !props.allowed || !event.detail) return
  // Some hosts also bubble an ordinary tap without any geographic data.
  if (event.detail.longitude == null || event.detail.latitude == null) return
  select(event.detail, true)
}
function region(event: NativeMapEvent) {
  if (!ready.value || !props.allowed) return
  const cause = event.causedBy || event.detail?.causedBy
  if (cause !== 'drag' && cause !== 'gesture' && cause !== 'scale') return
  const phase = event.detail?.type || event.type
  if (phase === 'begin') {
    invalidate()
    emit('moving', true)
    return
  }
  if (phase !== 'end') return
  const scale = event.detail?.scale
  if (event.detail?.centerLocation) return select(event.detail.centerLocation, false, scale)
  // Some native runtimes omit the center. Read the map, never the device GPS.
  const request = invalidate()
  emit('moving', true)
  const reject = () => { if (request === revision) fail() }
  deadline = setTimeout(reject, 2500)
  try {
    const context = surface.value?.getMapContext()
    if (!context) return reject()
    context.getCenterLocation({
      success(point) { if (request === revision && props.allowed) select(point, false, scale) },
      fail: reject
    })
  } catch { reject() }
}
</script>

<template>
  <view v-if="allowed" class="mobile-point-map" :style="{ width: width + 'px', height: height + 'px' }">
    <MobileNativeMap ref="surface" :map-id="mapId" class="mobile-point-surface" :longitude="camera.longitude"
      :latitude="camera.latitude" :scale="zoom" :width="width" :height="height"
      :three-dimensional="tilted" :privacy-allowed="allowed" label="地图，可点按、拖动或双指缩放选点"
      @point="tap" @regionchange="region" @updated="onReady" @error="fail" />
    <image v-if="ready" class="mobile-point-pin" aria-hidden="true" :src="pin"
      :style="{ left: (width / 2 - 16) + 'px', top: (height / 2 - 40) + 'px' }" />
    <view v-else class="mobile-point-loading"><MobileLoadingStatus label="正在加载地图" block /></view>
  </view>
</template>

<style scoped>
.mobile-point-map { position: relative; display: flex; align-items: center; justify-content: center; }
.mobile-point-pin { position: absolute; width: 32px; height: 42px; pointer-events: none; z-index: 2; }
.mobile-point-loading { position: relative; z-index: 2; }
</style>
