<script setup lang="ts">
import { computed } from 'vue'
import MobileLoadingStatus from '../../../_mobile-core/components/MobileLoadingStatus.uvue'
import { addUnit } from '../../common/util'
import { loadingProps } from './types'

defineOptions({ name: 'wd-loading', styleIsolation: 'app-and-page' })
const props = defineProps(loadingProps)
const indicatorStyle = computed(() => ({
  '--mobile-loading-size': props.size == null ? '24px' : addUnit(props.size),
  '--mobile-loading-stroke': '2px',
  '--mobile-workspace-accent': props.color || 'var(--tms-primary, var(--smis-primary, #146d66))'
}))
</script>

<template>
  <view :class="['wd-loading', props.customClass, { 'wd-loading--horizontal': props.direction === 'horizontal' }]" :style="props.customStyle" role="status">
    <view :class="['wd-loading__spinner', props.customSpinnerClass]" :style="indicatorStyle">
      <MobileLoadingStatus :label="props.text || '正在加载…'" indicator-only />
    </view>
    <view v-if="$slots.default || props.text" :class="['wd-loading__text', { 'wd-loading__text--horizontal': props.direction === 'horizontal' }]">
      <slot><text class="wd-loading__text-label" :style="{ color: props.color || 'var(--mobile-workspace-muted, #566174)' }">{{ props.text }}</text></slot>
    </view>
  </view>
</template>

<style lang="scss">
.wd-loading { display: flex; flex-direction: column; align-items: center; justify-content: center; }
.wd-loading--horizontal { flex-direction: row; }
.wd-loading__spinner { display: flex; flex-shrink: 0; }
.wd-loading__text { margin-top: 6px; }
.wd-loading__text--horizontal { margin-top: 0; margin-left: 6px; }
.wd-loading__text-label { font-size: var(--mobile-type-body, 14px); }
</style>
