<script setup lang="ts">
import MobileIcon from './MobileIcon.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = withDefaults(defineProps<{
  icon: string
  label: string
  iconSize?: string | number
  iconColor?: string
  iconPosition?: 'start' | 'end'
}>(), { iconSize: '1em' })

function effectiveIconSize() {
  // #ifdef APP && VUE3-VAPOR
  if (props.iconSize === '1em') return '14px'
  // #endif
  return props.iconSize
}

function effectiveIconColor() {
  // #ifdef APP && VUE3-VAPOR
  return props.iconColor || 'var(--mobile-inline-label-color, #172033)'
  // #endif
  return props.iconColor
}
</script>

<template>
  <view class="mobile-inline-pair" :class="{ 'mobile-inline-pair--icon-end': iconPosition === 'end' }">
    <MobileIcon :name="icon" :size="effectiveIconSize()" :color="effectiveIconColor()" align-to-label />
    <text class="mobile-inline-pair__label" :class="{ 'mobile-inline-pair__label--before-icon': iconPosition === 'end' }">{{ label }}</text>
  </view>
</template>

<style scoped>
/* #ifdef APP && VUE3-VAPOR */
.mobile-inline-pair__label {
  margin-left: 6px;
  color: var(--mobile-inline-label-color, #172033);
}
.mobile-inline-pair__label--before-icon { margin-left: 0; margin-right: 6px; }
/* #endif */
</style>
