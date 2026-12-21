<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
// #ifdef H5
import { elementOf, type ElementTarget } from '../form-focus'
// #endif
const props = withDefaults(defineProps<{
  label: string
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}>(), { min: 0, max: 100, step: 1 })
const value = defineModel<number>({ required: true })
const preview = ref(value.value)
const emit = defineEmits<{ change: [value: number] }>()
const fraction = computed(() => Math.max(0, Math.min(1, (preview.value - props.min) / Math.max(1, props.max - props.min))))
watch(value, v => { preview.value = v })
function set(n: number, commit: boolean) {
  if (props.disabled) return
  const step = Math.max(.0001, props.step)
  const next = props.min + Math.round((n - props.min) / step) * step
  preview.value = Math.min(props.max, Math.max(props.min, Number(next.toFixed(6))))
  if (commit && value.value !== preview.value) {
    value.value = preview.value
    emit('change', preview.value)
  }
}
// #ifdef H5
const target = ref<ElementTarget>()
let pointer = -1
let startX = 0
let startFraction = 0
function move(e: PointerEvent, commit = false) {
  if (pointer !== e.pointerId) return
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  set(props.min + (props.max - props.min) * (startFraction + (e.clientX - startX) / rect.width), commit)
  if (commit) pointer = -1
}
function start(e: PointerEvent) {
  if (props.disabled || pointer !== -1 || !e.isPrimary || e.button !== 0) return
  pointer = e.pointerId
  const node = e.currentTarget as HTMLElement
  node.setPointerCapture(pointer)
  const rect = node.getBoundingClientRect()
  const unit = 12 / 32
  const half = 66 * unit
  const center = Math.min(rect.width - half, Math.max(half, fraction.value * rect.width))
  startX = e.clientX
  const local = startX - rect.left
  startFraction = Math.abs(local - center) > half + 8 * unit ? local / rect.width : fraction.value
  move(e)
}
function cancel() { if (pointer >= 0) { pointer = -1; preview.value = value.value } }
const events = new AbortController()
onMounted(() => {
  const node = elementOf(target.value)
  if (!node) return
  const options = { signal:events.signal }
  node.addEventListener('pointerdown',start,options)
  node.addEventListener('pointermove',e => move(e),options)
  node.addEventListener('pointerup',e => move(e,true),options)
  node.addEventListener('pointercancel',cancel,options)
  node.addEventListener('lostpointercapture',cancel,options)
  node.addEventListener('keydown',key,options)
})
onBeforeUnmount(() => events.abort())
function key(e: KeyboardEvent) {
  const commands: Record<string,number> = { Home:props.min, End:props.max, ArrowLeft:value.value-props.step,
    ArrowDown:value.value-props.step, ArrowRight:value.value+props.step, ArrowUp:value.value+props.step }
  if (!(e.key in commands)) return
  e.preventDefault()
  set(commands[e.key], true)
}
// #endif
</script>
<template>
  <!-- #ifdef H5 -->
  <view ref="target" class="glass-range" :data-fraction="fraction" role="slider" :aria-label="label" :tabindex="disabled ? -1 : 0"
    :aria-valuenow="preview" :aria-valuemin="min" :aria-valuemax="max" :aria-disabled="disabled">
    <view class="glass-range__line">
      <view class="glass-range__fill" :style="{width: fraction * 100 + '%'}" />
      <view class="glass-range__dot" :style="{left: fraction * 100 + '%'}" />
    </view>
  </view>
  <!-- #endif -->
  <!-- #ifndef H5 -->
  <slider :value="value" :disabled="disabled" :min="min" :max="max" :step="step" :aria-label="label"
    activeColor="var(--mobile-workspace-accent)" :block-size="24" @change="set($event.detail.value,true)" />
  <!-- #endif -->
</template>
<style scoped>
/* #ifdef H5 */
.glass-range { display:flex; align-items:center; position:relative; margin:0 12px; min-height:48px; touch-action:pan-y; cursor:pointer; user-select:none; border-radius:24px; }
.glass-range:focus-visible { outline:2px solid var(--mobile-workspace-accent); }
.glass-range[aria-disabled="true"] { opacity:.5; cursor:default; }
.glass-range__line,.glass-range__fill { position:relative; width:100%; height:10px; border-radius:10px; background:var(--mobile-workspace-line); }
.glass-range__fill { background:var(--mobile-workspace-accent); }
.glass-range__dot { position:absolute; top:50%; transform:translate(-50%,-50%); width:32px; height:22px; border-radius:16px; background:white; box-shadow:0 2px 5px #0003; }
.glass-range[data-glass-track] { overflow:clip; overflow-clip-margin:20px; }
.glass-range[data-glass-track] .glass-range__line { opacity:0; }
/* #endif */
</style>
