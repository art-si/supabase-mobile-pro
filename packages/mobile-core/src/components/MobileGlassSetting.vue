<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDisplaySettings } from '../display-settings'
import MobileGlassSwitch from './MobileGlassSwitch.vue'
import MobileSegmented from './MobileSegmented.vue'

defineProps<{ strength?: boolean }>()
const display = useDisplaySettings()
const enabled = computed(() => display?.settings.glass !== '无')
const previous = ref('标准')
const levels = ['标准', '极致'].map(value => ({ value, label: value }))
function toggle(next: boolean) {
  if (!display || next === enabled.value) return
  if (enabled.value) previous.value = display.settings.glass
  display.update({ glass: enabled.value ? '无' : previous.value })
}
</script>

<template>
  <view v-if="display" class="glass-setting mobile-group">
    <MobileGlassSwitch master label="液态玻璃" :model-value="enabled" @update:model-value="toggle" />
    <MobileSegmented v-if="strength && enabled" single-row label="玻璃强度" :options="levels"
      :model-value="display.settings.glass" @update:model-value="display.update({ glass: $event })" />
  </view>
</template>

<style scoped>
.glass-setting { padding: 8px 16px; }
</style>
