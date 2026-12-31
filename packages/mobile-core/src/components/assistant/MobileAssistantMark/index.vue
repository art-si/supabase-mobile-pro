<script setup lang="ts">
defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ color?: string; size?: 'small' | 'medium' }>()
</script>

<template>
  <view class="ai-mark" :class="{ 'ai-mark--small': size === 'small', 'ai-mark--medium': size === 'medium' }"
    :style="{ backgroundColor: color || 'var(--mobile-workspace-accent)' }" aria-hidden="true">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view class="ai-mark__light" aria-hidden="true"
      :class="{ 'ai-mark__light--small': size === 'small', 'ai-mark__light--medium': size === 'medium' }" />
    <!-- #endif -->
    <image class="ai-mark__image" src="../../../assets/images/assistant-spark.png" mode="aspectFit" alt="" />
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
/* #ifdef APP && VUE3-VAPOR */
/* Keep the inset rim independent of the spark's 76% content box. */
.ai-mark { position: relative; box-shadow: 0 0 4px rgba(20,49,74,.12); }
.ai-mark__light {
  position: absolute; left: 0; right: 0; top: 0; bottom: 0;
  pointer-events: none;
  border-radius: 22px;
  border: 1px solid rgba(255,255,255,.2);
  background-image: linear-gradient(to bottom right, rgba(255,255,255,.2), rgba(255,255,255,0), rgba(0,0,0,.1));
}
.ai-mark__light--medium { border-radius: 16px; }
.ai-mark__light--small { border-radius: 14px; }
/* #endif */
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
