<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { hexToHsv, hsvToHex, normalizeHex, type ThemeHsv } from '../theme-color'
import MobileAction from './MobileAction.vue'
import MobileBottomSheet from './MobileBottomSheet.vue'
import MobileCheckMark from './MobileCheckMark.vue'
import MobileColorTrack from './MobileColorTrack.vue'
import MobileField from './MobileField.vue'
import MobileGlassCard from './MobileGlassCard.vue'
import MobileGlassIcon from './MobileGlassIcon.vue'
import MobileSegmented from './MobileSegmented.vue'
import MobileThemeSamples from './MobileThemeSamples.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const visible = defineModel<boolean>({ required: true })
const props = defineProps<{ color: string }>()
const emit = defineEmits<{ apply: [color: string] }>()
const modes = [
  { value: 'grid', label: '网格' }, { value: 'spectrum', label: '光谱' }, { value: 'sliders', label: '滑块' }
] as const
const sliders = [
  { kind: 'hue', key: 'h', label: '色相', unit: '°' },
  { kind: 'saturation', key: 's', label: '饱和度', unit: '%' },
  { kind: 'brightness', key: 'v', label: '亮度', unit: '%' },
] as const
const mode = ref<typeof modes[number]['value']>('sliders')
const keyboard = ref(0)
const draft = ref('')
const error = ref('')
const hsv = ref<ThemeHsv>({ h: 0, s: 0, v: 0 })
const preview = computed(() => hsvToHex(hsv.value.h, hsv.value.s, hsv.value.v))

watch(visible, open => {
  keyboard.value = 0
  if (!open) return
  draft.value = normalizeHex(props.color) || '#5145BF'
  hsv.value = hexToHsv(draft.value)
  error.value = ''
}, { immediate: true })

function input(value: string) {
  draft.value = value
  const hex = normalizeHex(value)
  if (hex) hsv.value = hexToHsv(hex, hsv.value.h)
  error.value = ''
}
function pick(value: ThemeHsv) {
  hsv.value = value
  draft.value = preview.value
  error.value = ''
}
function apply() {
  const hex = normalizeHex(draft.value)
  if (!hex) {
    error.value = '请输入六位色值，例如 #C3FF22'
    return
  }
  visible.value = false
  emit('apply', hex)
}
</script>

<template>
  <MobileBottomSheet v-model="visible" title="自定义颜色" close-label="取消自定义颜色"
    root-portal resizable tall header-actions material="glass" initial-focus=".color-editor__cancel"
    :snap-points="[0.55, 0.8, 0.95]" :initial-snap="0.8" :keyboard-height="keyboard">
    <template #heading>
      <view class="color-editor__header">
        <MobileAction variant="icon" glass-material="clear" class="color-editor__cancel"
          aria-label="取消自定义颜色" @click="visible = false">
          <MobileGlassIcon name="close" glyph="Cancel01" size="23px" />
        </MobileAction>
        <text class="color-editor__title" role="heading" aria-level="2">自定义颜色</text>
        <MobileAction variant="icon" glass-material="clear" aria-label="应用颜色" @click="apply">
          <MobileCheckMark size="24px" color="var(--mobile-workspace-ink)" />
        </MobileAction>
      </view>
    </template>
    <view class="color-editor">
      <MobileGlassCard surface="liquid">
        <view class="color-editor__preview">
          <view class="color-editor__samples"><MobileThemeSamples :color="preview" /></view>
          <view class="color-editor__input">
            <MobileField :model-value="draft" @update:model-value="input" field="appearance-color"
              label="十六进制颜色" :show-label="false" :clearable="false" :adjust-position="false"
              no-bottom-space placeholder="#C3FF22" :maxlength="7" :error="error" @keyboard="keyboard = $event" />
          </view>
        </view>
      </MobileGlassCard>
      <view class="color-editor__modes">
        <MobileSegmented label="选色方式" v-model="mode" :options="modes" single-row />
      </view>
      <MobileGlassCard surface="liquid">
        <template v-if="mode === 'sliders'">
          <view v-for="(track, i) in sliders" :key="track.key" class="color-editor__slider"
            :class="{ 'color-editor__slider--next': i > 0 }">
            <view class="color-editor__line">
              <text class="color-editor__label">{{ track.label }}</text>
              <text class="color-editor__value">{{ Math.round(hsv[track.key]) }}{{ track.unit }}</text>
            </view>
            <MobileColorTrack :kind="track.kind" :h="hsv.h" :s="hsv.s" :v="hsv.v" @change="pick" />
          </view>
        </template>
        <MobileColorTrack v-else :kind="mode" :h="hsv.h" :s="hsv.s" :v="hsv.v" @change="pick" />
      </MobileGlassCard>
    </view>
  </MobileBottomSheet>
</template>

<style scoped>
.color-editor__header, .color-editor__preview, .color-editor__line {
  display: flex; flex-direction: row; align-items: center; justify-content: space-between;
}
.color-editor__title {
  flex: 1; min-width: 0; text-align: center; font-size: var(--mobile-type-body, 16px);
  color: var(--mobile-workspace-ink); font-weight: 700; line-height: 1.4;
}
.color-editor { display: flex; flex-direction: column; padding: 12px 16px 24px; }
.color-editor__samples { width: 46%; flex-shrink: 1; min-width: 108px; max-width: 156px; }
.color-editor__input { flex: 1; margin-left: 12px; min-width: 0; }
.color-editor__modes {
  margin: 16px 0;
  /* #ifndef APP */
  --mobile-segmented-selection: var(--mobile-workspace-accent);
  --mobile-segmented-selection-ink: var(--mobile-workspace-on-accent);
  /* #endif */
  /* #ifdef H5 */
  --lens-selection: var(--mobile-workspace-accent);
  --lens-selected-ink: var(--mobile-workspace-on-accent);
  /* #endif */
}
.color-editor__slider { display: flex; flex-direction: column; }
.color-editor__slider--next { margin-top: 12px; }
.color-editor__label, .color-editor__value { font-size: var(--mobile-type-name, 14px); color: var(--mobile-workspace-muted); line-height: 1.5; }
.color-editor__label { font-weight: 650; }
/* #ifndef APP */
.color-editor__value { font-variant-numeric: tabular-nums; }
@media (max-width: 359px) {
  .color-editor__preview { flex-wrap: wrap; }
  .color-editor__samples { width: 108px; }
  .color-editor__input { margin-left: 8px; }
}
/* #endif */
</style>
