<script setup lang="ts">
// #ifndef H5 || APP-ANDROID || APP-HARMONY
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileInlineLabel from '../../forms/MobileInlineLabel/index.vue'
// #endif
// #ifdef H5 || APP-ANDROID || APP-HARMONY
import { computed } from 'vue'
import { iconGlyphs, type MobileIconName } from '../../../assets/icons/icons'
import MobileGlassButtonGroup from '../../glass/actions/MobileGlassButtonGroup/index.vue'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{
  items: readonly { key: string; label: string; icon: string }[]
  selected?: string
  disabled?: boolean
}>()
defineEmits<{ select: [key: string] }>()
// #ifdef H5 || APP-ANDROID || APP-HARMONY
const buttons = computed(() => props.items.map(tool => ({
  id:tool.key, label:tool.label, showLabel:true,
  icon:Object.prototype.hasOwnProperty.call(iconGlyphs, tool.icon) ? tool.icon as MobileIconName : undefined,
  pressed:props.selected === undefined ? undefined : props.selected === tool.key,
  disabled:props.disabled
})))
// #endif
</script>

<template>
  <!-- #ifdef H5 || APP-ANDROID || APP-HARMONY -->
  <MobileGlassButtonGroup class="guide-shortcuts" label="快捷操作" material="clear"
    :items="buttons" @action="$emit('select', $event)" />
  <!-- #endif -->
  <!-- #ifndef H5 || APP-ANDROID || APP-HARMONY -->
  <view class="tools">
    <MobileAction v-for="tool in items" :key="tool.key" class="tool"
      :aria-label="tool.label" :aria-pressed="selected === undefined ? undefined : selected === tool.key"
      :disabled="disabled" @click="$emit('select', tool.key)">
      <view class="tool-face" :class="{ selected: selected === tool.key }">
        <MobileInlineLabel :icon="tool.icon" :label="tool.label" :label-tone="selected === tool.key ? 'accent' : 'ink'" icon-size="16px" icon-color="var(--mobile-workspace-accent)" />
      </view>
    </MobileAction>
  </view>
  <!-- #endif -->
</template>

<style scoped>
/* #ifndef H5 || APP-ANDROID || APP-HARMONY */
.tools { display: flex; flex-direction: row; margin: 0 -3px 6px; }
.tool.mobile-action {
  display: flex; align-items: center; justify-content: center; flex: 1; min-width: 0; padding: 0 3px;
  min-height: 44px; --mobile-inline-pair-gap: 4px; --mobile-inline-label-size: var(--mobile-type-label);
  --mobile-inline-label-color: var(--mobile-workspace-ink);
}
.tool-face {
  font-size: var(--mobile-type-label); line-height: 1.4; font-weight: 500; color: var(--mobile-workspace-ink);
  flex: 1; display: flex; flex-direction: row; justify-content: center; align-items: center;
  min-width: 0; min-height: 36px; border-radius: 18px; background-color: var(--mobile-workspace-canvas);
}
.tool-face.selected { background-color: var(--mobile-workspace-accent-surface); color: var(--mobile-workspace-accent); --mobile-inline-label-color: var(--mobile-workspace-accent); }
/* #endif */
/* #ifdef H5 || APP-ANDROID || APP-HARMONY */
.guide-shortcuts { margin-bottom: 6px; }
/* #endif */
/* #ifdef H5 */
.guide-shortcuts :deep(.glass-buttons__item) { gap: 4px; padding-inline: 3px; }
.guide-shortcuts :deep(.glass-buttons__text) { min-width: 0; overflow-wrap: anywhere; }
@media (max-width: 350px) {
  .guide-shortcuts :deep(.glass-buttons__text) { font-size: var(--mobile-type-caption); }
}
@media (max-height: 470px) { .guide-shortcuts { margin-bottom: 0; } }
/* #endif */
</style>
