<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "../../actions/MobileAction/index.vue"
// #endif

import { preventActionKey, activateButtonKey } from '../../../utils/forms/action-keyboard'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileSegmented from '../../navigation/MobileSegmented/index.vue'
import { computed, ref, watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { onHide } from '@dcloudio/uni-app'
import { getCurrentInstance, nextTick, onBeforeUnmount } from 'vue'
import { useSystemInsets } from '../../../composables/layout/system-insets'
const nativeInsets = useSystemInsets()
const nativeScope = getCurrentInstance()?.proxy
const nativeGridWidth = ref(0)
let gridMeasurement = 0
function measureNativeGrid() {
  const current = ++gridMeasurement
  if (!nativeScope) return
  uni.createSelectorQuery().in(nativeScope).select('.mobile-emoji-picker').boundingClientRect(result => {
    const box = Array.isArray(result) ? result[0] : result
    const width = Number(box?.width)
    if (current === gridMeasurement && visible.value && Number.isFinite(width) && width > 32) nativeGridWidth.value = width
  }).exec()
}
onBeforeUnmount(() => { gridMeasurement++ })
const nativePanelHeight = computed(() => {
  const height = Number.parseFloat(nativeInsets.value['--mobile-window-height'] || '0')
  const safeTop = Number.parseFloat(nativeInsets.value['--mobile-safe-top'] || '0') || 0
  return height > 0 ? Math.max(0, Math.floor(height - safeTop)) : 560
})
const nativeGrid = computed(() => {
  const width = Math.max(1, (nativeGridWidth.value || Number.parseFloat(nativeInsets.value['--mobile-window-width'] || '375')) - 32)
  const size = Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16')
  const columns = Math.max(1, Math.floor((width + 8) / (Math.max(48, size * 3) + 8)))
  // Keep subpixel width so five cells do not leave an extra 5px gutter.
  const cellWidth = Math.floor((width - (columns - 1) * 8) / columns * 1000) / 1000
  return { columns, width: cellWidth, glyph: size * 1.75 }
})
function nativeChoiceStyle(index: number) {
  const grid = nativeGrid.value
  const lastRow = Math.floor((choices.value.length - 1) / grid.columns) * grid.columns
  return { width: grid.width + 'px', flexBasis: grid.width + 'px', flexGrow: 0,
    height: Math.max(48, grid.glyph * 1.2 + 16) + 'px',
    marginRight: index % grid.columns === grid.columns - 1 ? '0px' : '8px',
    marginBottom: index >= lastRow ? '0px' : '8px', boxSizing: 'border-box' }
}
// #endif
import { EMOJI_CATEGORIES, type MobileEmoji } from '../../../utils/text/emoji'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const visible=defineModel<boolean>({required:true})
// #ifdef APP && VUE3-VAPOR
onHide(() => { visible.value = false })
watch([visible, nativeInsets], async ([open]) => {
  gridMeasurement++
  nativeGridWidth.value = 0
  if (!open) return
  await nextTick()
  if (visible.value) measureNativeGrid()
}, { immediate: true })
// #endif
const props=withDefaults(defineProps<{options?:readonly MobileEmoji[];title?:string;triggerId?:string}>(),{title:'选择表情'})
const category=ref('mood')
const choices=computed(()=>props.options || EMOJI_CATEGORIES.find(item=>item.value===category.value)!.options)
// #ifdef APP && VUE3-VAPOR
const nativeBodyHeight = computed(() => {
  const grid = nativeGrid.value
  const rows = Math.ceil(choices.value.length / grid.columns)
  const content = rows * Math.max(48, grid.glyph * 1.2 + 16) + Math.max(0, rows - 1) * 8 + 32
  const safeBottom = Number.parseFloat(nativeInsets.value['--mobile-safe-bottom'] || '0') || 0
  const available = Math.max(0, nativePanelHeight.value - 65 - (props.options ? 0 : 68) - safeBottom)
  return Math.min(content, available)
})
// #endif
const emit=defineEmits<{select:[value:string]}>()
function choose(value:string){visible.value=false;emit('select',value)}
</script>
<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <MobileBottomSheet v-model="visible" :title="title" close-label="关闭表情选择" material="solid"
    :z-index="90" :body-height="nativeBodyHeight" :hide-toolbar="!!options" @after-enter="measureNativeGrid">
    <template #toolbar>
      <MobileSegmented v-model="category" label="表情分类" :options="EMOJI_CATEGORIES" />
    </template>
    <view class="mobile-emoji-picker" :aria-label="options ? '常用表情' : `${EMOJI_CATEGORIES.find(item=>item.value===category)!.label}表情`">
      <MobileAction v-for="(emoji, index) in choices" :key="emoji.value" class="mobile-action mobile-emoji-picker__choice" :style="nativeChoiceStyle(index)" :aria-label="`插入${emoji.label}表情`" @click="choose(emoji.value)"><text :style="{ fontSize: nativeGrid.glyph + 'px' }" aria-hidden="true">{{ emoji.value }}</text></MobileAction>
    </view>
  </MobileBottomSheet>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <MobileBottomSheet v-model="visible" :title="title" close-label="关闭表情选择" :trigger-id="triggerId" initial-focus=".mobile-emoji-picker__choice">
    <view class="mobile-emoji-picker__content">
    <view v-if="!options" class="mobile-emoji-picker__categories"><MobileSegmented v-model="category" label="表情分类" :options="EMOJI_CATEGORIES" /></view>
    <view class="mobile-emoji-picker" :aria-label="options ? '常用表情' : `${EMOJI_CATEGORIES.find(item=>item.value===category)!.label}表情`">
      <button v-for="emoji in choices" :key="emoji.value" class="mobile-action mobile-emoji-picker__choice" :aria-label="`插入${emoji.label}表情`" @click="choose(emoji.value)" role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><text aria-hidden="true">{{ emoji.value }}</text></button>
    </view>
    </view>
  </MobileBottomSheet>
  <!-- #endif -->
</template>
<style scoped>
.mobile-emoji-picker__content { display: flex; flex-direction: column; }
.mobile-emoji-picker__categories, .mobile-emoji-picker { flex-shrink: 0; }
.mobile-emoji-picker { padding: 16px; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-emoji-picker { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit,minmax(max(48px,3rem),1fr)); }
@media (max-width: 22rem) {
  .mobile-emoji-picker__categories :deep(.mobile-segmented) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-emoji-picker { display: flex; flex-direction: row; flex-wrap: wrap; width: 100%; box-sizing: border-box; }
.mobile-emoji-picker__choice { flex-basis: 48px; flex-grow: 1; }
/* #endif */
.mobile-emoji-picker__categories { padding: 12px 16px 0; }
.mobile-emoji-picker__choice.mobile-action { display: flex; align-items: center; justify-content: center; min-width: 48px; min-height: 48px; padding: 8px; font-size: 1.75rem; line-height: 1.2; background: var(--tms-surface-muted,var(--tms-bg)); border-radius: var(--tms-control-radius,12px); }
</style>
