<script setup lang="ts">
import { getCurrentInstance, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
// #ifdef APP-ANDROID && VUE3-VAPOR
import { useNativeGlassReturn } from '../../../../composables/glass/controls/native-glass-return'
// #endif
import { inputMotion } from '../../../../utils/glass/motion/glass-input-motion'
import { paintInputLens } from '../../../../utils/glass/native/native-input-lens'
import { openTrackCanvas } from '../../../../utils/glass/native/native-glass-tracks'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import { updateGlassInput } from '../../../../utils/glass/render/glass-bridge'
import { createFrameScheduler } from '../../../../utils/layout/frame-scheduler'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{
  apart?: boolean
  raised?: boolean
  control?: number
}>(), { control: 46 })
const emit = defineEmits<{ paint: [visible: boolean] }>()
const palette = inject(systemInsetsKey, null)
const instance = getCurrentInstance()!
const id = 'glass-input-' + instance.uid
const vector = ref(false)
const frames = createFrameScheduler(draw)
const motion = inputMotion(!!props.apart)
let painted = false
let disposed = false
let last = 0
let still = false
let generation = 0
let canvas: CanvasRenderingContext2D | undefined
let retry = 0

function ready(value: boolean) {
  if (painted === value) return
  painted = value
  emit('paint', value)
}

function mountCanvas() {
  const ticket = ++generation
  vector.value = true
  void nextTick(() => {
    if (disposed || ticket !== generation) return
    openTrackCanvas(id + '-canvas', instance.proxy, ctx => {
      if (disposed || ticket !== generation) return
      canvas = ctx
      frames.schedule()
    })
  })
}

function draw() {
  if (disposed) return
  const dark = palette?.value['--mobile-glass-track'] === '#34353b'
  const now = Date.now()
  const frame = motion(!!props.apart, last ? (now - last) / 1000 : 0, still)
  last = now
  if (!vector.value) {
    let result = -1
    // #ifdef APP-ANDROID && VUE3-VAPOR
    try {
      result = updateGlassInput(id, frame.pull, frame.softness, frame.cross, Number(!!props.raised), dark)
    } catch { /* A previous version of the optional Android plugin may be installed. */ }
    if (result <= 0 && ++retry < (result === 0 ? 12 : 3)) { frames.schedule(); return }
    // #endif
    if (result <= 0) { ready(false); mountCanvas(); return }
    retry = 0
    ready(true)
  } else if (canvas) {
    try { ready(paintInputLens(canvas, props.control, frame, !!props.raised, dark)) }
    catch { ready(false); return }
  }
  if (frame.moving) frames.schedule()
  else last = 0
}

function refresh() {
  if (disposed) return
  still = bindGlass('', '', false) === 0
  if (!last) last = Date.now()
  frames.schedule()
}

onMounted(refresh)
watch(() => props.apart, refresh)
function repaint() {
  if (vector.value) mountCanvas()
  else refresh()
}
// #ifdef APP-ANDROID && VUE3-VAPOR
useNativeGlassReturn(repaint)
// #endif
watch(() => [props.control, props.raised, palette?.value['--mobile-glass-track'],
  palette?.value['--mobile-window-width']].join('/'), repaint, { flush: 'post' })
onBeforeUnmount(() => {
  disposed = true
  frames.cancel()
  canvas = undefined
  ready(false)
})
</script>

<template>
  <view :id="id" class="glass-input-layer" :flatten="false" aria-hidden="true">
    <canvas v-if="vector" :id="id + '-canvas'" class="glass-input-layer__canvas" type="2d" aria-hidden="true" />
  </view>
</template>

<style scoped>
.glass-input-layer {
  position: absolute;
  top: -12px;
  left: -12px;
  right: -12px;
  bottom: -20px;
  pointer-events: none;
}
.glass-input-layer__canvas { width: 100%; height: 100%; pointer-events: none; }
</style>
