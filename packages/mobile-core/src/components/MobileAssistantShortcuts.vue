<script setup lang="ts">
import MobileAction from './MobileAction.vue'
import MobileInlineLabel from './MobileInlineLabel.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{
  items: readonly { key: string; label: string; icon: string }[]
  selected?: string
  disabled?: boolean
}>()
defineEmits<{ select: [key: string] }>()
</script>

<template>
  <view class="tools">
    <MobileAction v-for="tool in items" :key="tool.key" class="tool"
      :aria-label="tool.label" :aria-pressed="selected === undefined ? undefined : selected === tool.key"
      :disabled="disabled" @click="$emit('select', tool.key)">
      <view class="tool-face" :class="{ selected: selected === tool.key }">
        <MobileInlineLabel :icon="tool.icon" :label="tool.label" :label-tone="selected === tool.key ? 'accent' : 'ink'" icon-size="16px" icon-color="var(--mobile-workspace-accent)" />
      </view>
    </MobileAction>
  </view>
</template>

<style scoped>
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
/* #ifdef H5 */
.tool-face, .tool.mobile-action { border-radius: var(--mobile-pill-radius, 999px); }
.tool-face.selected { box-shadow: inset 0 0 0 1px var(--mobile-workspace-accent); }
@media (max-width: 350px) {
  .tool-face { font-size: var(--mobile-type-caption); --mobile-inline-pair-gap: 3px; --mobile-inline-label-size: var(--mobile-type-caption); }
}
@media (max-height: 470px) { .tools { margin-bottom: 0; } }
/* #endif */
</style>
