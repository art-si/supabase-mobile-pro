<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { rangeUnit, restThumb } from '../../../../utils/glass/models/glass-slider-model'
// #ifdef H5
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
// #endif
const props = withDefaults(defineProps<{
  label: string
  color?: string
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  /** Keep a resting white thumb visible against a light glass card. */
  thumbOutline?: boolean
  /** The enclosing row already supplies the end insets. */
  flush?: boolean
}>(), { min: 0, max: 100, step: 1 })
const value = defineModel<number>({ required: true })
const emit = defineEmits<{ change: [value: number] }>()
const span = computed(() => props.max - props.min)
const fraction = computed(() => span.value > 0
  ? Math.max(0, Math.min(1, (value.value - props.min) / span.value)) : 0)

// v-model follows the finger. Persist dependent settings only on change.
let original: number | undefined
function preview(n: number) {
  if (props.disabled || span.value <= 0) return
  if (original === undefined) original = value.value
  const step = props.step > 0 ? props.step : 1
  const snapped = props.min + Math.round((n - props.min) / step) * step
  const next = Math.min(props.max, Math.max(props.min, Number(snapped.toFixed(12))))
  if (next !== value.value) value.value = next
  return next
}
function finish(next: number | undefined) {
  const before = original
  original = undefined
  if (next !== undefined && next !== before && !props.disabled) emit('change', next)
}
function commit(n: number) { finish(preview(n)) }
function restore() {
  if (original !== undefined) value.value = original
  original = undefined
}
// #ifdef H5
const target = ref<ElementTarget>()
const thumbWidth = restThumb.w * rangeUnit
const thumbHeight = restThumb.h * rangeUnit
const thumbInset = 'min(50%, ' + thumbWidth / 2 + 'px)'
let drag: { id:number; x:number; fraction:number; moved:boolean; latest:number } | undefined
function move(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  if (!rect.width) return
  const dx = e.clientX - rect.left - drag.x
  if (Math.abs(dx) > 3) drag.moved = true
  const ratio = Math.max(0, Math.min(1, drag.fraction + dx / rect.width))
  drag.latest = preview(props.min + span.value * ratio) ?? drag.latest
}
function start(e: PointerEvent) {
  if (props.disabled || drag || !e.isPrimary || e.button !== 0 || span.value <= 0) return
  const node = e.currentTarget as HTMLElement
  const rect = node.getBoundingClientRect()
  if (!rect.width) return
  node.setPointerCapture(e.pointerId)
  const half = Math.min(rect.width, thumbWidth) / 2
  const center = Math.min(rect.width - half, Math.max(half, fraction.value * rect.width))
  const x = e.clientX - rect.left
  const jump = Math.abs(x - center) > half + 8 * rangeUnit
  original = value.value
  drag = { id:e.pointerId, x, fraction:jump ? x / rect.width : fraction.value, moved:false, latest:value.value }
  if (jump) move(e)
  e.preventDefault()
}
function end(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const { moved, latest } = drag
  drag = undefined
  // A vertical scroll may take over before a horizontal drag begins.
  if (props.disabled || (e.type !== 'pointerup' && !moved)) restore()
  else finish(latest)
}
function reset() {
  drag = undefined
  restore()
}
const events = new AbortController()
onMounted(() => {
  const node = elementOf(target.value)
  if (!node) return
  const options = { signal:events.signal }
  node.addEventListener('pointerdown',start,options)
  node.addEventListener('pointermove',move,options)
  node.addEventListener('pointerup',end,options)
  node.addEventListener('pointercancel',end,options)
  node.addEventListener('lostpointercapture',end,options)
  window.addEventListener('blur',reset,options)
  node.addEventListener('keydown',key,options)
})
onBeforeUnmount(() => events.abort())
function key(e: KeyboardEvent) {
  if (props.disabled || drag) return
  const large = span.value / 10
  const commands: Record<string,number> = { Home:props.min, End:props.max, ArrowLeft:value.value-props.step,
    ArrowDown:value.value-props.step, ArrowRight:value.value+props.step, ArrowUp:value.value+props.step,
    PageUp:value.value+large, PageDown:value.value-large }
  if (!Object.prototype.hasOwnProperty.call(commands,e.key)) return
  e.preventDefault()
  commit(commands[e.key])
}
// #endif
watch(() => props.disabled, disabled => {
  if (!disabled) return
  // #ifdef H5
  drag = undefined
  // #endif
  restore()
})
// #ifdef APP && VUE3-VAPOR
import { getCurrentInstance, inject, nextTick } from 'vue'
import { openTrackCanvas, paintRange, trackLight } from '../../../../utils/glass/native/native-glass-tracks'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { createFrameScheduler } from '../../../../utils/layout/frame-scheduler'
import { systemInsetsKey, useSystemInsets } from '../../../../composables/layout/system-insets'
import { rangeGeometry, stepRange } from '../../../../utils/glass/models/glass-slider-model'
import { switchFinger, type SwitchFinger } from '../../../../utils/glass/models/glass-switch-model'

const instance = getCurrentInstance()
const railId = 'range-rail-' + instance?.uid
const thumbId = 'range-lens-' + instance?.uid
const canvasId = thumbId + '-canvas'
const palette = inject(systemInsetsKey, null)
const trackPalette = computed(() => props.color
  ? { ...palette?.value, '--mobile-workspace-accent': props.color }
  : palette?.value)
const light = trackLight()
const painted = ref(false)
let canvas:CanvasRenderingContext2D | undefined
let generation = 0
const insets = useSystemInsets()
const glass = useControlGlass()
const width = ref(0)
const position = { x:fraction.value, v:0 }
const pressure = { x:0, v:0 }
const stretch = { x:0 }
const fill = ref(fraction.value)
const lens = ref(rangeGeometry(position.x, 0, 0, 0))
const nativeReady = computed(() => glass.value && width.value > 0)
const thumbBox = computed(() => {
  const g = lens.value
  const w = g.w * g.stretchX * rangeUnit
  const h = g.h * g.stretchY * rangeUnit
  return {
    left:((g.x + g.shiftX) * rangeUnit - w / 2) + 'px',
    top:(26 - h / 2) + 'px',
    width:w + 'px', height:h + 'px'
  }
})
const lensStyle = computed(() => {
  const g = lens.value
  const tone = Math.round(255 - 148 * g.clear)
  return {
    ...thumbBox.value,
    backgroundColor:'rgba(' + tone + ',' + Math.min(255,tone + 6) + ',' + Math.min(255,tone + 24) + ',' + (1 - .76 * g.clear) + ')',
    borderTopColor:'rgba(0,0,0,' + .12 * g.clear + ')',
    boxShadow:'0 5px 9px rgba(0,0,0,' + .19 * g.clear + ')'
  }
})
let measurement = 0
let held = false
let fingerId:number | undefined
let lastFrame = 0
let bound = false
let reduced = false
const frames = createFrameScheduler(renderRange)
function detach() {
  if (bound) bindGlass(railId,thumbId,false)
  bound = false
  reduced = false
}
function drawRange() {
  fill.value = Math.max(0, Math.min(1, position.x))
  lens.value = rangeGeometry(position.x, pressure.x, stretch.x, width.value / rangeUnit)
}
function renderRange() {
  if (!nativeReady.value) return
  if (!canvas && !bound && !props.disabled) {
    const mode = bindGlass(railId,thumbId,true)
    bound = mode >= 0
    reduced = mode === 0
  }
  const now = Date.now()
  const dt = lastFrame ? Math.max(0, Math.min(1 / 30, (now - lastFrame) / 1000)) : 1 / 60
  const moving = stepRange(position,pressure,stretch,fraction.value,
    held && !props.disabled && !reduced, width.value / rangeUnit,dt,reduced || !!props.disabled)
  drawRange()
  let glowing = false
  if (canvas) {
    glowing = light.step(held && !props.disabled,reduced,dt)
    try {
      painted.value = paintRange(canvas,width.value,position.x,pressure.x,stretch.x,trackPalette.value,light)
    } catch {
      canvas = undefined
      painted.value = false
    }
  }
  lastFrame = moving || glowing ? now : 0
  if (moving || glowing) frames.schedule()
  else if (bound && (!held || reduced || props.disabled)) detach()
}
function measureRange() {
  const scope = instance?.proxy
  const ticket = ++measurement
  if (!scope || !glass.value) return
  uni.createSelectorQuery().in(scope).select('.glass-native-range').boundingClientRect(result => {
    if (ticket !== measurement) return
    const box = Array.isArray(result) ? result[0] : result
    if (!box?.width || box.width === width.value) return
    width.value = box.width
    drawRange()
  }).exec()
}
watch(nativeReady, ready => {
  const ticket = ++generation
  canvas = undefined
  painted.value = false
  if (!ready) return
  openTrackCanvas(canvasId, instance?.proxy, ctx => {
    if (ticket !== generation || !nativeReady.value) return
    canvas = ctx
    reduced = bindGlass(railId,thumbId,false) === 0
    bound = false
    frames.schedule()
  })
}, { flush:'post' })
watch([width, trackPalette], () => {
  if (canvas && nativeReady.value) frames.schedule()
}, { flush:'post' })
function stopRange() {
  measurement++
  light.release()
  held = false
  fingerId = undefined
  lastFrame = 0
  frames.cancel()
  detach()
  stepRange(position,pressure,stretch,fraction.value,false,0,0,true)
  drawRange()
}
watch(fraction, () => {
  if (nativeReady.value) frames.schedule()
  else position.x = fraction.value
})
watch(() => props.disabled, disabled => {
  if (disabled) stopRange()
  if (canvas && nativeReady.value) frames.schedule()
})
watch([insets, glass], () => {
  if (!glass.value) {
    stopRange()
    width.value = 0
  } else nextTick(measureRange)
}, { flush:'post' })
onMounted(measureRange)
onBeforeUnmount(() => {
  generation++
  canvas = undefined
  stopRange()
})

// Leave scrolling, keyboard and value changes to the platform slider.
// Only the initiating finger controls the visual press.
type Contact = { touches:ArrayLike<SwitchFinger> }
function pressRange(event:Contact) {
  if (!glass.value || props.disabled || held || event.touches.length !== 1) return
  measureRange()
  held = true
  fingerId = event.touches[0].identifier
  if (canvas) {
    reduced = bindGlass(railId,thumbId,false) === 0
    moveRange(event)
  }
  frames.schedule()
}
function moveRange(event:Contact) {
  if (!canvas || !held) return
  const finger = switchFinger(event.touches,fingerId)
  if (!finger) return
  light.touch(canvasId,rangeUnit,finger.clientX,finger.clientY)
  frames.schedule()
}
function releaseRange(event:Contact) {
  if (!held || (fingerId !== undefined && switchFinger(event.touches,fingerId))) return
  held = false
  light.release()
  fingerId = undefined
  frames.schedule()
}
// #endif
</script>
<template>
  <!-- #ifdef H5 -->
  <view ref="target" class="glass-range" :data-fraction="fraction" :style="{ '--glass-checked': color }"
    role="slider" :aria-label="label" :tabindex="disabled ? -1 : 0"
    :aria-valuenow="value" :aria-valuemin="min" :aria-valuemax="max" :aria-disabled="disabled">
    <view class="glass-range__line">
      <view class="glass-range__fill" :style="{width: fraction * 100 + '%'}" />
      <view class="glass-range__dot" :style="{width:thumbWidth+'px',height:thumbHeight+'px',
        left:'clamp('+thumbInset+', '+fraction*100+'%, calc(100% - '+thumbInset+'))'}" />
    </view>
  </view>
  <!-- #endif -->
  <!-- #ifndef H5 -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view class="glass-native-range" :class="{ 'glass-native-range--flush': flush }" :id="railId"
    @touchstart="pressRange" @touchmove="moveRange" @touchend="releaseRange" @touchcancel="releaseRange">
    <slider class="glass-native-range__input" :class="{ 'glass-native-range__input--covered': nativeReady }"
      :value="value" :disabled="disabled" :min="min" :max="max" :step="step" :aria-label="label"
      :active-background-color="color || 'var(--mobile-workspace-accent)'" :block-size="28"
      @changing="preview($event.detail.value)" @change="commit($event.detail.value)" />
    <view v-if="nativeReady" class="glass-native-range__material" aria-hidden="true" :style="{opacity:disabled ? .5 : 1}">
      <view class="glass-native-range__line" :style="{opacity:painted ? 0 : 1}">
        <view class="glass-native-range__fill" :style="{width:fill * 100 + '%',backgroundColor:color || 'var(--mobile-workspace-accent)'}" />
      </view>
      <view :id="thumbId" class="glass-native-range__lens" :style="[lensStyle,{opacity:painted ? 0 : 1}]" />
      <canvas :id="canvasId" type="2d" class="glass-native-range__canvas" aria-hidden="true"
        :style="{width:(width + 160 * rangeUnit) + 'px', height:300 * rangeUnit + 'px', opacity:painted ? 1 : 0}" />
      <!-- The canvas hides the fallback lens. Outline both renderers, fading
           with the press so the lifted lens keeps its own reflections. -->
      <view v-if="thumbOutline" class="glass-native-range__outline" :style="[thumbBox, { opacity: 1 - lens.clear }]" />
    </view>
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <slider :value="value" :disabled="disabled" :min="min" :max="max" :step="step" :aria-label="label"
    :activeColor="color || 'var(--mobile-workspace-accent)'" :block-size="24" @changing="preview($event.detail.value)" @change="commit($event.detail.value)" />
  <!-- #endif -->
  <!-- #endif -->
</template>
<style scoped>
/* #ifdef APP && VUE3-VAPOR */
.glass-native-range { position:relative; height:52px; margin:0 12px; justify-content:center; flex-shrink:0; overflow:visible; }
.glass-native-range--flush { margin:0; }
.glass-native-range__input { width:100%; margin:0; }
.glass-native-range__input--covered { opacity:0; }
.glass-native-range__material { position:absolute; left:0; right:0; top:0; bottom:0; pointer-events:none; overflow:visible; }
.glass-native-range__canvas { position:absolute; left:-30px; top:-4px; pointer-events:none; }
.glass-native-range__line { position:absolute; top:20px; left:0; right:0; height:12px; border-radius:6px; background-color:var(--mobile-glass-track,#c6c5c9); overflow:hidden; }
.glass-native-range__fill { height:12px; border-radius:6px; background-color:var(--mobile-workspace-accent,#3291ff); }
.glass-native-range__lens { position:absolute; border-radius:999px; border:1px solid rgba(255,255,255,.38); border-bottom-width:2px; box-sizing:border-box; }
.glass-native-range__outline { position:absolute; pointer-events:none; box-sizing:border-box; border-radius:999px; border:1px solid rgba(0,0,0,.10); }
/* #endif */

/* #ifdef H5 */
.glass-range { display:flex; align-items:center; position:relative; margin:0 12px; min-height:48px; touch-action:pan-y; cursor:grab; -webkit-tap-highlight-color:transparent; user-select:none; border-radius:24px; }
.glass-range:active { cursor:grabbing; }
.glass-range:focus-visible { outline-offset:4px; outline:2px solid var(--mobile-workspace-accent); }
.glass-range[aria-disabled="true"] { opacity:.5; cursor:default; }
.glass-range__line,.glass-range__fill { position:relative; width:100%; height:12px; border-radius:6px; background:var(--mobile-glass-track,#c6c5c9); }
.glass-range__fill { background:var(--glass-checked,var(--mobile-workspace-accent,#3291ff)); }
.glass-range__dot { position:absolute; top:50%; transform:translate(-50%,-50%); max-width:100%; box-sizing:border-box; border:1px solid rgb(0 0 0 / 10%); border-radius:999px; background:white; }
.glass-range[data-glass-track] { overflow:clip; overflow-clip-margin:20px; }
.glass-range[data-glass-track] .glass-range__line { opacity:0; }
/* #endif */
</style>
