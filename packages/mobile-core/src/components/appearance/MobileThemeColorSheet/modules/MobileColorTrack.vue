<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount } from 'vue'
import { colorGrid, gridImage, hexToHsv, hsvToHex, type ThemeHsv } from '../../../../utils/appearance/theme-color'
// #ifndef H5
import { switchFinger, type SwitchFinger } from '../../../../utils/glass/models/glass-switch-model'
// #endif

type Frame = { left: number; top: number; width: number; height: number }
type Point = { clientX: number; clientY: number }
const props = defineProps<{
  kind: 'hue' | 'saturation' | 'brightness' | 'spectrum' | 'grid'
  h: number
  s: number
  v: number
}>()
const emit = defineEmits<{ change: [color: ThemeHsv] }>()
const spectrum = computed(() => props.kind === 'spectrum')
const grid = computed(() => props.kind === 'grid')
const gridSrc = computed(() => grid.value ? gridImage() : '')
const rows = colorGrid.length
const columns = colorGrid[0].length
const hex = computed(() => hsvToHex(props.h, props.s, props.v))
const cell = computed(() => {
  if (grid.value) {
    for (let row = 0; row < rows; row++) {
      const col = colorGrid[row].indexOf(hex.value)
      if (col >= 0) return row * columns + col
    }
  }
  return -1
})
const label = computed(() => ({
  grid: '颜色网格，使用方向键选色',
  hue: '色相', saturation: '饱和度', brightness: '亮度', spectrum: '光谱，左右调整色相，上下调整明度'
})[props.kind])
const max = computed(() => grid.value ? rows * columns : props.kind === 'hue' || spectrum.value ? 360 : 100)
const value = computed(() => grid.value ? cell.value + 1
  : props.kind === 'saturation' ? props.s : props.kind === 'brightness' ? props.v : props.h)
const colors = computed(() => {
  if (props.kind === 'saturation') return [hsvToHex(props.h, 0, props.v), hsvToHex(props.h, 100, props.v)]
  if (props.kind === 'brightness') return ['#000000', hsvToHex(props.h, props.s, 100)]
  return ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000']
})
const gradient = computed(() => 'linear-gradient(to right, ' + colors.value.join(', ') + ')')
// Lightness positions arbitrary HSV colors on the white → hue → black plane.
const lightness = computed(() => props.v * (1 - props.s / 200))
const thumb = computed(() => grid.value ? {
  left: (cell.value % columns + .5) / columns * 100 + '%',
  top: (Math.floor(cell.value / columns) + .5) / rows * 100 + '%',
  backgroundColor: hex.value
} : {
  left: value.value / max.value * 100 + '%',
  top: (spectrum.value ? 100 - lightness.value : 50) + '%',
  backgroundColor: props.kind === 'hue' ? hsvToHex(props.h, 100, 100) : hex.value
})
const valueText = computed(() => grid.value ? hex.value : spectrum.value
  ? '色相 ' + Math.round(props.h) + '°，明度 ' + Math.round(lightness.value) + '%'
  : Math.round(value.value) + (props.kind === 'hue' ? '°' : '%'))

function current() { return { h: props.h, s: props.s, v: props.v } }
// Keep a typed custom colour exact until the user actually navigates the grid.
function pickNearestCell() {
  const rgb = (color:string) => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16))
  const target = rgb(hex.value)
  let best = Infinity, x = 0, y = 0
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const channels = rgb(colorGrid[row][col])
      const distance = channels.reduce((sum, value, i) => sum + (value - target[i]) ** 2, 0)
      if (distance < best) {
        best = distance
        x = col
        y = row
      }
    }
  }
  pickCell(x, y)
}
function pickCell(col: number, row: number) {
  const color = colorGrid[Math.max(0, Math.min(rows - 1, row))][Math.max(0, Math.min(columns - 1, col))]
  if (color !== hex.value) emit('change', hexToHsv(color, props.h))
}
function pick(horizontal: number, vertical?: number) {
  const n = Math.round(Math.max(0, Math.min(max.value, horizontal)))
  const next = current()
  if (props.kind === 'saturation') next.s = n
  else if (props.kind === 'brightness') next.v = n
  else next.h = n
  if (spectrum.value && vertical !== undefined) {
    const y = Math.max(0, Math.min(100, vertical))
    next.s = Math.round(Math.min(100, y * 2))
    next.v = Math.round(Math.min(100, (100 - y) * 2))
  }
  if (next.h !== props.h || next.s !== props.s || next.v !== props.v) emit('change', next)
}

type Drag = { id?: number; origin: ThemeHsv; point: Point; frame?: Frame; ended?: boolean }
let drag: Drag | undefined
function update() {
  if (!drag?.frame) return
  const { frame, point } = drag
  const inset = spectrum.value || grid.value ? 0 : 14
  if (frame.width > inset * 2 && frame.height > 0) {
    const x = (point.clientX - frame.left - inset) / (frame.width - inset * 2)
    const y = (point.clientY - frame.top) / frame.height
    if (grid.value) pickCell(Math.floor(x * columns), Math.floor(y * rows))
    else pick(x * max.value, y * 100)
  }
  if (drag.ended) drag = undefined
}
function cancel() {
  if (drag?.frame) emit('change', drag.origin)
  drag = undefined
}
onBeforeUnmount(() => { drag = undefined })

// #ifdef H5
import { onMounted, ref } from 'vue'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
const target = ref<ElementTarget>()
const events = new AbortController()
// Uni's wrapped view events omit pointer capture details. Bind the same way as MobileGlassSlider.
onMounted(() => {
  const node = elementOf(target.value)
  if (!node) return
  const options = { signal: events.signal }
  node.addEventListener('pointerdown', pointerDown, options)
  node.addEventListener('pointermove', pointerMove, options)
  node.addEventListener('pointerup', pointerMove, options)
  node.addEventListener('pointercancel', pointerCancel, options)
  node.addEventListener('lostpointercapture', pointerCancel, options)
  window.addEventListener('blur', cancel, options)
})
onBeforeUnmount(() => events.abort())
function pointerDown(event: PointerEvent) {
  if (drag || !event.isPrimary || event.button !== 0) return
  event.stopPropagation()
  const node = event.currentTarget as HTMLElement
  // Flush the hex field's pending blur before the first drag writes a new color.
  node.closest<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true })
  node.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, origin: current(), point: event, frame: node.getBoundingClientRect() }
  update()
}
function pointerMove(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.id) return
  event.stopPropagation()
  drag.point = event
  drag.ended = event.type === 'pointerup'
  update()
}
function pointerCancel(event: PointerEvent) {
  if (event.pointerId === drag?.id) cancel()
}
// #endif
function key(event: KeyboardEvent) {
  if (drag) return
  const n = value.value
  const step = event.shiftKey ? 10 : 1
  const commands: Record<string, number> = {
    ArrowLeft: n - step, ArrowRight: n + step, ArrowUp: n + step, ArrowDown: n - step,
    Home: 0, End: max.value, PageUp: n + 10, PageDown: n - 10
  }
  if (!Object.prototype.hasOwnProperty.call(commands, event.key)) return
  event.preventDefault()
  event.stopPropagation()
  if (grid.value) {
    const col = cell.value % columns
    const row = Math.floor(cell.value / columns)
    if (event.key === 'End') pickCell(columns - 1, rows - 1)
    else if (event.key === 'Home') pickCell(0, 0)
    else if (cell.value < 0) pickNearestCell()
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') pickCell(col + (event.key === 'ArrowLeft' ? -1 : 1), row)
    else pickCell(col, row + (event.key.endsWith('Up') ? -1 : 1))
  } else if (spectrum.value && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
    pick(n, 100 - lightness.value + (event.key === 'ArrowUp' ? -step : step) / 2)
  } else pick(commands[event.key])
}

// #ifndef H5
type Contact = { touches: ArrayLike<SwitchFinger>; changedTouches: ArrayLike<SwitchFinger> }
const host = getCurrentInstance()?.proxy
function touchStart(event: Contact) {
  if (!host || event.touches.length !== 1) return
  const point = event.touches[0]
  const gesture: Drag = { id: point.identifier, origin: current(), point }
  drag = gesture
  // A quick tap can finish before the mini-program returns the live sheet bounds.
  uni.createSelectorQuery().in(host).select('.color-track').boundingClientRect(result => {
    if (gesture !== drag) return
    const box = Array.isArray(result) ? result[0] : result
    if (!box?.width || !box.height) return cancel()
    gesture.frame = { left: Number(box.left), top: Number(box.top), width: box.width, height: box.height }
    update()
  }).exec()
}
function touchMove(event: Contact, ended: boolean) {
  if (!drag) return
  const point = switchFinger(ended ? event.changedTouches : event.touches, drag.id)
  if (!point) return
  drag.point = point
  drag.ended = ended
  update()
}
// #endif
</script>

<template>
  <view class="color-track" :class="{ 'color-track--spectrum': spectrum, 'color-track--grid': grid }" data-drawer-no-drag="" @keydown="key"
    role="slider" tabindex="0" :aria-label="label" :aria-valuemin="0" :aria-valuemax="max"
    :aria-valuenow="value" :aria-valuetext="valueText">
    <image v-if="grid" class="color-track__grid" :src="gridSrc" mode="scaleToFill" aria-hidden="true" />
    <view v-else class="color-track__rail" :class="{ 'color-track__rail--spectrum': spectrum }" aria-hidden="true">
      <view v-if="!spectrum" class="color-track__cap" :style="{ backgroundColor: colors[0] }" />
      <view class="color-track__gradient" :style="{ backgroundImage: gradient }" />
      <view v-if="!spectrum" class="color-track__cap" :style="{ backgroundColor: colors[colors.length - 1] }" />
      <view v-if="spectrum" class="color-track__white" />
      <view v-if="spectrum" class="color-track__black" />
      <view class="color-track__outline" :class="{ 'color-track__outline--spectrum': spectrum }" />
    </view>
    <view v-if="!grid || cell >= 0" class="color-track__travel" :class="{ 'color-track__travel--full': spectrum || grid }" aria-hidden="true">
      <view class="color-track__thumb" :class="{ 'color-track__thumb--grid': grid }" :style="thumb" />
    </view>
    <!-- #ifdef H5 -->
    <view ref="target" class="color-track__input" />
    <!-- #endif -->
    <!-- #ifndef H5 -->
    <view class="color-track__input" @touchstart.stop="touchStart" @touchmove.stop.prevent="touchMove($event, false)"
      @touchend.stop="touchMove($event, true)" @touchcancel.stop="cancel" />
    <!-- #endif -->
  </view>
</template>

<style scoped>
.color-track { position: relative; flex-shrink: 0; height: 44px; overflow: visible; border-radius: 14px; }
.color-track--spectrum { height: 190px; }
.color-track--grid { height: 256px; }
.color-track__grid { width: 100%; height: 100%; border-radius: 14px; }
.color-track__rail {
  display: flex; flex-direction: row; position: absolute; left: 0; right: 0; top: 12px; bottom: 12px;
  border-radius: 10px; overflow: hidden;
}
.color-track__rail--spectrum { top: 0; bottom: 0; border-radius: 14px; }
.color-track__cap { width: 14px; }
.color-track__gradient { flex: 1; }
.color-track__white, .color-track__black { position: absolute; left: 0; right: 0; height: 50%; }
.color-track__white { top: 0; background-image: linear-gradient(to bottom, #ffffff, rgba(255,255,255,0)); }
.color-track__black { bottom: 0; background-image: linear-gradient(to bottom, rgba(0,0,0,0), #000000); }
.color-track__input, .color-track__outline, .color-track__travel {
  position: absolute; top: 0; bottom: 0; left: 0; right: 0;
}
.color-track__outline { border: 1px solid var(--mobile-workspace-line); border-radius: 10px; }
.color-track__outline--spectrum { border-radius: 14px; }
.color-track__travel { left: 14px; right: 14px; overflow: visible; }
.color-track__travel--full { left: 0; right: 0; }
.color-track__thumb {
  position: absolute; width: 28px; height: 28px; box-sizing: border-box; transform: translate(-14px, -14px);
  border: 3px solid #fff; border-radius: 14px; box-shadow: 0 2px 6px rgba(0,0,0,.24);
}
.color-track__thumb--grid { width: 24px; height: 24px; transform: translate(-12px, -12px); }
/* #ifdef H5 */
.color-track__thumb--grid { box-shadow:0 0 0 1.5px rgba(0,0,0,.72), 0 2px 6px rgba(0,0,0,.24); }
.color-track { touch-action: none; user-select: none; cursor: crosshair; }
.color-track:focus-visible { outline: 2px solid var(--mobile-workspace-accent); outline-offset: 2px; }
/* #endif */
</style>
