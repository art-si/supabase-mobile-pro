<script setup lang="ts">
import { computed } from 'vue'
// #ifdef APP-HARMONY || APP-ANDROID
import { provide } from 'vue'
// #endif
// #ifdef APP && VUE3-VAPOR
import { inject, type ComputedRef } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
const systemInsets = inject(systemInsetsKey, useSystemInsets, true)
const singleRowCard = inject<ComputedRef<boolean> | null>('mobile-single-row-card', null)
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{
  fieldBasis?: number
  actionBasis?: number
  fieldGrow?: number
  actionGrow?: number
  scaleBasis?: boolean
  actionAlign?: 'start' | 'end'
  gap?: number
  rowGap?: number
  hasAction?: boolean
  stretch?: boolean
  align?: 'start' | 'center'
}>(), { fieldBasis: 128, actionBasis: 120, fieldGrow: 3, actionGrow: 1, scaleBasis: true, actionAlign: 'start', gap: 12, hasAction: true, stretch: false })

// #ifdef APP-HARMONY || APP-ANDROID
// An equal pair in a centred form has a stable gutter even when the host
// reports an out-of-date rect for a slotted control after scrolling.
provide('mobile-equal-column-gap', () => props.hasAction && props.fieldGrow === props.actionGrow &&
  props.fieldBasis === props.actionBasis ? props.gap : undefined)
// #endif

// #ifdef APP && VUE3-VAPOR
// A non-wrapping card needs only a horizontal gutter. Extra column
// padding can increase the intrinsic height before margins are applied.
const nativeRowGap = computed(() => singleRowCard?.value ? 0 : (props.rowGap ?? props.gap))
// #endif
const rowStyle = computed(() => {
  let spacing: Record<string, string> = { gap: props.rowGap === undefined ? `${props.gap}px` : `${props.rowGap}px ${props.gap}px` }
  // #ifdef APP && VUE3-VAPOR
  spacing = { margin: `${-nativeRowGap.value / 2}px ${-props.gap / 2}px` }
  // #endif
  return { ...spacing, alignItems: props.stretch ? 'stretch' : props.align === 'center' ? 'center' : 'flex-start' }
})
const containerStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return {}
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return rowStyle.value
  // #endif
})
function columnStyle(basis: number, grow: number) {
  let flexBasis = props.scaleBasis ? `max(${basis}px, ${basis / 16}rem)` : `${basis}px`
  let padding = '0px'
  // #ifdef APP && VUE3-VAPOR
  const inputSize = Number.parseFloat(systemInsets.value['--mobile-type-input'] || '16')
  flexBasis = `${(props.scaleBasis ? Math.max(basis, basis / 16 * inputSize) : basis) + props.gap}px`
  padding = `${nativeRowGap.value / 2}px ${props.gap / 2}px`
  // #endif
  return { flexBasis, flexGrow: grow, flexShrink: 1, padding }
}
const fieldStyle = computed(() => columnStyle(props.fieldBasis, props.fieldGrow))
const actionStyle = computed(() => ({ ...columnStyle(props.actionBasis, props.actionGrow), marginLeft: props.actionAlign === 'end' ? 'auto' : '0px' }))
</script>

<template>
  <view class="mobile-control-row" :style="containerStyle">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view class="mobile-control-row__flow" :style="rowStyle">
    <!-- #endif -->
    <view class="mobile-control-row__column" :style="fieldStyle"><slot /></view>
    <view v-if="hasAction" class="mobile-control-row__column" :style="actionStyle"><slot name="action" /></view>
    <!-- #ifdef APP && VUE3-VAPOR -->
    </view>
    <!-- #endif -->
  </view>
</template>

<style scoped>
/* Padding gutters also work when native Vapor wraps a row; it has no CSS gap. */
.mobile-control-row {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: flex-start;
  align-self: stretch;
  min-width: 0;
}
.mobile-control-row__column {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
}
/* #ifdef APP && VUE3-VAPOR */
/* The input's glass and the adjacent action both cast shadows into the gutter. */
.mobile-control-row, .mobile-control-row__flow, .mobile-control-row__column { overflow: visible; }
/* Keep internal negative gutters off the public root: otherwise inline
   margin:-gap/2 overwrites a consumer's vertical spacing class. */
.mobile-control-row { flex-direction: column; flex-wrap: nowrap; align-items: stretch; }
.mobile-control-row__flow {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: flex-start;
  align-self: stretch;
  min-width: 0;
}
/* #endif */
</style>
