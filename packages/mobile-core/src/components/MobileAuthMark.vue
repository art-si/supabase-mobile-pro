<script setup lang="ts">
import { computed, ref } from 'vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{ fallback: string; remote?: string }>()
const loadedMark = ref('')
const failedMark = ref('')
const remoteMark = computed(() => props.remote === failedMark.value ? '' : props.remote)
</script>

<template>
  <view class="mobile-auth-mark" aria-hidden="true">
    <image v-if="!remoteMark || loadedMark !== remoteMark" :src="fallback" class="mobile-auth-mark__image" mode="aspectFit" alt="" />
    <image v-if="remoteMark" :key="remoteMark" :src="remoteMark" class="mobile-auth-mark__image mobile-auth-mark__image--remote"
      :class="{ 'mobile-auth-mark__image--ready': loadedMark === remoteMark }" mode="aspectFit" alt=""
      @load="loadedMark = remoteMark" @error="failedMark = remoteMark" />
  </view>
</template>

<style>
.mobile-auth-mark {
  position: relative;
  flex-shrink: 0;
  width: var(--mobile-icon-tile-size, 38px);
  height: var(--mobile-icon-tile-size, 38px);
  border-radius: var(--mobile-control-radius);
  overflow: hidden;
}
.mobile-auth-mark__image { display: block; width: 100%; height: 100%; }
.mobile-auth-mark__image--remote { position: absolute; top: 0; left: 0; opacity: 0; }
.mobile-auth-mark__image--ready { opacity: 1; }
</style>
