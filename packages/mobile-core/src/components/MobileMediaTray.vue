<script setup lang="ts">
defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ horizontal?: boolean; scrolling?: boolean }>()
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <scroll-view v-if="horizontal" class="mobile-media-tray mobile-media-tray--horizontal"
    :direction="scrolling === false ? 'none' : 'horizontal'" :show-scrollbar="false">
    <slot />
  </scroll-view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <scroll-view v-if="horizontal" class="mobile-media-tray mobile-media-tray--horizontal"
    :scroll-x="scrolling !== false" :scroll-y="false" :show-scrollbar="false" enhanced>
    <slot />
  </scroll-view>
  <!-- #endif -->
  <view v-else class="mobile-media-tray"><slot /></view>
</template>

<style scoped>
.mobile-media-tray { width: 100%; min-width: 0; }
/* #ifndef APP */
.mobile-media-tray { display: block; }
/* #endif */
.mobile-media-tray--horizontal { height: 112px; }
</style>
