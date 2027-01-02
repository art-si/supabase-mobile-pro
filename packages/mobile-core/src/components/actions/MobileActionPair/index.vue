<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileControlRow from '../../forms/MobileControlRow/index.vue'
// #endif

defineProps<{ single?: boolean; compact?: boolean }>()

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <!-- The shared flex row wraps at layout time, even when a virtual-host
       card mounts before its inner width can be queried. -->
  <MobileControlRow class="mobile-action-pair" :field-basis="compact ? 96 : 136"
    :action-basis="compact ? 96 : 136" :field-grow="1" :action-grow="1"
    :has-action="!single" :gap="8" stretch>
    <slot name="leading" />
    <template #action><slot name="trailing" /></template>
  </MobileControlRow>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <view class="mobile-action-group" :class="{ 'mobile-action-group--compact': compact }">
    <slot name="leading" />
    <slot v-if="!single" name="trailing" />
  </view>
  <!-- #endif -->
</template>

<style scoped>
/* #ifndef APP && VUE3-VAPOR */
.mobile-action-group--compact {
  /* Uni sizes rem from screen width, so measure the label role instead. */
  --mobile-action-group-min-width: calc(var(--mobile-type-name, 14px) * 6.85);
  width: 100%;
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-action-pair { width: 100%; }
/* #endif */
</style>
