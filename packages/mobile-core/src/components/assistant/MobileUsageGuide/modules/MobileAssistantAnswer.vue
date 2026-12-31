<script setup lang="ts">
import type { ChatAnswer } from '../../../../utils/text/assistant-chat'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileInlineLabel from '../../../forms/MobileInlineLabel/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ reply?: ChatAnswer; error?: string; busy?: boolean; pendingLabel?: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <view class="chat-reply" aria-live="polite">
    <template v-if="reply">
      <text class="chat-text" selectable>{{ reply.answer }}</text>
      <text class="chat-source">AI 生成，重要信息请核实</text>
    </template>
    <template v-else-if="error">
      <text class="chat-text" role="alert">{{ error }}</text>
      <MobileAction class="chat-retry" variant="link" :disabled="busy" aria-label="重新提问" @click="$emit('retry')">
        <MobileInlineLabel icon="refresh" label="重新提问" icon-size="16px" />
      </MobileAction>
    </template>
    <view v-else class="chat-pending" role="status">
      <wd-loading size="18px" type="circular" />
      <text class="chat-progress">{{ pendingLabel || '正在生成回答…' }}</text>
    </view>
  </view>
</template>

<style scoped>
.chat-reply { display: flex; flex-direction: column; min-width: 0; padding: 10px 4px 8px; }
.chat-text { color: var(--mobile-workspace-ink); font-size: var(--mobile-type-body); line-height: 1.7; }
.chat-source, .chat-progress { color: var(--mobile-workspace-muted); font-size: var(--mobile-type-caption); line-height: 1.5; }
.chat-source { margin-top: 10px; }
.chat-retry.mobile-action { align-self: flex-start; color: var(--mobile-workspace-accent); font-size: var(--mobile-type-name); }
.chat-pending { display: flex; flex-direction: row; align-items: center; }
.chat-progress { margin-left: 8px; }
/* #ifdef H5 */
.chat-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-source { overflow-wrap: anywhere; }
/* #endif */
</style>
