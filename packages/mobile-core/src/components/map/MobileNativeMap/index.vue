<script setup lang="ts">
import { computed, getCurrentInstance, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { configuredNativeMapProvider, createNativeMapLoadDeadline, createNativeMapRegionEvents, type NativeMapEvent } from '../../../utils/map/native-map'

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
// The map belongs to this component's native scope, not its caller's scope.
function getMapContext() { return canMount.value ? uni.createMapContext(props.mapId, scope) : undefined }
defineExpose({ getMapContext })
</script>

<template>
  <view class="mobile-native-map" :style="{ width: width + 'px', height: height + 'px' }">
    <map v-if="canMount" :id="mapId" class="mobile-native-map__surface"
      :style="{ width: width + 'px', height: height + 'px' }"
      :longitude="longitude" :latitude="latitude" :scale="scale"
      :markers="markers" :polygons="polygons" :polyline="polylines"
      :show-location="false" :enable-scroll="interactive && rendered" :enable-zoom="interactive && rendered"
      :enable-rotate="false" :enable-overlooking="false" :enable-3D="threeDimensional" :enable-poi="true"
      :skew="threeDimensional ? 40 : 0" :show-compass="false" :enable-traffic="false" :aria-label="label"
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
