<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { beginNativeDrag, moveNativeDrag, type DragBounds, type DragPoint, type DragPointer, type NativeDrag } from '../../../utils/platform/native/interaction/native-drag'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{
  modelValue: DragPoint
  bounds: DragBounds
  width?: number
  height?: number
  disabled?: boolean
  label?: string
}>(), { width: 48, height: 56, disabled: false })
const emit = defineEmits<{ 'update:modelValue': [point: DragPoint]; start: []; end: [cancelled: boolean] }>()
const position = shallowRef({ ...props.modelValue })
let drag: NativeDrag | undefined
type Touch = { identifier?: number; clientX?: number; clientY?: number; pageX?: number; pageY?: number }
type DragTouchEvent = { touches?: ArrayLike<Touch>; changedTouches?: ArrayLike<Touch> }
function pointer(touch?: Touch): DragPointer | undefined {
  if (!touch) return
  return { id: touch.identifier ?? 0, x: touch.clientX ?? touch.pageX ?? NaN, y: touch.clientY ?? touch.pageY ?? NaN }
}
function finish(cancelled: boolean) {
  if (!drag) return
  if (cancelled) { position.value = { ...drag.origin }; emit('update:modelValue', position.value) }
  drag = undefined
  emit('end', cancelled)
}
function start(event: DragTouchEvent) {
  if (props.disabled || event.touches?.length !== 1) return finish(true)
  const point = pointer(event.touches[0])
  if (!point) return
  drag = beginNativeDrag(point, position.value)
  if (drag) emit('start')
}
function move(event: DragTouchEvent) {
  if (!drag) return
  if (props.disabled || event.touches?.length !== 1) return finish(true)
  const point = pointer(event.touches[0])
  if (!point) return
  const value = moveNativeDrag(drag, point, props.bounds, { width: props.width, height: props.height })
  if (!value) return
  // Track the finger directly, preserving the original grab offset. No easing.
  position.value = value
  emit('update:modelValue', value)
}
function end(event: DragTouchEvent) {
  if (!drag) return
  const point = Array.from(event.changedTouches || []).find(touch => (touch.identifier ?? 0) === drag!.pointer.id)
  if (point) move({ touches: [point] })
  // Vapor can report the ending finger in touches and omit changedTouches.
  // This handle permits exactly one contact. Always settle it on touchend.
  finish(!point && !!event.changedTouches?.length)
}
onBeforeUnmount(() => finish(true))
watch(() => props.modelValue, value => { if (!drag) position.value = { ...value } })
watch(() => props.disabled, value => { if (value) finish(true) })
</script>

<template>
  <view class="mobile-native-drag-handle" :aria-label="label"
    :style="{ left: position.x + 'px', top: position.y + 'px', width: width + 'px', height: height + 'px' }"
    @touchstart.stop="start" @touchmove.stop.prevent="move" @touchend.stop="end" @touchcancel.stop="finish(true)" @tap.stop>
    <slot />
  </view>
</template>

<style scoped>
.mobile-native-drag-handle { position: absolute; z-index: 60; }
</style>
