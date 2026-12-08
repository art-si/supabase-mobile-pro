<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from './MobileAction.vue'
import { computed, inject, provide, ref } from 'vue'
import { mobileFieldFocusReporter } from '../field-context'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
const inputFocused = ref(false)
provide(mobileFieldFocusReporter, focused => { inputFocused.value = focused })
const nativeCompactSend = computed(() => Number.parseFloat(nativeInsets.value['--mobile-window-width'] || '375') <= 22 * Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16'))
// #endif
import { preventActionKey, activateButtonKey } from '../action-keyboard'
import MobileIcon from './MobileIcon.vue'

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
}>(), { sendLabel: '发表评论', showAttachments: true, showReply: undefined, showMeta: undefined, attachmentLabel: '添加图片 / 视频' })
const emit = defineEmits<{ emoji: []; camera: []; media: []; send: [] }>()
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view class="mobile-comment-composer-shell">
  <view class="mobile-comment-composer" :class="{ 'mobile-comment-composer--focused': inputFocused && !disabled }" :aria-busy="busy || undefined">
    <view v-if="showReply ?? !!$slots.reply" class="mobile-comment-composer__reply"><slot name="reply" /></view>
    <view class="mobile-comment-composer__input"><slot /></view>
    <view v-if="!!$slots.attachments" class="mobile-comment-composer__attachments"><slot name="attachments" /></view>
    <view class="mobile-comment-composer__toolbar">
      <view class="mobile-comment-composer__tools">
        <MobileAction :id="emojiTriggerId" class="mobile-action mobile-action--icon mobile-comment-composer__tool" aria-label="表情" :aria-expanded="emojiOpen" :disabled="(disabled) || undefined" @click="emit('emoji')" role="button" :tabindex="(disabled) ? -1 : 0" :aria-disabled="!!((disabled))" hover-class="mobile-action--pressed"><MobileIcon name="emoji" :size="24" tone="muted" /></MobileAction>
        <MobileAction v-if="showCamera" class="mobile-action mobile-action--icon mobile-comment-composer__tool" aria-label="拍照" :disabled="(disabled || mediaDisabled) || undefined" @click="emit('camera')" role="button" :tabindex="(disabled || mediaDisabled) ? -1 : 0" :aria-disabled="!!((disabled || mediaDisabled))" hover-class="mobile-action--pressed"><MobileIcon name="camera" :size="24" tone="muted" /></MobileAction>
        <MobileAction v-if="showAttachments" class="mobile-action mobile-action--icon mobile-comment-composer__tool" :aria-label="attachmentLabel" :disabled="(disabled || mediaDisabled) || undefined" @click="emit('media')" role="button" :tabindex="(disabled || mediaDisabled) ? -1 : 0" :aria-disabled="!!((disabled || mediaDisabled))" hover-class="mobile-action--pressed"><MobileIcon name="photo" :size="24" tone="muted" /></MobileAction>
      </view>
      <MobileAction class="mobile-action mobile-comment-composer__send" :class="{ 'mobile-comment-composer__send--compact': nativeCompactSend }" :aria-label="busy ? '正在发送' : sendLabel" :aria-busy="busy || undefined" :disabled="(disabled || sendDisabled || busy) || undefined" @click="!busy && emit('send')" role="button" :tabindex="(disabled || sendDisabled || busy) ? -1 : 0" :aria-disabled="!!((disabled || sendDisabled || busy))" hover-class="mobile-action--pressed">
        <view v-if="busy" class="mobile-comment-composer__spinner" aria-hidden="true" />
        <template v-else><text v-if="!nativeCompactSend" class="mobile-comment-composer__send-text">发送</text><view v-else class="mobile-comment-composer__send-icon"><MobileIcon name="send" :size="22" color="var(--mobile-workspace-on-accent, #ffffff)" /></view></template>
      </MobileAction>
    </view>
    <view v-if="inputFocused && !disabled" class="mobile-comment-composer__focus-ring" aria-hidden="true" />
  </view>
  <view v-if="(showMeta ?? !!(metadata?.length || $slots.meta)) && !busy" class="mobile-comment-composer__meta">
    <template v-if="!!metadata"><text v-for="(item, index) in metadata" :key="index" class="mobile-comment-composer__meta-label">{{ item }}</text></template><slot v-else name="meta" />
  </view>
  <text v-if="busy" class="mobile-comment-composer__announcement" role="status">正在发送</text>
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <view class="mobile-comment-composer-shell">
  <view class="mobile-comment-composer" :aria-busy="busy || undefined">
    <view v-if="showReply ?? !!$slots.reply" class="mobile-comment-composer__reply"><slot name="reply" /></view>
    <view class="mobile-comment-composer__input"><slot /></view>
    <view v-if="!!$slots.attachments" class="mobile-comment-composer__attachments"><slot name="attachments" /></view>
    <view class="mobile-comment-composer__toolbar">
      <view class="mobile-comment-composer__tools">
        <button :id="emojiTriggerId" class="mobile-action mobile-action--icon mobile-comment-composer__tool" aria-label="表情" :aria-expanded="emojiOpen" :disabled="(disabled) || undefined" @click="emit('emoji')" role="button" :tabindex="(disabled) ? -1 : 0" :aria-disabled="!!((disabled))" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><MobileIcon name="emoji" :size="24" tone="muted" /></button>
        <button v-if="showCamera" class="mobile-action mobile-action--icon mobile-comment-composer__tool" aria-label="拍照" :disabled="(disabled || mediaDisabled) || undefined" @click="emit('camera')" role="button" :tabindex="(disabled || mediaDisabled) ? -1 : 0" :aria-disabled="!!((disabled || mediaDisabled))" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><MobileIcon name="camera" :size="24" tone="muted" /></button>
        <button v-if="showAttachments" class="mobile-action mobile-action--icon mobile-comment-composer__tool" :aria-label="attachmentLabel" :disabled="(disabled || mediaDisabled) || undefined" @click="emit('media')" role="button" :tabindex="(disabled || mediaDisabled) ? -1 : 0" :aria-disabled="!!((disabled || mediaDisabled))" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey"><MobileIcon name="photo" :size="24" tone="muted" /></button>
      </view>
      <button class="mobile-action mobile-comment-composer__send" :aria-label="busy ? '正在发送' : sendLabel" :aria-busy="busy || undefined" :disabled="(disabled || sendDisabled || busy) || undefined" @click="!busy && emit('send')" role="button" :tabindex="(disabled || sendDisabled || busy) ? -1 : 0" :aria-disabled="!!((disabled || sendDisabled || busy))" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">
        <view v-if="busy" class="mobile-comment-composer__spinner" aria-hidden="true" />
        <template v-else><text class="mobile-comment-composer__send-text">发送</text><view class="mobile-comment-composer__send-icon"><MobileIcon name="send" :size="22" /></view></template>
      </button>
    </view>
  </view>
  <view v-if="(showMeta ?? !!(metadata?.length || $slots.meta)) && !busy" class="mobile-comment-composer__meta">
    <template v-if="!!metadata"><text v-for="(item, index) in metadata" :key="index" class="mobile-comment-composer__meta-label">{{ item }}</text></template><slot v-else name="meta" />
  </view>
  <text v-if="busy" class="mobile-comment-composer__announcement" role="status">正在发送</text>
  </view>
  <!-- #endif -->
</template>

<style scoped lang="scss">
.mobile-comment-composer-shell { min-width: 0; }
.mobile-comment-composer {
  --mobile-field-textarea-height: var(--mobile-comment-input-height, 84px);
  /* #ifdef MP-WEIXIN */
  --mobile-field-textarea-height: var(--mobile-comment-input-height, clamp(56px, calc(var(--mobile-sheet-viewport-height, 100vh) * .10), 76px));
  /* #endif */
  min-width: 0;
  padding: 12px 8px 8px;
  border: 1px solid var(--mobile-workspace-line, var(--tms-line-subtle));
  border-radius: var(--tms-card-radius, 16px);
  background: var(--tms-surface-muted, var(--tms-bg));
  color: var(--mobile-workspace-ink, var(--tms-text-strong));
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-comment-composer { position: relative; }
.mobile-comment-composer--focused { border-color: var(--mobile-workspace-focus, #0f766e); }
.mobile-comment-composer__focus-ring {
  position: absolute;
  top: -1px;
  right: -1px;
  bottom: -1px;
  left: -1px;
  box-sizing: border-box;
  border-width: 2px;
  border-style: solid;
  border-color: var(--mobile-workspace-focus, #0f766e);
  border-radius: var(--tms-card-radius, 16px);
  pointer-events: none;
}
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.mobile-comment-composer:focus-within {
  border-color: var(--mobile-workspace-focus, var(--tms-primary));
  box-shadow: 0 0 0 1px var(--mobile-workspace-focus, var(--tms-primary));
}
/* #endif */
.mobile-comment-composer__input,
.mobile-comment-composer__attachments,
.mobile-comment-composer__reply { min-width: 0; padding-left: 4px; padding-right: 4px; }
.mobile-comment-composer__reply { margin-bottom: 10px; }
/* #ifndef APP && VUE3-VAPOR */
// The slotted field owns a different scope ID; target its interior only through
// this composer's input region, instead of requiring the composer's ID on it.
.mobile-comment-composer .mobile-comment-composer__input :deep(.mobile-field) {
/* #ifndef APP && VUE3-VAPOR */
gap: 6px;
/* #endif */
 }
.mobile-comment-composer .mobile-comment-composer__input :deep(.mobile-field__control) {
  border: 0;
  border-radius: 0;
  outline: none;
  box-shadow: none;
  background: transparent;
  padding: 4px 0;
}
.mobile-comment-composer .mobile-comment-composer__input :deep(.mobile-field__control:focus-within) { outline: none; box-shadow: none; }
/* #ifdef H5 */
// Uni's wrapper and the focused native textarea have separate browser focus rules.
.mobile-comment-composer .mobile-comment-composer__input :deep(.uni-textarea-textarea),
.mobile-comment-composer .mobile-comment-composer__input :deep(.uni-textarea-textarea:focus),
.mobile-comment-composer .mobile-comment-composer__input :deep(.uni-textarea-textarea:focus-visible) {
  border: 0;
  border-radius: 0;
  background: transparent;
  outline: none;
  box-shadow: none;
}
/* #endif */
.mobile-comment-composer .mobile-comment-composer__input :deep(.mobile-field__control--textarea) {
  min-height: var(--mobile-field-textarea-height);
  height: var(--mobile-field-textarea-height);
  // Uni's native textarea fills its wrapper. Block padding would extend the editing area over the toolbar.
  padding-block: 0;
}
.mobile-comment-composer__attachments:empty { display: none; }
/* #endif */
.mobile-comment-composer__attachments { display: block;  overflow: visible; }
.mobile-comment-composer__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;

/* #ifndef APP && VUE3-VAPOR */
gap: 4px 12px;
/* #endif */

  padding: 6px 4px 2px;
  color: var(--mobile-workspace-muted, var(--tms-muted));
  font-size: var(--mobile-type-caption, .75rem);
  line-height: 1.5;

/* #ifndef APP && VUE3-VAPOR */
font-variant-numeric: tabular-nums;
/* #endif */

}
.mobile-comment-composer__toolbar { display: flex; flex-shrink: 0; align-items: center; justify-content: space-between;
/* #ifndef APP && VUE3-VAPOR */
gap: 4px;
/* #endif */
 }
.mobile-comment-composer__tools { display: flex; flex: 0 0 auto; align-items: center; }
.mobile-comment-composer__tool.mobile-action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  min-width: 48px;
  min-height: 48px;
  padding: 0;
  border: 0;
  border-radius: var(--tms-control-radius, 12px);
  color: var(--mobile-workspace-muted, var(--tms-muted));
  background: transparent;
}
.mobile-comment-composer__send.mobile-action {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  min-width: 64px;
  min-height: 48px;
  padding: 8px 12px;
  border: 0;
  border-radius: var(--tms-control-radius, 12px);
  color: var(--mobile-workspace-on-accent, #fff);
  background: var(--mobile-workspace-accent, var(--tms-primary));
  font-size: var(--mobile-type-action, .875rem);
  font-weight: 650;
  line-height: 1.4;
  white-space: nowrap;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-comment-composer__send-icon { display: none !important; }
/* #endif */
.mobile-comment-composer__spinner {
  box-sizing: border-box;
  width: 22px;
  height: 22px;
  flex: 0 0 22px;
  border: 2px solid var(--mobile-workspace-on-accent, #fff);
  border-right-color: transparent;
  border-radius: 50%;
  animation: mobile-comment-send-spin .8s linear infinite;
}
.mobile-comment-composer__announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;

/* #ifndef APP && VUE3-VAPOR */
clip-path: inset(50%);
/* #endif */

  white-space: nowrap;
}
@keyframes mobile-comment-send-spin { to { transform: rotate(360deg); } }
/* #ifdef H5 */
@media (prefers-reduced-motion: reduce) {
  .mobile-comment-composer__spinner { animation: none !important; }
}
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
@media (max-width: 22rem) {
  .mobile-comment-composer__send.mobile-action { min-width: 48px; width: 48px; padding: 0; }
  .mobile-comment-composer__send-text { display: none; }
  .mobile-comment-composer__send-icon { display: inline-flex !important; }
}
/* #endif */
/* #ifdef MP-WEIXIN */
.mobile-comment-composer {
  display: var(--mobile-comment-composer-display, block);
  flex-direction: column;
}
.mobile-comment-composer__reply, .mobile-comment-composer__attachments {
  order: var(--mobile-comment-details-order, 0);
}
@media (min-width: 560px) and (max-height: 450px) {
  .mobile-comment-composer {
    --mobile-field-textarea-height: var(--mobile-comment-input-height, 48px);
    --mobile-field-label-display: none;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 8px;
    align-items: center;
    padding: 0 8px;
  }
  .mobile-comment-composer__input { grid-column: 1; grid-row: 1; }
  .mobile-comment-composer__toolbar { grid-column: 2; grid-row: 1; }
  .mobile-comment-composer__reply, .mobile-comment-composer__attachments { grid-column: 1 / -1; }
}
/* #endif */
.mobile-comment-composer__meta-label { color: var(--mobile-workspace-muted, var(--tms-muted)); font-size: var(--mobile-type-caption, .75rem); line-height: 1.5; }
/* #ifdef APP && VUE3-VAPOR */
.mobile-comment-composer-shell, .mobile-comment-composer { width: 100%; }
.mobile-comment-composer { box-sizing: border-box; background-color: var(--tms-surface-muted, #edf2ee); }
.mobile-comment-composer__input, .mobile-comment-composer__attachments, .mobile-comment-composer__reply { padding-left: 4px; padding-right: 4px; }
.mobile-comment-composer__toolbar, .mobile-comment-composer__tools { flex-direction: row; }
.mobile-comment-composer__tool.mobile-action { width: 48px; height: 48px; min-width: 48px; min-height: 48px; padding: 0; }
.mobile-comment-composer__send.mobile-action { min-width: 64px; height: 48px; min-height: 48px; padding: 0 12px; border-radius: var(--tms-control-radius, 12px); }
.mobile-comment-composer__meta { flex-direction: row; padding-top: 2px; }
.mobile-comment-composer__meta-label { margin-left: 12px; margin-top: 4px; font-size: var(--mobile-type-caption, 12px); }
.mobile-comment-composer__send { margin-left: 4px; }
.mobile-comment-composer__send.mobile-comment-composer__send--compact { width: 48px; min-width: 48px; height: 48px; min-height: 48px; padding: 0; }
.mobile-comment-composer__send-icon { width: 22px; height: 22px; align-items: center; justify-content: center; }
.mobile-comment-composer__send-text { font-size: var(--mobile-type-action, 14px); font-weight: 650; color: var(--mobile-workspace-on-accent, #ffffff); }
/* #endif */
</style>
