<script setup lang="ts">
import MobileIcon from '../../base/MobileIcon/index.vue'
import { useNativeLabelFont } from '../../../composables/layout/system-insets'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const labelFont = useNativeLabelFont()

const props = withDefaults(defineProps<{
  icon: string
  label: string
  iconSize?: string | number
  iconColor?: string
  caption?: boolean
  control?: boolean
  labelTone?: 'ink' | 'muted' | 'accent' | 'on-accent'
  iconPosition?: 'start' | 'end'
}>(), { iconSize: '1em' })

function effectiveIconSize() {
  // #ifdef APP && VUE3-VAPOR
  // #ifdef APP-HARMONY
  if (props.caption && props.iconSize === '1em') return '13px'
  // #endif
  if (props.iconSize === '1em') return '14px'
  // #endif
  return props.iconSize
}

</script>

<template>
  <view class="mobile-inline-pair" :class="{ 'mobile-inline-pair--icon-end': iconPosition === 'end' }">
    <MobileIcon :name="icon" :size="effectiveIconSize()" :color="iconColor" :tone="labelTone === 'ink' ? undefined : labelTone" align-to-label />
    <text class="mobile-inline-pair__label" :style="labelFont" :class="{
      'mobile-inline-pair__label--caption': caption,
      'mobile-inline-pair__label--control': control,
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
/* #ifdef APP-HARMONY */
/* Vapor text does not inherit the caption metrics from the row. */
.mobile-inline-pair__label--caption { font-size: 13px; line-height: 1.55; }
/* #endif */
/* Resolve the color on the text itself when Vapor cannot inherit a nested variable. */
.mobile-inline-pair__label--ink { color: var(--mobile-workspace-ink, #172033); }
.mobile-inline-pair__label--muted { color: var(--mobile-workspace-muted, #566174); }
.mobile-inline-pair__label--accent { color: var(--mobile-workspace-accent, #5145bf); }
.mobile-inline-pair__label--on-accent {
  color: var(--mobile-workspace-on-accent, #fff);
  font-size: var(--mobile-action-text-size, 16px);
  font-weight: 700;
}
/* Vapor text needs the button metrics on the label, including outlined buttons. */
.mobile-inline-pair__label--control {
  font-size: var(--mobile-inline-control-size, 15px);
  font-weight: 700;
}
/* #endif */
</style>
