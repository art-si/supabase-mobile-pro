<script setup lang="ts">
import { computed, getCurrentInstance, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { configuredNativeMapProvider, createNativeMapLoadDeadline, createNativeMapRegionEvents, type NativeMapEvent } from '../../../utils/map/native-map'

// #ifdef APP-ANDROID
import { createNativeMapPitch, visibleMapRegion } from '../../../utils/map/native-map'
import { projectMobileMap, setMobileMapPitch, fitMobileMapZoom, recenterMobileMap } from '../../../utils/map/native-map-bridge'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{
  mapId: string
  longitude: number
  latitude: number
  scale: number
  width: number
  height: number
  markers?: object[]
  polygons?: object[]
  polylines?: object[]
  interactive?: boolean
  threeDimensional?: boolean
  label?: string
  privacyAllowed?: boolean
}>(), { interactive: true, threeDimensional: false, label: '地图' })
const emit = defineEmits<{
  regionchange: [event: NativeMapEvent]
  updated: [event: NativeMapEvent]
  point: [event: NativeMapEvent]
  marker: [event: NativeMapEvent]
  error: [event: NativeMapEvent]
}>()
const scope = getCurrentInstance()?.proxy
const provider = configuredNativeMapProvider
const canMount = computed(() => provider !== 'amap' || props.privacyAllowed === true)
const rendered = ref(false)
const regionEvents = createNativeMapRegionEvents(provider, event => emit('regionchange', event))
let mounted = false, settled = false
const deadline = createNativeMapLoadDeadline(() => {
  settled = true
  emit('error', { type: 'error', detail: { type: 'initialization-timeout' } })
})
function onMapUpdated(event: NativeMapEvent) {
  if (!canMount.value) return
  settled = true
  rendered.value = true
  deadline.cancel()
  emit('updated', event)
}
function onMapError(event: NativeMapEvent) {
  settled = true
  rendered.value = false
  regionEvents.reset()
  deadline.cancel()
  emit('error', event)
}
onMounted(() => { mounted = true; if (canMount.value && !settled) deadline.start() })
onBeforeUnmount(() => { mounted = false; deadline.cancel() })
watch(() => [props.mapId, canMount.value], () => {
  deadline.cancel()
  settled = false
  rendered.value = false
  if (mounted && canMount.value) deadline.start()
}, { flush: 'sync' })
watch(() => [props.mapId, props.longitude, props.latitude, props.scale, props.threeDimensional, props.interactive, canMount.value],
  regionEvents.reset, { flush: 'sync' })
// #ifdef APP-ANDROID
const pitch = createNativeMapPitch(tilted => {
  if (mounted && rendered.value && canMount.value && provider === 'amap') {
    setMobileMapPitch(props.mapId, tilted)
  }
})
watch([() => props.mapId, canMount, rendered], pitch.reset, { flush: 'sync' })
onBeforeUnmount(pitch.reset)
watch([() => props.longitude, () => props.latitude, () => props.scale], () => {
  if (mounted && rendered.value && canMount.value && provider === 'amap') pitch.begin()
}, { flush: 'sync' })
watch([rendered, () => props.threeDimensional], ([ready, tilted], [previouslyReady]) => {
  if (ready && (previouslyReady || tilted)) pitch.request(!!tilted)
}, { flush: 'post' })
// #endif
const skew = computed(() => {
  // #ifdef APP-ANDROID
  if (provider === 'amap') return 0
  // #endif
  return props.threeDimensional ? 40 : 0
})
// The map belongs to this component's native scope, not its caller's scope.
function getMapContext() { return canMount.value ? uni.createMapContext(props.mapId, scope) : undefined }
async function project(inverse: boolean, first: number, second: number) {
  // #ifdef APP-ANDROID
  if (mounted && canMount.value && provider === 'amap' && Number.isFinite(first) && Number.isFinite(second)) {
    const id = props.mapId
    const result = await projectMobileMap(id, inverse, first, second)
    if (!result || !mounted || props.mapId !== id || !canMount.value) return
    const coordinates = result.split(',').map(Number)
    if (coordinates.length === 2 && coordinates.every(Number.isFinite)) return coordinates
  }
  // #endif
  return undefined
}
async function toScreenLocation(point: { longitude: number; latitude: number }) {
  const pixel = await project(false, point.longitude, point.latitude)
  return pixel ? { x: pixel[0]!, y: pixel[1]! } : undefined
}
async function fromScreenLocation(point: { x: number; y: number }) {
  const location = await project(true, point.x, point.y)
  return location ? { longitude: location[0]!, latitude: location[1]! } : undefined
}
function getVisibleRegion() {
  // #ifdef APP-ANDROID
  if (mounted && canMount.value && provider === 'amap' && props.threeDimensional)
    return visibleMapRegion(props.width, props.height, fromScreenLocation)
  // #endif
  return undefined
}
// A resize can send an early region end. Only a measured viewport can
// confirm that the programmatic camera reached its destination.
function viewportSettled() {
  // #ifdef APP-ANDROID
  pitch.finish()
  // #endif
}
function fitViewportZoom() {
  // #ifdef APP-ANDROID
  if (!mounted || !rendered.value || !canMount.value || provider !== 'amap') return
  fitMobileMapZoom(props.mapId, props.scale, props.longitude, props.latitude)
  // #endif
}
function restoreCenter(fail: () => void) {
  // #ifdef APP-ANDROID
  if (!mounted || !rendered.value || !canMount.value || provider !== 'amap') return false
  // Never call the no-argument (device location) form of moveToLocation.
  const { longitude, latitude } = props
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
      !Number.isFinite(latitude) || Math.abs(latitude) > 90) return false
  try {
    if (recenterMobileMap(props.mapId, longitude, latitude)) return true
    const map = getMapContext()
    if (!map?.moveToLocation) return false
    pitch.begin()
    map.moveToLocation({ longitude, latitude, fail })
    return true
  } catch { pitch.finish(); return false }
  // #endif
  // #ifndef APP-ANDROID
  return false
  // #endif
}
defineExpose({ getMapContext, toScreenLocation, fromScreenLocation, getVisibleRegion, fitViewportZoom, restoreCenter, viewportSettled })
</script>

<template>
  <view class="mobile-native-map" :style="{ width: width + 'px', height: height + 'px' }">
    <map v-if="canMount" :id="mapId" class="mobile-native-map__surface"
      :style="{ width: width + 'px', height: height + 'px' }"
      :longitude="longitude" :latitude="latitude" :scale="scale"
      :markers="markers" :polygons="polygons" :polyline="polylines"
      :show-location="false" :enable-scroll="interactive && rendered" :enable-zoom="interactive && rendered"
      :enable-rotate="false" :enable-overlooking="false" :enable-3D="threeDimensional" :enable-poi="true"
      :skew="skew" :show-compass="false" :enable-traffic="false" :aria-label="label"
      @regionchange="regionEvents.handle" @updated="onMapUpdated"
      @tap="$emit('point', $event)" @poitap="$emit('point', $event)"
      @markertap.stop="$emit('marker', $event)" @callouttap.stop="$emit('marker', $event)"
      @error="onMapError" />
    <view v-if="!rendered" class="mobile-native-map__cover" aria-hidden="true" />
  </view>
</template>

<style scoped>
.mobile-native-map { position: absolute; left: 0; top: 0; }
.mobile-native-map__surface, .mobile-native-map__cover { position: absolute; left: 0; top: 0; }
.mobile-native-map__cover {
  right: 0;
  bottom: 0;
  z-index: 1;
  background-color: var(--mobile-workspace-canvas, #f5f7f5);
}
</style>
