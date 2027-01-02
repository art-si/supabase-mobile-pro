<script setup lang="ts">
import { inject, nextTick, ref } from 'vue'
import MobileGlassSetting from '../../glass/controls/MobileGlassSetting/index.vue'
import { elementOf, type ElementTarget } from '../../../composables/forms/form-focus'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileAppearanceMode from '../MobileAppearanceMode/index.vue'
import MobileAppearanceChoices from '../MobileAppearanceChoices/index.vue'
import MobileConfirmDialog from '../../overlays/MobileConfirmDialog/index.vue'
import MobileThemePicker from './modules/MobileThemePicker.vue'
import MobileAppearanceOptions from './modules/MobileAppearanceOptions.vue'
import MobileAppearancePreview from './modules/MobileAppearancePreview.vue'
import { defaults, displayChoices, useDisplaySettings, type AppearancePreset } from '../../../stores/appearance/display-settings'

const props = withDefaults(defineProps<{
  showHint?: boolean
  showMode?: boolean
  showPreview?: boolean
  modelValue: string
  presets?: AppearancePreset[]
  persistPreset(preset: string): boolean
}>(), { showPreview: true })
const section = ref<ElementTarget>()
const glassControls = inject('mobile-glass-controls', false)
const display = useDisplaySettings()
const blackOptions = displayChoices.black.map(id => ({ id, label: id }))
const pending = ref<string>()
const resets = {
  palette: {
    title: '恢复预设配色？',
    message: '将清除自定义颜色，配色风格恢复为「' + defaults.style + '」。',
    changes: { color: defaults.color, style: defaults.style },
  },
  scale: {
    title: '恢复系统字号？',
    message: '文字大小将跟随系统，其他显示选项保持不变。',
    changes: { scale: defaults.scale },
  },
  display: {
    title: '恢复默认显示选项？',
    message: '配色、字号、底栏等将恢复默认设置。保留已选的主题预设和显示模式。',
    changes: defaults,
  },
}
const confirming = ref(false)
const target = ref<keyof typeof resets>('palette')
function requestReset(key: keyof typeof resets) {
  target.value = key
  confirming.value = true
}
function reset() {
  if (!display) return
  const changes = resets[target.value].changes
  // A display reset clears overrides, retaining the chosen theme and mode.
  display.update(target.value === 'display' ? { ...changes, presetColor: display.settings.presetColor } : changes)
}

function selectTheme(preset: string) {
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
  <view ref="section" class="mobile-appearance-settings" :class="{ 'mobile-appearance-settings--full': showPreview }">
    <MobileAppearancePreview v-if="showPreview" />
    <MobileAppearanceMode v-if="showMode" :grouped="showPreview" class="mobile-appearance-settings__mode" />
    <MobileAppearanceChoices v-if="showPreview && !!display" kind="black" label="暗色背景"
      :choices="blackOptions" :model-value="display.settings.black" @select="display.update({ black: $event })" />
    <MobileThemePicker :presets="presets" :grouped="showPreview" :model-value="modelValue"
      @update:model-value="selectTheme" @reset="requestReset('palette')" />
    <MobileGlassSetting v-if="glassControls && !showPreview" />
    <view v-if="pending" class="mobile-appearance-settings__feedback">
      <text role="alert">主题色已应用到当前页面，暂未保存。</text>
      <MobileAction class="mobile-appearance-settings__retry" variant="link" @click="retry">重试保存</MobileAction>
    </view>
    <text v-else-if="showHint !== false" class="mobile-appearance-settings__hint">切换后立即应用，下次打开时保留。</text>
    <MobileAppearanceOptions v-if="showPreview" @reset="requestReset" />
    <slot v-if="glassControls" name="examples" />
    <MobileConfirmDialog v-if="showPreview" v-model="confirming" root-portal alert :title="resets[target].title" :message="resets[target].message"
      :destructive="false" confirm-text="恢复" cancel-text="取消" @confirm="reset" />
  </view>
</template>

<style scoped lang="scss">
.mobile-appearance-settings { display: flex; flex-direction: column; min-width: 0; }
/* #ifndef APP */
.mobile-appearance-settings { gap: var(--mobile-space-2, 8px); }
.mobile-appearance-settings--full { gap: 0; }
/* #endif */
.mobile-appearance-settings__hint, .mobile-appearance-settings__feedback {
  margin-left: var(--mobile-space-1, 4px);
  margin-right: var(--mobile-space-1, 4px);
  color: var(--mobile-workspace-muted, var(--tms-text-secondary, var(--smis-text-secondary)));
  font-size: var(--mobile-type-label, max(13px, .8125rem));
  line-height: 1.5;
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}
/* #ifndef APP */
.mobile-appearance-settings__hint { text-wrap: balance; }
/* #endif */
.mobile-appearance-settings__feedback {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  /* #ifndef APP */
  gap: var(--mobile-space-1, 4px) var(--mobile-space-2, 8px);
  /* #endif */
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-appearance-settings__feedback { flex-direction: row; }
.mobile-appearance-settings__retry { margin-left: 8px; margin-top: 4px; }
/* Vapor omits the 8px flex gap between the mode and theme controls. */
.mobile-appearance-settings__mode.mobile-appearance-mode--compact { margin-bottom: 8px; }
.mobile-appearance-settings { overflow:visible; }
.mobile-appearance-settings__hint, .mobile-appearance-settings__feedback { margin-top: 8px; }
/* #endif */
</style>
