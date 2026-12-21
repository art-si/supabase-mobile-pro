<script setup lang="ts">
import { computed } from 'vue'
import { useControlGlass } from '../display-settings'
import MobileAction from './MobileAction.vue'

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
defineEmits<{ select: [index: number] }>()
const choices = computed(() => props.items.map(item =>
  typeof item === 'string' ? { value: item, label: item } : item))
const glass = useControlGlass()
</script>

<template>
  <view class="tabs mobile-native-directory-tabs"
    :class="{ 'tabs--compact': compact, 'tabs--inline': inline, 'mobile-native-directory-tabs--inline': inline }"
    role="group" :aria-label="label" :aria-hidden="hiddenFromAssistiveTech || undefined">
    <MobileAction v-for="(item, index) in choices" :key="item.value" class="tab mobile-native-directory-tab"
      wrap :disabled="disabled" :aria-label="item.label" :aria-pressed="selected === item.value"
      :aria-controls="controls" @click="$emit('select', index)">
      <view class="tab-inner mobile-native-directory-inner" :class="{
        'mobile-native-directory-inner--glass': glass && !inline && selected === item.value,
        'tab-inner--selected': selected === item.value,
        'mobile-native-directory-inner--selected': selected === item.value
      }">
        <text class="tab-label mobile-native-directory-label"
          :class="{ 'mobile-native-directory-label--selected': selected === item.value }">{{ item.label }}</text>
      </view>
    </MobileAction>
  </view>
</template>

<style scoped>
/* #ifdef APP && VUE3-VAPOR */
.mobile-native-directory-inner--glass {
  border-width: 1px; border-style: solid; border-color: rgba(255,255,255,0.45);
  box-shadow: 0 2px 5px rgba(20,25,50,0.13);
}
/* #endif */
</style>
