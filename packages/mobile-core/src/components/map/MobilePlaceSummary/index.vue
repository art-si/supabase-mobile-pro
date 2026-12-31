<script setup lang="ts">
import MobileIcon from '../../base/MobileIcon/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ place: string; hint?: string }>()
</script>

<template>
  <view class="mobile-place">
    <view class="mobile-place__pin" aria-hidden="true">
      <MobileIcon name="location-fill" :size="19" color="var(--mobile-workspace-accent)" />
    </view>
    <view class="mobile-place__body">
      <text class="mobile-place__name" selectable user-select>{{ place }}</text>
      <text v-if="hint" class="mobile-place__hint" selectable user-select>{{ hint }}</text>
    </view>
  </view>
</template>

<style scoped>
.mobile-place { display: flex; flex-direction: row; align-items: flex-start; min-width: 0; }
.mobile-place__pin {
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  border-radius: 19px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--mobile-workspace-accent-surface);
}
.mobile-place__body { display: flex; flex-direction: column; margin-left: 12px; flex: 1; min-width: 0; }
.mobile-place__name { color: var(--mobile-workspace-ink); font-size: var(--mobile-type-heading, 17px); line-height: 1.4; font-weight: 600; }
.mobile-place__hint { margin-top: 4px; color: var(--mobile-workspace-muted); font-size: var(--mobile-type-label, 13px); line-height: 1.5; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-place__name, .mobile-place__hint { overflow-wrap: anywhere; }
/* #endif */
</style>
