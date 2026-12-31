<script setup lang="ts">
import MobileAvatar from '../../../account/MobileAvatar/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ text: string; context?: string; avatarUrl?: string; name?: string; showAvatar?: boolean }>()
</script>

<template>
  <view class="question-row">
    <view class="question-bubble">
      <text v-if="context" class="question-context">{{ context }}</text>
      <text class="guide-question-text" selectable>{{ text }}</text>
    </view>
    <view v-if="showAvatar" class="question-avatar">
      <MobileAvatar :src="avatarUrl" :name="name || '我'" :size="32" initial-color="var(--mobile-workspace-accent)" />
    </view>
  </view>
</template>

<style scoped>
.question-row { display: flex; flex-direction: row; justify-content: flex-end; align-items: flex-start; min-width: 0; padding-left: 16px; }
.question-bubble {
  display: flex; flex-direction: column; flex-shrink: 1; min-width: 0; padding: 10px 14px;
  border-radius: 18px 5px 18px 18px; background-color: var(--mobile-workspace-accent-surface);
}
.question-avatar { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; margin-left: 8px; margin-top: 6px; flex-shrink: 0; border-radius: 16px; background-color: var(--mobile-workspace-surface); }
.guide-question-text { color: var(--mobile-workspace-ink); font-size: var(--mobile-type-action); line-height: 1.6; }
.question-context { font-size: var(--mobile-type-caption); line-height: 1.5; color: var(--mobile-workspace-muted); }
/* #ifdef H5 */
.guide-question-text { white-space: pre-wrap; overflow-wrap: anywhere; }
/* #endif */
</style>
