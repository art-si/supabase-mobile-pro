<script setup lang="ts">
defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ color?: string; size?: 'small' | 'medium' }>()
</script>

<template>
  <view class="ai-mark" :class="{ 'ai-mark--small': size === 'small', 'ai-mark--medium': size === 'medium' }"
    :style="{ backgroundColor: color || 'var(--mobile-workspace-accent)' }" aria-hidden="true">
    <image class="ai-mark__image" src="./assistant-spark.png" mode="aspectFit" alt="" />
  </view>
</template>

<style scoped>
.ai-mark {
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  width: 44px; height: 44px; border-radius: 22px;
}
.ai-mark--medium { width: 32px; height: 32px; border-radius: 16px; }
.ai-mark--small { width: 28px; height: 28px; border-radius: 14px; }
.ai-mark__image { width: 76%; height: 76%; }
/* #ifdef H5 */
.ai-mark__image { display: block; }
.ai-mark {
  background-image: linear-gradient(145deg, rgb(255 255 255 / 20%), transparent 53%, rgb(0 0 0 / 10%));
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 20%), 0 0 4px rgb(20 49 74 / 12%);
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .ai-mark { background-image: none; box-shadow: none; }
}
@media (forced-colors: active) { .ai-mark { forced-color-adjust: none; } }
/* #endif */
</style>
