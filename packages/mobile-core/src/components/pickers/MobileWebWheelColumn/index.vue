<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { elementOf, type ElementTarget } from '../../../composables/forms/form-focus'

// Web Vapor 5.34 does not register picker-view. Keep browser scrolling in
// the shared control; App and mini programs continue to use picker-view.
const props = defineProps<{
  options: string[]
  value: number
  label: string
  rowHeight: number
  height: number
}>()
const emit = defineEmits<{ change: [index: number] }>()
const viewport = ref<ElementTarget>()
const inset = computed(() => (props.height - props.rowHeight) / 2)
let lastEmitted: number | undefined
let settle: ReturnType<typeof setTimeout> | undefined

function align() {
  const node = elementOf(viewport.value)
  if (node) node.scrollTop = props.value * props.rowHeight
}
function choose(index: number) {
  clearTimeout(settle)
  lastEmitted = undefined
  const node = elementOf(viewport.value)
  if (node) node.scrollTop = index * props.rowHeight
  emit('change', index)
}
function scroll() {
  const node = elementOf(viewport.value)
  if (!node) return
  const index = Math.max(0, Math.min(props.options.length - 1, Math.round(node.scrollTop / props.rowHeight)))
  lastEmitted = index
  if (index !== props.value) emit('change', index)
  clearTimeout(settle)
  // Native browser scrolling and snapping retain touch momentum. This only
  // clears the echo guard after scrolling has stopped, including older Safari.
  settle = setTimeout(() => { lastEmitted = undefined }, 150)
}
function key(event: KeyboardEvent) {
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  const count = props.options.length
  choose(event.key === 'Home' ? 0 : event.key === 'End' ? count - 1
    : (props.value + (event.key === 'ArrowUp' ? -1 : 1) + count) % count)
}
watch(() => [props.value, props.height, props.rowHeight], async () => {
  if (lastEmitted === props.value) return
  await nextTick()
  align()
}, { flush: 'post' })
onMounted(async () => { await nextTick(); align() })
onBeforeUnmount(() => clearTimeout(settle))
</script>

<template>
  <view class="mobile-web-wheel">
    <view ref="viewport" class="mobile-web-wheel__viewport" role="spinbutton" tabindex="0"
      :aria-label="label" :aria-valuenow="value" :aria-valuetext="options[value]" :aria-valuemin="0" :aria-valuemax="options.length - 1"
      :style="{ height: height + 'px', padding: inset + 'px 0', scrollPaddingBlock: inset + 'px' }"
      @keydown="key" @scroll="scroll">
      <view v-for="(option, index) in options" :key="option"
        class="mobile-time__option mobile-web-wheel__option"
        :class="{ 'mobile-time__option--selected': index === value }"
        :style="{ height: rowHeight + 'px' }" aria-hidden="true" @click="choose(index)">
        <text class="mobile-time-wheel__digits" :class="{ 'mobile-time-wheel__digits--selected': index === value }">{{ option }}</text>
      </view>
    </view>
    <view class="mobile-web-wheel__indicator" aria-hidden="true"
      :style="{ top: inset + 'px', height: rowHeight + 'px' }" />
  </view>
</template>

<style scoped>
.mobile-web-wheel { position: relative; flex: 1; min-width: 0; }
.mobile-web-wheel__viewport { box-sizing: border-box; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; scroll-snap-type: y mandatory; touch-action: pan-y; scrollbar-width: none; }
.mobile-web-wheel__viewport::-webkit-scrollbar { display: none; }
.mobile-web-wheel__viewport:focus-visible { outline: 3px solid var(--mobile-workspace-accent); outline-offset: -3px; border-radius: 10px; }
.mobile-web-wheel__option { display: flex; align-items: center; justify-content: center; scroll-snap-align: center; font-variant-numeric: tabular-nums; cursor: pointer; }
.mobile-time-wheel__digits { color: var(--mobile-workspace-ink, #172033); font-size: var(--mobile-type-subtitle, 18px); font-weight: 400; }
.mobile-time-wheel__digits--selected { color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))); font-weight: 700; }
.mobile-web-wheel__indicator { position: absolute; left: 0; right: 0; pointer-events: none; box-sizing: border-box; box-shadow: inset 0 1px var(--mobile-workspace-line), inset 0 -1px var(--mobile-workspace-line); }
</style>
