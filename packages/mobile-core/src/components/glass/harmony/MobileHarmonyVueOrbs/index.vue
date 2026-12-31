<script setup lang="ts">
// Two states of LiquidGlass-Vue 0.7.1 GlassThinkingOrbs (MIT, vendor/liquid-glass/LICENSE.vue.txt).
import { computed, getCurrentInstance, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { createFrameScheduler } from '../../../../utils/layout/frame-scheduler'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import { beginTrack, openTrackCanvas } from '../../../../utils/glass/native/native-glass-tracks'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import MobileGlassRim from '../../surfaces/MobileGlassRim/index.vue'

const props = defineProps<{ planning?: boolean }>()
const size = computed(() => props.planning ? 40 : 44)
const owner = getCurrentInstance()!
const id = 'vue-orbs-' + owner.uid
const canvasId = id + '-canvas'
const theme = inject(systemInsetsKey, null)
const glass = useControlGlass()
const visible = ref(true)
let ctx: CanvasRenderingContext2D | undefined
let disposed = false
let elapsed = 0
let previous = 0
let nextCheck = 0
let reduced = false
let retry: ReturnType<typeof setTimeout> | undefined
const frames = createFrameScheduler(paint)
const circle = 2 * Math.PI
const bands = Array.from({ length:9 }, (_, i) => {
  const fraction = (i + .5) / 9
  const y = 2 * fraction - 1
  return { fraction, y, radius:Math.sqrt(1 - y*y) }
})

function particles(context: CanvasRenderingContext2D, t: number, center: number) {
  const tilt = .35 + .28 * Math.sin(t * .85)
  const sin = Math.sin(tilt), cos = Math.cos(tilt)
  const spacing = .46 + .1 * Math.sin(t * 2)
  context.fillStyle = theme?.value['--mobile-workspace-ink'] || '#161619'
  for (let row = 0; row < (props.planning ? 3 : bands.length); row++) {
    const band = bands[row]
    const wave = band.fraction * 2 + .4 * Math.sin(t + band.fraction * circle)
    for (let i = 0; i < 18; i++) {
      const p = i / 18
      let x, y, alpha
      if (props.planning) {
        x = 1 - 4 * Math.abs(p - .5)
        y = (row - 1) * spacing + (p < .5 ? -.36 : .36) * (1 - Math.abs(x))
        alpha = .7 + .3 * Math.cos(t * 3 - row * 2)
      } else {
        const angle = circle * p + t * .68 + wave
        const z = band.radius * Math.sin(angle)
        const height = band.y + .24 * band.radius * Math.sin(angle * 2 + t * 1.6 + band.fraction * 3)
        x = band.radius * Math.cos(angle)
        y = height * cos - z * sin
        const depth = (z * cos + height * sin + 1) / 2
        alpha = (.26 + .74 * depth) * (.72 + .28 * Math.cos(angle + band.fraction * 4))
      }
      const radius = (.245 + .21 * alpha) * (props.planning ? 1.36 : 1) / 9
      context.globalAlpha = Math.min(1, alpha)
      context.beginPath()
      context.arc(center * (1 + .86*x), center * (1 + .86*y), center * radius, 0, circle)
      context.fill()
    }
  }
  context.globalAlpha = 1
}

function inViewport() {
  const api = uni as unknown as { getElementById?(key:string): {
    getBoundingClientRect(): { top:number; height:number }
  } | null }
  const box = api.getElementById?.(id)?.getBoundingClientRect()
  const height = parseFloat(theme?.value['--mobile-window-height'] || '') || Infinity
  return !box || (box.height > 0 && box.top < height && box.top + box.height > 0)
}
function paint() {
  if (!ctx || disposed || !visible.value) return
  const now = Date.now()
  if (now >= nextCheck) {
    if (!inViewport()) {
      previous = 0
      retry = setTimeout(paint, 250)
      return
    }
    nextCheck = now + 200
  }
  if (previous && !reduced) elapsed += Math.min(.08, (now - previous) / 1000)
  previous = now
  const scale = beginTrack(ctx, size.value, size.value, 1)
  if (scale) particles(ctx, elapsed, scale * size.value / 2)
  if (!reduced) frames.schedule()
}
function stop() {
  previous = nextCheck = 0
  clearTimeout(retry)
  frames.cancel()
}
function refresh() {
  stop()
  if (!ctx || !visible.value || disposed) return
  reduced = !glass.value || bindGlass(id, canvasId, false) === 0
  frames.schedule()
}
onMounted(() => openTrackCanvas(canvasId, owner.proxy, context => {
  if (disposed) return
  ctx = context
  refresh()
}))
onPageHide(() => { visible.value = false })
onPageShow(() => { visible.value = true })
watch([visible, glass, () => theme?.value['--mobile-workspace-ink']], refresh)
onBeforeUnmount(() => { disposed = true; stop(); ctx = undefined })
</script>

<template>
  <view :id="id" class="orbs" role="status">
    <MobileGlassRim v-if="glass" />
    <canvas :id="canvasId" type="2d" aria-hidden="true" :style="{ width:size+'px', height:size+'px' }" />
    <text class="label">{{ planning ? '加载动效' : '正在思考…' }}</text>
  </view>
</template>
<style scoped>
.orbs { position:relative; align-self:center; flex-direction:row; align-items:center; border-radius:36px; padding:8px 20px 8px 12px; background-color:var(--mobile-workspace-surface); }
.label { margin-left:8px; color:var(--mobile-workspace-ink); font-size:15px; font-weight:500; }
</style>
