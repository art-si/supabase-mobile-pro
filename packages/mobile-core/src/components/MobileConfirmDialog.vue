<script setup lang="ts">
import { computed, ref, watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
// #endif
import { nextConfirmMessageId } from '../overlay-identity'
// #ifdef H5
import { useOverlayScrollLock } from '../overlay-scroll'
// #endif
import { useOverlayFocus } from '../overlay-focus'
import { activateActionKey, preventActionKey } from '../action-keyboard'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const visible = defineModel<boolean>({ required: true })
const props = withDefaults(defineProps<{
  title: string
  message?: string
  cancelText?: string
  confirmText?: string
  destructive?: boolean
  keepOpenOnConfirm?: boolean
  busy?: boolean
}>(), { cancelText: '取消', confirmText: '确认', destructive: true })
const emit = defineEmits<{ cancel: []; confirm: []; 'after-close': [] }>()

// #ifdef APP && VUE3-VAPOR
const insets = inject(systemInsetsKey, useSystemInsets, true)
// #endif
const panelSize = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const width = Number.parseFloat(insets.value['--mobile-window-width'])
  const height = Number.parseFloat(insets.value['--mobile-window-height'])
  if (width > 0 && height > 0) return { width: Math.min(width * .84, 360) + 'px', maxHeight: height * .8 + 'px' }
  // #endif
  return {}
})
const messageId = nextConfirmMessageId()
const panel = ref<HTMLElement | { $el: HTMLElement }>()
let usePopupLock = true
// #ifdef H5
usePopupLock = false
const presented = ref(visible.value)
watch(visible, open => { if (open) presented.value = true }, { flush: 'sync' })
useOverlayScrollLock(() => visible.value || presented.value)
// #endif
function afterLeave() {
  if (visible.value) return
  // #ifdef H5
  presented.value = false
  // #endif
  emit('after-close')
}
useOverlayFocus(visible, {
  panel: () => panel.value,
  initial: '.mobile-confirm__cancel',
  cancel: () => close('cancel')
})

function close(outcome: 'cancel' | 'confirm') {
  if (!visible.value || props.busy) return
  if (outcome === 'cancel' || !props.keepOpenOnConfirm) visible.value = false
  if (outcome === 'confirm') emit('confirm')
  else emit('cancel')
}

</script>

<template>
  <wd-popup
    :model-value="visible"
    position="center"
    :z-index="70"
    :duration="220"
    :lock-scroll="usePopupLock"
    transition="fade"
    :close-on-click-modal="!busy"
    custom-style="background:transparent;overflow:visible;"
    @update:model-value="close('cancel')"
    @after-leave="afterLeave"
  >
    <view
      ref="panel"
      class="mobile-confirm"
      :style="panelSize"
      tabindex="-1"
      :role="destructive ? 'alertdialog' : 'dialog'"
      aria-modal="true"
      :aria-label="title"
      :aria-describedby="message ? messageId : undefined"
      :aria-busy="busy || undefined"
    >
      <text class="mobile-confirm__title" role="heading" aria-level="2">{{ title }}</text>
      <text v-if="message" :id="messageId" class="mobile-confirm__message">{{ message }}</text>
      <slot />
      <view class="mobile-confirm__actions">
        <button
          class="mobile-action mobile-confirm__button mobile-confirm__cancel"
          :class="{ 'mobile-confirm__button--disabled': busy }"
          role="button"
          :tabindex="busy ? -1 : 0"
          :disabled="busy || undefined"
          :aria-disabled="busy || undefined"
          hover-class="mobile-action--pressed"
          @click="close('cancel')"
          @keydown="preventActionKey"
          @keyup="activateActionKey($event, () => close('cancel'))"
        >
          <text class="mobile-confirm__cancel-label">{{ cancelText }}</text>
        </button>
        <button
          class="mobile-action mobile-confirm__button mobile-confirm__submit"
          :class="{ 'mobile-confirm__submit--danger': destructive, 'mobile-confirm__submit--normal': !destructive, 'mobile-confirm__button--disabled': busy }"
          role="button"
          :tabindex="busy ? -1 : 0"
          :disabled="busy || undefined"
          :aria-disabled="busy || undefined"
          hover-class="mobile-action--pressed"
          @click="close('confirm')"
          @keydown="preventActionKey"
          @keyup="activateActionKey($event, () => close('confirm'))"
        >
          <text class="mobile-confirm__submit-label" :class="{ 'mobile-confirm__submit-label--danger': destructive }">{{ confirmText }}</text>
        </button>
      </view>
    </view>
  </wd-popup>
</template>

<style scoped lang="scss">
.mobile-confirm {
  --mobile-confirm-accent: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  --mobile-confirm-accent-rgb: var(--tms-primary-rgb, var(--smis-primary-rgb));
  /* #ifndef APP && VUE3-VAPOR */
  display: grid;
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  display: flex;
  flex-direction: column;
  /* #endif */
  box-sizing: border-box;
  /* #ifndef APP && VUE3-VAPOR */
  width: min(84vw, 360px, calc(100vw - 2 * max(16px, var(--mobile-safe-left, 0px), var(--mobile-safe-right, 0px))));
  max-height: 80vh;
  max-height: calc(100dvh - 2 * max(16px, var(--mobile-safe-top, 0px), var(--mobile-safe-bottom, 0px)));
  /* #endif */
  gap: 12px;
  padding: 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: 12px;
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface)));
  box-shadow: var(--tms-shadow-floating, var(--smis-shadow-floating));
  overflow-wrap: anywhere;
  text-align: start;
}

.mobile-confirm__title {
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong)));
  font-size: var(--mobile-type-subtitle, 1.0625rem);
  font-weight: 700;
  line-height: 1.35;
  text-wrap: balance;
}

.mobile-confirm__message {
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted)));
  font-size: var(--mobile-type-body, .875rem);
  line-height: 1.5;
}

.mobile-confirm__actions {
  /* #ifndef APP && VUE3-VAPOR */
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.5rem), 1fr));
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  /* #endif */
  gap: 10px;
  margin-top: 2px;
}

.mobile-confirm__button.mobile-action {
  /* #ifndef APP && VUE3-VAPOR */
  display: grid;
  place-items: center;
  width: 100%;
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 104px;
  /* #endif */
  min-width: 0;
  min-height: max(44px, var(--tms-control-height, var(--smis-control-height)));
  padding: 8px;
  border: 1px solid transparent;
  border-radius: var(--tms-control-radius, var(--smis-control-radius));
  font-size: var(--mobile-type-action, .875rem);
  font-weight: 700;
  line-height: 1.4;
  white-space: normal;
}

.mobile-confirm__button.mobile-action:active {
  opacity: .76;
}

.mobile-confirm__button--disabled {
  opacity: .6;
}

.mobile-confirm__cancel.mobile-action {
  color: var(--mobile-confirm-accent);
  background: var(--tms-primary-soft, var(--smis-primary-soft));
  border-color: rgba(var(--mobile-confirm-accent-rgb), .22);
}

.mobile-confirm__submit.mobile-action {
  color: #fff;
  background: var(--mobile-confirm-accent);
}

.mobile-confirm__submit--danger.mobile-action {
  color: var(--tms-red-strong, var(--smis-red-strong));
  background: var(--tms-red-soft, var(--smis-red-soft));
  border-color: rgba(220, 38, 38, .18);
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-confirm { width: 84%; max-width: 360px; }
.mobile-confirm__message { margin-top: 12px; }
.mobile-confirm__actions { margin-top: 12px; }
.mobile-confirm__cancel { margin-right: 8px; }
.mobile-confirm__cancel-label, .mobile-confirm__submit-label { font-size: var(--mobile-type-action, 15px); font-weight: 700; }
.mobile-confirm__cancel-label { color: var(--mobile-workspace-accent, #0f6b5b); }
.mobile-confirm__submit-label { color: var(--mobile-workspace-on-accent, #ffffff); }
.mobile-confirm__submit-label--danger { color: var(--tms-red-strong, #b42331); }
/* #endif */
</style>
