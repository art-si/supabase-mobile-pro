<script setup lang="ts">
defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ items?: readonly string[]; emphasis?: boolean }>()
</script>

<template>
  <view class="mobile-route-meta">
    <template v-if="items">
      <text v-for="(item, index) in items" :key="index" class="mobile-route-meta__item" :class="{ 'mobile-route-meta__item--strong': emphasis }" translate="no">{{ item }}</text>
    </template>
    <slot v-else />
  </view>
</template>

<style scoped lang="scss">
.mobile-route-meta {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  /* #ifndef APP */
  align-items: baseline;
  column-gap: 10px;
  row-gap: 3px;
  min-width: 0;
  color: var(--mobile-workspace-muted, var(--tms-text-secondary, var(--smis-text-secondary)));
  font-size: max(12px, .75rem);
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
  overflow-wrap: anywhere;
  text-align: start;
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  min-width: 0;
  align-items: center;
  /* #endif */
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-route-meta__item {
  min-width: 0;
  flex-shrink: 1;
  margin-right: 10px;
  margin-bottom: var(--mobile-route-meta-row-gap, 3px);
  color: var(--mobile-workspace-muted, #566174);
  font-size: var(--mobile-type-caption, 12px);
  line-height: 1.45;
}
.mobile-route-meta__item--strong {
  color: var(--mobile-workspace-ink, #172033);
  font-size: var(--mobile-type-name, 14px);
  font-weight: 550;
}
/* #endif */
</style>
