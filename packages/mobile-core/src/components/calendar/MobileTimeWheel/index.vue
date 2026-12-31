<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import MobileNativeReel from '../../pickers/MobileNativeReel/index.vue'
// #endif
// #ifdef H5
import MobileWebWheelColumn from '../../pickers/MobileWebWheelColumn/index.vue'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = defineProps<{ compact?: boolean }>()
const rowHeight = computed(() => props.compact ? 44 : 48)
const selection = defineModel<number[]>({ required: true })
const pickerValue = ref([0, 0])
const visualReady = ref(false)
const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'))
// #ifdef H5
// #ifndef VUE3-VAPOR
import { defineAsyncComponent } from 'vue'
import { useControlGlass } from '../../../stores/appearance/display-settings'
const glass = useControlGlass()
const useReel = ref(!matchMedia('(prefers-reduced-motion:reduce),(forced-colors:active)').matches)
const VueTimeReel = defineAsyncComponent({
  loader: () => import('../../../utils/glass/web/web-glass-vue').then(module => module.GlassDateReel),
  onError(_error, _retry, fail) { useReel.value = false; fail() },
})
const timeText = computed(() => hours[selection.value[0]] + ':' + minutes[selection.value[1]])
function selectTime(next: string | null | undefined) {
  if (!next || !/^([01]\d|2[0-3]):[0-5]\d/.test(next)) return
  selection.value = next.slice(0, 5).split(':').map(Number)
}
// #endif
// #endif
const showReel = computed(() => {
  // #ifdef H5
  // #ifndef VUE3-VAPOR
  return glass.value && useReel.value
  // #endif
  // #endif
  // Vapor H5 can leave the lazy Vue reel's mount point empty.
  // Keep hour and minute selection on the shared plain scroll wheels there.
  return false
})
let ready = false
let disposed = false
let activeColumn: 0 | 1 | undefined
let applyingPickerChange = false

onMounted(async () => {
  await nextTick()
  if (disposed) return
  pickerValue.value = [...selection.value]
  await nextTick()
  if (disposed) return
  ready = true
  visualReady.value = true
})
watch(selection, value => {
  if (!ready) return
  if (!applyingPickerChange) activeColumn = undefined
  pickerValue.value = [...value]
}, { flush: 'sync' })

onBeforeUnmount(() => { disposed = true })

function change(event: { detail: { value: number[] } }) {
  if (!ready) return
  // #ifdef H5
  if (activeColumn === undefined) return
  // #endif
  const [hour, minute] = event.detail.value
  if (Number.isInteger(hour) && hour >= 0 && hour < 24 && Number.isInteger(minute) && minute >= 0 && minute < 60) {
    applyingPickerChange = true
    try { selection.value = [hour, minute] }
    finally { applyingPickerChange = false }
  }
}

function key(event: KeyboardEvent, column: number) {
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  activeColumn = undefined
  const max = column === 0 ? 23 : 59
  const next = [...selection.value]
  next[column] = event.key === 'Home' ? 0 : event.key === 'End' ? max
    : ((next[column] || 0) + (event.key === 'ArrowUp' ? -1 : 1) + max + 1) % (max + 1)
  selection.value = next
}
</script>

<template>
  <!-- #ifdef H5 -->
  <!-- #ifndef VUE3-VAPOR -->
  <view v-if="showReel" class="mobile-time-reel" :class="{ 'mobile-time-reel--compact': compact }">
    <VueTimeReel mode="time" label="选择时间" locale="zh-CN" :hour-cycle="24" :minute-step="1"
      :intro="false" :model-value="timeText" @update:model-value="selectTime" />
  </view>
  <!-- #endif -->
  <!-- #endif -->
  <view v-if="!showReel" class="mobile-time-wheel" :class="{ 'mobile-time-wheel--compact': compact, 'mobile-time-wheel--initializing': !visualReady }">
    <!-- #ifndef APP && VUE3-VAPOR -->
    <view class="mobile-time-wheel__labels" aria-hidden="true"><text class="mobile-time-wheel__label" :class="{ 'mobile-time-wheel__label--initializing': !visualReady }">小时</text><text class="mobile-time-wheel__label" :class="{ 'mobile-time-wheel__label--initializing': !visualReady }">分钟</text></view>
    <!-- #endif -->
    <!-- #ifdef H5 -->
    <view class="mobile-time__wheel mobile-time-wheel__web" :style="{ height: (compact ? 132 : 240) + 'px' }">
      <MobileWebWheelColumn :options="hours" :value="selection[0]" label="小时" :row-height="rowHeight" :height="compact ? 132 : 240" @change="selection = [$event, selection[1]]" />
      <MobileWebWheelColumn :options="minutes" :value="selection[1]" label="分钟" :row-height="rowHeight" :height="compact ? 132 : 240" @change="selection = [selection[0], $event]" />
    </view>
    <!-- #endif -->
    <!-- #ifndef H5 -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    <MobileNativeReel :columns="[hours,minutes]" :labels="['小时','分钟']" :values="selection" :compact="compact" @change="selection=$event" />
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <picker-view class="mobile-time__wheel mobile-time-wheel__picker" :value="pickerValue" @change="change"
      :class="{ 'mobile-time-wheel__picker--compact': compact, 'mobile-time-wheel__picker--initializing': !visualReady }"
      :indicator-style="`height:${rowHeight}px;box-shadow:inset 0 1px var(--mobile-workspace-line),inset 0 -1px var(--mobile-workspace-line);`"
      mask-style="background-image:none;">
      <picker-view-column role="spinbutton" aria-label="小时" :aria-valuenow="selection[0]" :aria-valuemin="0" :aria-valuemax="23"
        tabindex="0" @keydown="key($event, 0)" @touchstart="activeColumn = 0" @mousedown="activeColumn = 0" @wheel="activeColumn = 0">
        <view v-for="(hour, index) in hours" :key="hour" class="mobile-time__option mobile-time-wheel__option" :style="{ height: rowHeight + 'px' }" :class="{ 'mobile-time__option--selected': index === selection[0], 'mobile-time-wheel__option--selected': index === selection[0] }"><text class="mobile-time-wheel__digits" :class="{ 'mobile-time-wheel__digits--selected': index === selection[0] }">{{ hour }}</text></view>
      </picker-view-column>
      <picker-view-column role="spinbutton" aria-label="分钟" :aria-valuenow="selection[1]" :aria-valuemin="0" :aria-valuemax="59"
        tabindex="0" @keydown="key($event, 1)" @touchstart="activeColumn = 1" @mousedown="activeColumn = 1" @wheel="activeColumn = 1">
        <view v-for="(minute, index) in minutes" :key="minute" class="mobile-time__option mobile-time-wheel__option" :style="{ height: rowHeight + 'px' }" :class="{ 'mobile-time__option--selected': index === selection[1], 'mobile-time-wheel__option--selected': index === selection[1] }"><text class="mobile-time-wheel__digits" :class="{ 'mobile-time-wheel__digits--selected': index === selection[1] }">{{ minute }}</text></view>
      </picker-view-column>
    </picker-view>
    <!-- #endif -->
    <!-- #endif -->
  </view>
</template>

<style scoped>
.mobile-time-wheel { --mobile-time-row-height: 48px; color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong))); }
.mobile-time-wheel--initializing { visibility: hidden; }
.mobile-time-wheel__picker--initializing, .mobile-time-wheel__label--initializing { visibility: hidden; }
.mobile-time-wheel--compact { --mobile-time-row-height: 44px; }
.mobile-time-wheel__labels { display: flex; flex-direction: row; text-align: center; padding: 6px 0; color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted))); font-size: var(--mobile-type-label, .875rem); }
.mobile-time-wheel__picker { height: 240px; font-size: var(--mobile-type-subtitle, max(18px, 1.125rem)); background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface))); }
.mobile-time-wheel__picker--compact { height: 132px; }
/* #ifdef H5 */
.mobile-time-reel { display: flex; align-items: center; justify-content: center; min-height: 240px; }
/* The calendar shares its scroll area with the time wheel. Keep the selected
   row centered in the same three-row window as the native compact reel. */
.mobile-time-reel.mobile-time-reel--compact {
  flex: none;
  height: 132px;
  min-height: 0;
  padding-block: 0;
  overflow: clip;
  mask-image: linear-gradient(transparent, #000 23%, #000 77%, transparent);
}
.mobile-time-wheel__web { display: flex; flex-direction: row; background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface))); }
/* #endif */
.mobile-time-wheel__option { display: flex; justify-content: center; align-items: center; height: var(--mobile-time-row-height); font-variant-numeric: tabular-nums; }
.mobile-time-wheel__option--selected { color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))); font-weight: 700; }
.mobile-time-wheel__digits { color: var(--mobile-workspace-ink, #172033); font-size: var(--mobile-type-subtitle, 18px); font-weight: 400; }
.mobile-time-wheel__digits--selected { color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))); font-weight: 700; }
.mobile-time-wheel__label { flex: 1; text-align: center; color: var(--mobile-workspace-muted, #566174); font-size: var(--mobile-type-label, 13px); }
/* #ifdef H5 */
.mobile-time-wheel__picker :deep(uni-picker-view-column:focus-visible) { outline: 3px solid var(--mobile-workspace-accent); outline-offset: -3px; border-radius: 10px; }
/* #endif */
</style>
