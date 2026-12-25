<script setup lang="ts">
import { computed } from 'vue'
import { useControlGlass } from '../display-settings'
import MobileAction from './MobileAction.vue'

// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from './MobileGlassRim.vue'
// #endif
import { useNativeGlassTabs } from '../native-glass-tabs'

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
const tabs = useNativeGlassTabs(
  () => glass.value && !props.inline && !props.disabled,
  () => choices.value.findIndex(item => item.value === props.selected),
  () => props.items.length, () => false, index => emit('select', index),
  index => ({label:choices.value[index].label, size:15, sizeToken:'--mobile-type-action'}),
)
</script>

<template>
  <view :id="tabs.id" :style="tabs.trackStyle" @touchstart="tabs.down" @touchmove="tabs.move" @touchend="tabs.end" @touchcancel="tabs.cancel"
    class="tabs mobile-native-directory-tabs"
    :class="{ 'tabs--compact': compact, 'tabs--inline': inline, 'mobile-native-directory-tabs--inline': inline }"
    role="group" :aria-label="label" :aria-hidden="hiddenFromAssistiveTech || undefined">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <canvas v-if="tabs.enabled" :id="tabs.canvasId" type="2d" class="mobile-tabs__lens" aria-hidden="true" :style="tabs.style" />
    <view v-if="tabs.liveStyle" :style="tabs.liveStyle" aria-hidden="true"><MobileGlassRim traveling :style="tabs.edgeStyle" /></view>
    <!-- #endif -->
    <MobileAction v-for="(item, index) in choices" :key="item.value" class="tab mobile-native-directory-tab"
      wrap :disabled="disabled" :aria-label="item.label" :aria-pressed="selected === item.value"
      :aria-controls="controls" @click="tabs.tap(index)">
      <view :id="tabs.itemId(index)" :style="tabs.itemStyle(selected === item.value)" class="tab-inner mobile-native-directory-inner" :class="{
        'tab-inner--selected': selected === item.value,
        'mobile-native-directory-inner--selected': selected === item.value
      }">
        <text :id="tabs.labelId(index)" :style="tabs.textStyle(selected === item.value,index)" class="tab-label mobile-native-directory-label"
          :class="{ 'mobile-native-directory-label--selected': selected === item.value }">{{ item.label }}</text>
      </view>
    </MobileAction>
  </view>
</template>

<style scoped>

/* #ifdef APP && VUE3-VAPOR */
.mobile-tabs__lens { position:absolute; left:-16px; pointer-events:none; }
/* #endif */
</style>
