<script setup lang="ts">
import MobileIcon from './MobileIcon.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = withDefaults(defineProps<{
  icon: string
  label: string
  iconSize?: string | number
  iconColor?: string
  labelTone?: 'ink' | 'muted' | 'accent' | 'on-accent'
  iconPosition?: 'start' | 'end'
}>(), { iconSize: '1em' })

function effectiveIconSize() {
  // #ifdef APP && VUE3-VAPOR
  if (props.iconSize === '1em') return '14px'
  // #endif
  return props.iconSize
}

</script>

<template>
  <view class="mobile-inline-pair" :class="{ 'mobile-inline-pair--icon-end': iconPosition === 'end' }">
    <MobileIcon :name="icon" :size="effectiveIconSize()" :color="iconColor" :tone="labelTone === 'ink' ? undefined : labelTone" align-to-label />
    <text class="mobile-inline-pair__label" :class="{
      'mobile-inline-pair__label--before-icon': iconPosition === 'end',
      'mobile-inline-pair__label--ink': labelTone === 'ink',
      'mobile-inline-pair__label--muted': labelTone === 'muted',
      'mobile-inline-pair__label--accent': labelTone === 'accent',
      'mobile-inline-pair__label--on-accent': labelTone === 'on-accent'
    }">{{ label }}</text>
  </view>
</template>

<style scoped>
/* #ifdef APP && VUE3-VAPOR */
.mobile-inline-pair__label {
  margin-left: 6px;
  color: var(--mobile-inline-label-color, #172033);
}
.mobile-inline-pair__label--before-icon { margin-left: 0; margin-right: 6px; }
/* Resolve the color on the text itself when Vapor cannot inherit a nested variable. */
.mobile-inline-pair__label--ink { color: var(--mobile-workspace-ink, #172033); }
.mobile-inline-pair__label--muted { color: var(--mobile-workspace-muted, #566174); }
.mobile-inline-pair__label--accent { color: var(--mobile-workspace-accent, #5145bf); }
.mobile-inline-pair__label--on-accent {
  color: var(--mobile-workspace-on-accent, #fff);
  font-size: var(--mobile-action-text-size, 16px);
  font-weight: 700;
}
/* #endif */
</style>
