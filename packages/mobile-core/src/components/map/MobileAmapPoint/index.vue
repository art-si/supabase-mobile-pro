<script setup lang="ts">
import { getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue'
import { staticMapSelection, type MapFrame, type MapTouch } from '../../../utils/map/amap/amap-static-point'
import type { LocationCoordinates } from '../../../utils/map/location/location'

const props = defineProps<{ image: string; center: LocationCoordinates }>()
const emit = defineEmits<{ pick: [point: LocationCoordinates]; error: []; moving: [active: boolean] }>()
const host = getCurrentInstance()?.proxy
const cursor = ref<{ left: string; top: string }>()
let gesture = 0
let frame: MapFrame | undefined
let last: MapTouch | undefined
let ended = false

// Query the live frame on each touch, including after rotation, keyboard or scroll.
function begin(event: { touches: ArrayLike<MapTouch> }) {
  if (event.touches.length !== 1 || !host) return cancel()
  const id = ++gesture
  last = event.touches[0]
  frame = undefined
  ended = false
  emit('moving', true)
  uni.createSelectorQuery().in(host).select('.map-touch').boundingClientRect(result => {
    if (id !== gesture) return
    if (!result || Array.isArray(result)) return cancel()
    frame = { left: Number(result.left), top: Number(result.top), width: Number(result.width), height: Number(result.height) }
    update()
  }).exec()
}
function update() {
  if (!frame || !last) return
  const value = staticMapSelection(props.center, frame, last)
  if (ended) {
    cancel()
    // No requests while the finger is moving. The page owns confirmation.
    if (value) emit('pick', value.point)
    return
  }
  cursor.value = value ? { left: (value.x - 10) + 'px', top: (value.y - 10) + 'px' } : undefined
}
function move(event: { touches: ArrayLike<MapTouch> }) {
  if (!last || event.touches.length !== 1) return cancel()
  last = event.touches[0]
  update()
}
function end(event: { changedTouches: ArrayLike<MapTouch> }) {
  if (!last) return
  last = event.changedTouches[0] || last
  ended = true
  update()
}
function cancel() {
  gesture++
  last = undefined
  frame = undefined
  cursor.value = undefined
  emit('moving', false)
}
watch(() => props.image, cancel)
onBeforeUnmount(cancel)
</script>

<template>
  <view class="map-touch" aria-label="高德地图，点按或拖动选择地点" @touchstart="begin"
    @touchmove.stop.prevent="move" @touchend="end" @touchcancel="cancel">
    <image :src="image" class="map-image" mode="aspectFit" @error="emit('error')" />
    <view v-if="cursor" class="map-cursor" :style="cursor" />
  </view>
</template>

<style scoped>
.map-touch { position: relative; width: 100%; height: 100%; }
.map-image { display: block; width: 100%; height: 100%; }
.map-cursor {
  position: absolute; width: 20px; height: 20px; box-sizing: border-box; border-radius: 10px;
  border: 3px solid white; background-color: var(--mobile-workspace-accent, #127464);
  box-shadow: 0 1px 6px #0006; pointer-events: none;
}
</style>
