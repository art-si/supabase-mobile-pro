<script setup lang="ts">
import { computed } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
// #endif
const compactSend = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return Number.parseFloat(nativeInsets.value['--mobile-window-width'] || '375') <= 22 * Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16')
  // #endif
  return false
})
import MobileIcon from '../../base/MobileIcon/index.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
withDefaults(defineProps<{
  disabled?: boolean
  mediaDisabled?: boolean
  sendDisabled?: boolean
  busy?: boolean
  emojiOpen?: boolean
  showCamera?: boolean
  showAttachments?: boolean
  /** Explicit state for conditional slots: WeChat retains their slot declarations. */
  showReply?: boolean
  showMeta?: boolean
  /** Presentation labels supplied by the app; each owns its native typography. */
  metadata?: readonly string[]
  attachmentLabel?: string
  emojiTriggerId?: string
  sendLabel?: string
  sendText?: string
}>(), { sendLabel: '发表评论', sendText: '发送', showAttachments: true, showReply: undefined, showMeta: undefined, attachmentLabel: '添加图片 / 视频' })
const emit = defineEmits<{ emoji: []; camera: []; media: []; send: [] }>()
</script>

<template>
  <view class="mobile-comment-composer" data-media-focus-group="composer" :aria-busy="busy || undefined">
    <view v-if="showReply ?? !!$slots.reply" class="mobile-comment-composer__reply"><slot name="reply" /></view>
    <view class="mobile-comment-composer__input"><slot /></view>
    <view v-if="!!$slots.attachments" class="mobile-comment-composer__attachments"><slot name="attachments" /></view>
    <view class="mobile-comment-composer__toolbar">
      <view class="mobile-comment-composer__tools">
        <MobileAction v-if="showAttachments" variant="icon" class="mobile-comment-composer__tool" data-media-add-focus="true"
          :aria-label="attachmentLabel" :disabled="disabled || mediaDisabled || busy" @click="emit('media')">
          <MobileIcon name="photo" :size="22" color="var(--mobile-workspace-accent, #0f766e)" />
        </MobileAction>
        <MobileAction v-if="showCamera" variant="icon" class="mobile-comment-composer__tool"
          aria-label="拍照" :disabled="disabled || mediaDisabled || busy" @click="emit('camera')">
          <MobileIcon name="camera" :size="22" color="var(--mobile-workspace-accent, #0f766e)" />
        </MobileAction>
        <MobileAction :id="emojiTriggerId" variant="icon" class="mobile-comment-composer__tool"
          :class="{ 'mobile-comment-composer__tool--active': emojiOpen }"
          :aria-label="emojiOpen ? '切换到键盘' : '表情'" :aria-expanded="emojiOpen" :disabled="disabled || busy" @click="emit('emoji')">
          <MobileIcon :name="emojiOpen ? 'chevron-down' : 'emoji'" :size="22" color="var(--mobile-workspace-accent, #0f766e)" />
        </MobileAction>
      </view>
      <view v-if="(showMeta ?? !!(metadata?.length || $slots.meta)) && !busy" class="mobile-comment-composer__meta">
        <template v-if="!!metadata">
          <text v-for="(item, index) in metadata" :key="index" class="mobile-comment-composer__meta-label">{{ item }}</text>
        </template>
        <slot v-else name="meta" />
      </view>
      <MobileAction class="mobile-comment-composer__send" glass-material="tinted"
        :class="{ 'mobile-comment-composer__send--compact': compactSend }"
        :aria-label="busy ? '正在发送' : sendLabel" :loading="busy" :aria-busy="busy || undefined"
        :disabled="disabled || sendDisabled || busy" @click="!busy && emit('send')">
        <template v-if="!busy">
          <text v-if="!compactSend" class="mobile-comment-composer__send-text">{{ sendText }}</text>
          <view class="mobile-comment-composer__send-icon" :class="{ 'mobile-comment-composer__send-icon--compact': compactSend }"><MobileIcon name="send" :size="21" color="var(--mobile-workspace-on-accent, #fff)" /></view>
        </template>
      </MobileAction>
    </view>
    <!-- #ifndef APP && VUE3-VAPOR -->
    <text v-if="busy" class="mobile-comment-composer__announcement" role="status">正在发送</text>
    <!-- #endif -->
  </view>
</template>

<style scoped>
.mobile-comment-composer {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  color: var(--mobile-workspace-ink, var(--tms-text-strong));
}
.mobile-comment-composer__input, .mobile-comment-composer__attachments, .mobile-comment-composer__reply {
  min-width: 0;
  padding-left: 4px;
  padding-right: 4px;
}
.mobile-comment-composer__input {
  --mobile-field-background: transparent;
  --mobile-field-scroll-clearance: 0px;
  /* #ifndef APP-HARMONY && VUE3-VAPOR */
  --mobile-field-plain-inset: 11px;
  /* #endif */
}
.mobile-comment-composer__attachments { overflow: visible; }
.mobile-comment-composer__toolbar, .mobile-comment-composer__tools, .mobile-comment-composer__meta {
  display: flex;
  flex-direction: row;
  align-items: center;
}
.mobile-comment-composer__toolbar {
  flex-shrink: 0;
  justify-content: space-between;
  padding-top: 6px;
  border-top: 1px solid var(--mobile-workspace-line, var(--tms-line-subtle));
}
.mobile-comment-composer__tools { flex-shrink: 0; }
.mobile-comment-composer__tool.mobile-action {
  color: var(--mobile-workspace-accent, var(--tms-primary));
  width: 44px;
  height: 44px;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 22px;
  background-color: transparent;
}
.mobile-comment-composer__tool--active.mobile-action { background-color: var(--mobile-workspace-search-surface, var(--tms-surface-muted)); }
.mobile-comment-composer__meta {
  flex: 1;
  flex-wrap: wrap;
  min-width: 0;
  justify-content: flex-end;
  padding-right: 10px;
}
.mobile-comment-composer__meta-label {
  margin-left: 4px;
  font-size: var(--mobile-type-caption, 12px);
  line-height: 1.4;
  color: var(--mobile-workspace-muted, var(--tms-muted));
}
.mobile-comment-composer__send.mobile-action {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: 72px;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 24px;
  color: var(--mobile-workspace-on-accent, #fff);
  background-color: var(--mobile-workspace-accent, var(--tms-primary));
}
.mobile-comment-composer__send-text {
  color: var(--mobile-workspace-on-accent, #fff);
  font-size: var(--mobile-type-action, 14px);
  font-weight: 650;
  line-height: 1.4;
}
.mobile-comment-composer__send-icon { width: 22px; height: 22px; align-items: center; justify-content: center; }
/* #ifdef APP && VUE3-VAPOR */
.mobile-comment-composer__send-icon { display: none; }
.mobile-comment-composer__send-icon--compact { display: flex; }
.mobile-comment-composer__send.mobile-comment-composer__send--compact { width: 44px; min-width: 44px; padding: 0; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.mobile-comment-composer__meta { font-variant-numeric: tabular-nums; }
.mobile-comment-composer__send-icon { display: none; }
@media (max-width: 22rem) {
  .mobile-comment-composer__send.mobile-action { min-width: 44px; width: 44px; padding: 0; }
  .mobile-comment-composer__send-text { display: none; }
  .mobile-comment-composer__send-icon { display: inline-flex; }
}
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.mobile-comment-composer__announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
/* #endif */
/* #ifdef H5 */
.mobile-comment-composer__send[loading]::before { margin: 0; }
@media (prefers-reduced-motion: reduce) {
  .mobile-comment-composer__send[loading]::before { animation: none !important; }
}
/* #endif */
</style>
