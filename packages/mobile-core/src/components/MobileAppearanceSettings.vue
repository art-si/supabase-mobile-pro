<script setup lang="ts">
import { inject, nextTick, ref } from 'vue'
import MobileGlassExamples from './MobileGlassExamples.vue'
import MobileGlassSetting from './MobileGlassSetting.vue'
import { elementOf, type ElementTarget } from '../form-focus'
import MobileAction from './MobileAction.vue'
import MobileAppearanceMode from './MobileAppearanceMode.vue'
import MobileThemePicker from './MobileThemePicker.vue'
import MobileAppearanceOptions from './MobileAppearanceOptions.vue'
import MobileAppearancePreview from './MobileAppearancePreview.vue'
import type { ThemePresetId } from '../theme'

const props = defineProps<{
  showHint?: boolean
  showMode?: boolean
  showPreview?: boolean
  modelValue: ThemePresetId
  persistPreset: (preset: ThemePresetId) => boolean
}>()
const section = ref<ElementTarget>()
const glassControls = inject('mobile-glass-controls', false)
const pending = ref<ThemePresetId>()

function selectTheme(preset: ThemePresetId) {
  pending.value = props.persistPreset(preset) ? undefined : preset
}

function retry() {
  if (!pending.value) return
  selectTheme(pending.value)
  // #ifdef H5
  if (!pending.value) void nextTick(() => {
    elementOf(section.value)?.querySelector<HTMLElement>('.theme-picker__choice[aria-pressed="true"]')?.focus({ preventScroll: true })
  })
  // #endif
}
</script>

<template>
  <view ref="section" class="mobile-appearance-settings">
    <MobileAppearancePreview v-if="showPreview" />
    <MobileAppearanceMode v-if="showMode" class="mobile-appearance-settings__mode" />
    <MobileThemePicker :grouped="showPreview" :model-value="modelValue" @update:model-value="selectTheme" />
    <MobileGlassSetting v-if="glassControls && !showPreview" />
    <view v-if="pending" class="mobile-appearance-settings__feedback">
      <text role="alert">主题色已应用到当前页面，暂未保存。</text>
      <MobileAction variant="link" @click="retry">重试保存</MobileAction>
    </view>
    <text v-else-if="showHint !== false" class="mobile-appearance-settings__hint">切换后立即应用，下次打开时保留。</text>
    <MobileAppearanceOptions v-if="showPreview" />
    <MobileGlassExamples v-if="glassControls" />
  </view>
</template>

<style scoped lang="scss">
.mobile-appearance-settings { display: flex; flex-direction: column; min-width: 0; gap: var(--mobile-space-2, 8px); }
.mobile-appearance-settings__hint, .mobile-appearance-settings__feedback {
  margin-inline: var(--mobile-space-1, 4px);
  color: var(--mobile-workspace-muted, var(--tms-text-secondary, var(--smis-text-secondary)));
  font-size: var(--mobile-type-label, max(13px, .8125rem));
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.mobile-appearance-settings__hint { text-wrap: balance; }
.mobile-appearance-settings__feedback {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--mobile-space-1, 4px) var(--mobile-space-2, 8px);
}
/* #ifdef APP && VUE3-VAPOR */
/* Vapor omits the 8px flex gap between the mode and theme controls. */
.mobile-appearance-settings__mode { margin-bottom: 20px; }
.mobile-appearance-settings__hint, .mobile-appearance-settings__feedback { margin-top: 8px; }
/* #endif */
</style>
