<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import { computed, getCurrentInstance, nextTick, ref, watch } from 'vue'
import { useSystemInsets } from '../../../composables/layout/system-insets'
// #endif

const props = defineProps<{ single?: boolean; compact?: boolean }>()

// #ifdef APP && VUE3-VAPOR
const insets = useSystemInsets()
const scope = getCurrentInstance()?.proxy
const width = ref(0)
const stacked = computed(() => {
  const fontSize = Number.parseFloat(insets.value['--mobile-type-input'] || '16')
  return props.single || width.value < fontSize * (props.compact ? 12 : 17) + 8
})

watch(insets, async (_, __, onCleanup) => {
  if (!scope) return
  let current = true
  onCleanup(() => { current = false })
  await nextTick()
  if (!current) return
  uni.createSelectorQuery().in(scope).select('.mobile-action-pair').boundingClientRect(result => {
    const box = Array.isArray(result) ? result[0] : result
    if (current && box?.width) width.value = box.width
  }).exec()
}, { immediate: true, flush: 'post' })
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view class="mobile-action-pair" :class="{ 'mobile-action-pair--stacked': stacked }">
    <view :class="{ 'mobile-action-pair__column': !stacked }"><slot name="leading" /></view>
    <view v-if="!single" :class="stacked ? 'mobile-action-pair__item--below' : 'mobile-action-pair__column mobile-action-pair__item--beside'">
      <slot name="trailing" />
    </view>
  </view>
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
.mobile-action-pair { width: 100%; flex-direction: row; }
.mobile-action-pair--stacked { flex-direction: column; }
.mobile-action-pair__column { flex-grow: 1; flex-shrink: 1; flex-basis: 0px; min-width: 0px; }
.mobile-action-pair__item--beside { margin-left: 8px; }
.mobile-action-pair__item--below { margin-top: 8px; }
/* #endif */
</style>
