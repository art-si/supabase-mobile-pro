<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { createNativeWave, type NativeSweep, type WaveLayer } from '../../../../utils/glass/native/native-glass-wave'
import { updateGlassWave } from '../../../../utils/glass/render/glass-bridge'

const props = defineProps<{ request: NativeSweep }>()
const emit = defineEmits<{ done: [] }>()
const layers = shallowRef<WaveLayer[]>([])
const request = props.request
const wave = createNativeWave(request)
let timer: ReturnType<typeof setTimeout> | undefined
let attached = false
let available = true
let start = 0

function release() {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
  if (!attached) return
  attached = false
  try { updateGlassWave(request.host, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0) } catch { /* host detached */ }
}

function frame() {
  const elapsed = Math.max(0, Date.now() - start)
  if (elapsed >= wave.durationMs) {
    release()
    emit('done')
    return
  }
  const f = wave.sample(elapsed)
  const s = wave.style
  if (available) {
    try {
      // Release the GPU pass once the lens has settled. The rim fades on its own.
      if (f.launched && f.energy === 0 && f.gravity === 0) {
        release()
        available = false
      } else {
        const mode = updateGlassWave(request.host, f.width, f.ox, f.oy, f.spine, f.radius, f.squash,
          f.time, f.swell, f.tilt, f.hold, f.energy * s.amplitude, s.lensWidth, f.gravity,
          s.aberration, f.energy * s.blur)
        if (mode === 0) {
          release()
          emit('done')
          return
        }
        attached = available = mode > 0
      }
    } catch {
      release()
      available = false
    }
  }
  layers.value = wave.layers()
  timer = setTimeout(frame, f.hasCleared ? 50 : 16)
}

onMounted(() => { start = Date.now(); frame() })
onBeforeUnmount(release)
</script>

<template>
  <view class="mobile-glass-wave" aria-hidden="true">
    <view v-for="(style, index) in layers" :key="index" class="mobile-glass-wave__layer" :style="style" />
  </view>
</template>

<style scoped>
.mobile-glass-wave {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 31;
  overflow: hidden;
  pointer-events: none;
}
.mobile-glass-wave__layer {
  position: absolute;
  border-style: solid;
  border-width: 0;
  pointer-events: none;
}
</style>
