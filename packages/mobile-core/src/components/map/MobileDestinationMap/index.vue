<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { pointMapFrame } from '../../../utils/map/map-tiles'
import { systemInsetsKey } from '../../../composables/layout/system-insets'
import MobileAction from '../../actions/MobileAction/index.vue'

const props = defineProps<{ points: { longitude: number; latitude: number }[] }>()
const insets = inject(systemInsetsKey, null)
const width = computed(() => Math.ceil(parseFloat(insets?.value['--mobile-window-width'] || '0') || uni.getWindowInfo().windowWidth))
const attempt = ref(0)
const failed = ref(false)
const remaining = ref(0)
const frame = computed(() => pointMapFrame(props.points, width.value, 184))
const tiles = computed(() => {
  const generation = attempt.value
  return frame.value.tiles
    .map(tile => ({ ...tile, generation }))
})

// Discard callbacks from the previous location or a dismissed preview.
watch(frame, () => { attempt.value++ })
watch(tiles, (items, _, onCleanup) => {
  failed.value = !items.length
  remaining.value = items.length
  const timeout = setTimeout(() => { if (remaining.value > 0) failed.value = true }, 10000)
  onCleanup(() => clearTimeout(timeout))
}, { immediate: true })

function settle(generation: number, success: boolean) {
  if (generation !== attempt.value || failed.value) return
  if (!success) failed.value = true
  else remaining.value--
}
</script>

<template>
  <view class="destination-map">
    <view v-if="!failed" class="destination-map__stage" :style="{ width: width + 'px' }">
      <image v-for="tile in tiles" :key="tile.id + '-' + tile.generation" class="destination-map__tile"
        :style="tile.style" :src="tile.url" mode="scaleToFill" aria-hidden="true"
        @load="settle(tile.generation, true)" @error="settle(tile.generation, false)" />
      <view v-for="marker in frame.markers" :key="marker.id" class="destination-map__pin" :style="marker.style">
        <text v-if="points.length > 1" class="destination-map__number">{{ marker.id }}</text>
      </view>
    </view>
    <view v-if="failed" class="destination-map__state">
      <text class="destination-map__message">底图未能加载，请检查网络</text>
      <MobileAction variant="link" @click="attempt++"><text class="destination-map__retry">重新加载</text></MobileAction>
    </view>
    <view v-else-if="remaining > 0" class="destination-map__state">
      <text class="destination-map__message">正在加载地图…</text>
    </view>
    <text v-if="!failed && remaining === 0" class="destination-map__credit">© 高德地图</text>
  </view>
</template>

<style scoped lang="scss">
.destination-map {
  position: relative;
  height: 184px;
  flex-direction: column;
  overflow: hidden;
  border-radius: 14px;
  background-color: var(--mobile-workspace-surface);
  display: flex;
  align-items: center;
  justify-content: center;
}
.destination-map__stage { position: relative; height: 184px; flex-shrink: 0; }
.destination-map__tile { position: absolute; }
.destination-map__state {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background-color: var(--mobile-workspace-surface);
}
.destination-map__message { font-size: var(--mobile-type-label); color: var(--mobile-workspace-muted); }
.destination-map__retry { font-size: var(--mobile-type-name); color: var(--mobile-workspace-accent); font-weight: 600; }
.destination-map__pin {
  position: absolute;
  width: 22px;
  height: 22px;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #fff;
  background-color: var(--mobile-workspace-accent);
  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.38);
}
.destination-map__number { font-size: 12px; color: #fff; font-weight: 700; }
.destination-map__credit {
  position: absolute;
  right: 6px;
  bottom: 5px;
  padding: 2px 5px;
  background-color: rgba(255, 255, 255, 0.9);
  color: #343438;
  border-radius: 5px;
  font-size: 11px;
}
</style>
