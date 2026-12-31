<script setup lang="ts">
// A check inside a disk needs a fixed visual center independent of font metrics.
// Both rounded strokes meet at (40%, 69%) of the square.
defineProps<{ size: string; color: string }>()
</script>

<template>
  <view class="mobile-check-mark" :style="{ width: size, height: size }" aria-hidden="true">
    <view class="mark-stroke mark-short" :style="{ backgroundColor: color }" />
    <view class="mark-stroke mark-long" :style="{ backgroundColor: color }" />
  </view>
</template>

<style scoped>
.mobile-check-mark { position: relative; flex-shrink: 0; }
.mark-stroke { position: absolute; height: 11%; border-radius: 20px; }
/* On a 16px disk the endpoints are (3.5,8) and (12.5,5). */
.mark-short { left: 12.5%; top: 53%; width: 37%; transform: rotate(45deg); }
.mark-long { left: 26.5%; top: 43%; width: 65%; transform: rotate(-45deg); }
</style>
