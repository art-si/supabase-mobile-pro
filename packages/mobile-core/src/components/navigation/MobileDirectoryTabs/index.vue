<script setup lang="ts">
import { computed, ref } from 'vue'
// #ifdef H5
import { watchPostEffect } from 'vue'
// #endif
import { segmentKeyIndex } from '../../../utils/forms/action-keyboard'
import { elementOf, type ElementTarget } from '../../../composables/forms/form-focus'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import MobileAction from '../../actions/MobileAction/index.vue'

// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
// #endif
import { useNativeGlassTabs } from '../../../composables/glass/controls/native-glass-tabs'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{
  items: readonly (string | { value: string; label: string })[]
  selected?: string
  label: string
  controls?: string
  compact?: boolean
  inline?: boolean
  disabled?: boolean
  hiddenFromAssistiveTech?: boolean
}>()
// The caller retains its typed domain values, order and selection rules.
const emit = defineEmits<{ select: [index: number] }>()
const choices = computed(() => props.items.map(item =>
  typeof item === 'string' ? { value: item, label: item } : item))
const glass = useControlGlass()
const group = ref<ElementTarget>()
// #ifdef H5
const fitsSix = ref(false)
watchPostEffect(dispose => {
  const host = elementOf(group.value)
  if (!host || !props.compact || props.inline || choices.value.length !== 6) {
    fitsSix.value = false
    return
  }
  const measure = () => {
    const item = host.querySelector<HTMLElement>('.mobile-native-directory-tab')
    const minimum = item ? parseFloat(getComputedStyle(item).minWidth) : 0
    fitsSix.value = host.clientWidth >= 8 + 6 * Math.max(44, minimum || 0)
  }
  measure()
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(measure)
  observer.observe(host)
  dispose(() => observer.disconnect())
})
// #endif
// The web single-row lens uses a 4px inset outside the 44px targets.
const insetTrack = computed(() => glass.value && !props.inline && choices.value.length >= 2 &&
  (choices.value.length <= 5
    // #ifdef H5
    || (choices.value.length === 6 && fitsSix.value)
    // #endif
  ) && choices.value.some(item => item.value === props.selected))
const tabs = useNativeGlassTabs(
  () => glass.value && !props.inline && !props.disabled,
  () => choices.value.findIndex(item => item.value === props.selected),
  () => props.items.length, () => false, index => emit('select', index),
  index => ({
    label: choices.value[index].label,
    size: props.compact ? 13 : 15,
    sizeToken: props.compact ? '--mobile-type-label' : '--mobile-type-action',
    // Keep the ArkUI text face and the moving glass label in sync on selection.
    weight: glass.value && !props.inline && !props.disabled
      ? (choices.value[index].value === props.selected ? '600' : '500')
      : undefined
  }),
)
const focused = ref<number>()
function tabIndex(index: number) {
  if (props.disabled || props.hiddenFromAssistiveTech) return -1
  // #ifdef H5
  if (insetTrack.value) {
    const active = focused.value ?? choices.value.findIndex(item => item.value === props.selected)
    return index === active ? 0 : -1
  }
  // #endif
  return 0
}
function move(event: KeyboardEvent, index: number) {
  // #ifdef H5
  if (!insetTrack.value || props.disabled || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return
  const next = segmentKeyIndex(event.key, index, choices.value.length)
  if (next === undefined) return
  event.preventDefault()
  if (event.key.startsWith('Arrow') && props.selected !== choices.value[next].value) tabs.tap(next)
  elementOf(group.value)?.querySelectorAll<HTMLElement>('.mobile-native-directory-tab')[next]?.focus()
  // #endif
}
</script>

<template>
  <view ref="group" :id="tabs.id" :style="tabs.trackStyle" @touchstart="tabs.down" @touchmove="tabs.move" @touchend="tabs.end" @touchcancel="tabs.cancel"
    class="tabs mobile-native-directory-tabs"
    :class="{ 'tabs--compact': compact, 'tabs--inline': inline, 'mobile-native-directory-tabs--inline': inline,
      'mobile-native-directory-tabs--inset': insetTrack }"
    role="group" :aria-label="label" :aria-hidden="hiddenFromAssistiveTech || undefined">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <canvas v-if="tabs.enabled" :id="tabs.canvasId" type="2d" class="mobile-tabs__lens" aria-hidden="true" :style="tabs.style" />
    <view v-if="tabs.liveStyle" :style="tabs.liveStyle" aria-hidden="true"><MobileGlassRim traveling :style="tabs.edgeStyle" /></view>
    <!-- #endif -->
    <MobileAction v-for="(item, index) in choices" :key="item.value" class="tab mobile-native-directory-tab"
      :tabindex="tabIndex(index)" @keydown.capture="move($event, index)" @focus="focused = index" @blur="focused = undefined"
      wrap :disabled="disabled" :aria-label="item.label" :aria-pressed="selected === item.value"
      :aria-controls="controls" @click="tabs.tap(index)">
      <view :id="tabs.itemId(index)" :style="tabs.itemStyle(selected === item.value)" class="tab-inner mobile-native-directory-inner" :class="{
        'tab-inner--selected': selected === item.value,
        'mobile-native-directory-inner--inset': insetTrack,
        'mobile-native-directory-inner--selected': selected === item.value
      }">
        <text :id="tabs.labelId(index)" :style="tabs.textStyle(selected === item.value,index)" class="tab-label mobile-native-directory-label"
          :class="{ 'mobile-native-directory-label--selected': selected === item.value }">{{ item.label }}</text>
      </view>
    </MobileAction>
  </view>
</template>

<style scoped>

/* #ifdef H5 */
/* The modal scrim already dims the directory. Keep Uni's disabled button
   fill off the tabs temporarily hidden from assistive technology. */
.mobile-native-directory-tabs[aria-hidden="true"] .mobile-native-directory-tab.mobile-action[aria-disabled="true"] {
  background-color: transparent;
  opacity: 1;
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-tabs__lens { position:absolute; left:-16px; pointer-events:none; }
/* #endif */
</style>
