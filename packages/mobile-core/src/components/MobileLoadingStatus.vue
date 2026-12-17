<script setup lang="ts">
defineOptions({ options: { styleIsolation: 'apply-shared' } })
defineProps<{ label: string; block?: boolean; indicatorOnly?: boolean; stacked?: boolean }>()
</script>

<template>
  <view class="mobile-inline-pair mobile-loading-status" :class="{ 'mobile-loading-status--block': block, 'mobile-loading-status--stacked': stacked }" role="status" :aria-label="indicatorOnly ? label : undefined">
    <slot name="indicator">
      <view class="mobile-loading-status__indicator" aria-hidden="true" />
    </slot>
    <text v-if="!indicatorOnly" class="mobile-loading-status__label" :class="{ 'mobile-loading-status__label--stacked': stacked }">{{ label }}</text>
  </view>
</template>

<style scoped lang="scss">
.mobile-loading-status {
  --mobile-inline-pair-gap: var(--mobile-loading-gap, 14rpx);
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted)));
  line-height: var(--mobile-loading-leading, 1.45);
}

.mobile-loading-status--block {
  --mobile-loading-gap: 8px;
  display: flex;
  justify-content: center;
  min-height: 64px;
  /* #ifdef APP */
  font-size: var(--mobile-type-label, 14px);
  /* #endif */
  /* #ifndef APP */
  font-size: var(--mobile-type-label, max(14px, .875rem));
  /* #endif */
}

.mobile-loading-status__indicator {
  box-sizing: border-box;
  flex: 0 0 auto;
  width: var(--mobile-loading-size, 28px);
  height: var(--mobile-loading-size, 28px);
  border: var(--mobile-loading-stroke, 2px) solid var(--tms-primary-soft, var(--smis-primary-soft));
  /* #ifdef APP */
  border-top-color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  /* #endif */
  /* #ifndef APP */
  border-top-color: currentColor;
  /* #endif */
  border-radius: 50%;
  color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  animation: mobile-loading-spin .8s linear infinite;
}

.mobile-loading-status__label {
  min-width: 0;
  /* #ifndef APP && VUE3-VAPOR */
  overflow-wrap: anywhere;
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  flex-shrink: 1;
  margin-left: var(--mobile-loading-gap, 14rpx);
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted)));
  font-size: var(--mobile-type-label, 14px);
  line-height: var(--mobile-loading-leading, 1.45);
  /* #endif */
}

@keyframes mobile-loading-spin {
  to { transform: rotate(360deg); }
}

/* #ifdef H5 */
@media (prefers-reduced-motion: reduce) {
  .mobile-loading-status__indicator {
    animation: none !important;
    border-color: currentColor;
  }
}
/* #endif */
/* Keep the layout on this view, inside WeChat's component boundary. */
.mobile-loading-status.mobile-loading-status--stacked {
  flex-direction: column;
  justify-content: center;
  align-items: center;
  min-height: 180px;
  --mobile-loading-gap: 12px;
}
.mobile-loading-status__label--stacked {
  margin-left: 0;
  text-align: center;
  /* #ifdef APP */
  margin-top: 12px;
  /* #endif */
}
/* #ifndef APP */
@media (max-height: 470px) {
  .mobile-loading-status.mobile-loading-status--stacked { min-height: 80px; }
}
/* #endif */
</style>
