<script setup lang="ts">
import { useControlGlass, useDisplaySettings } from '../display-settings'
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
// #endif

import { computed, ref, watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
import { useNativeOverlayPresentation } from '../overlay-identity'
import { onBackPress } from '@dcloudio/uni-app'
// #endif
import { nextConfirmMessageId } from '../overlay-identity'
// #ifdef H5
import { useOverlayScrollLock } from '../overlay-scroll'
// #endif
import { useOverlayFocus } from '../overlay-focus'
import { activateActionKey, preventActionKey } from '../action-keyboard'
import { popupPositionStyle, popupScrimStyle } from '../popup-presentation'
import MobileControlRow from './MobileControlRow.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const visible = defineModel<boolean>({ required: true })
const props = withDefaults(defineProps<{
  title: string
  message?: string
  cancelText?: string
  showCancel?: boolean
  confirmText?: string
  confirmDisabled?: boolean
  busyText?: string
  destructive?: boolean
  keepOpenOnConfirm?: boolean
  alert?:boolean
  busy?: boolean
}>(), { cancelText: '取消', showCancel: true, confirmText: '确认', busyText: '处理中…', destructive: true })
const emit = defineEmits<{ cancel: []; confirm: []; 'after-close': [] }>()

// #ifdef APP && VUE3-VAPOR
const fluid = inject('mobile-fluid-motion', false)
const expanded = ref(false)
watch(visible, (open, _, cleanup) => {
  if (!fluid) return
  if (!open) { expanded.value = false; return }
  const timer = setTimeout(() => { expanded.value = true }, 32)
  cleanup(() => clearTimeout(timer))
}, { immediate: true })
const insets = inject(systemInsetsKey, useSystemInsets, true)
const { zIndex: nativeZIndex, isTop: nativeIsTop } = useNativeOverlayPresentation(() => visible.value, () => 70)
onBackPress(() => {
  if (!visible.value || !nativeIsTop()) return false
  close('cancel')
  return true
})
// #endif
const display = useDisplaySettings()
const glass = useControlGlass()
const popupZIndex = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return nativeZIndex.value
  // #endif
  return 70
})
let usePopupModal = true
// #ifdef APP && VUE3-VAPOR
// Keep the scrim on the same native layer as the dialog. The Wot transition
// can otherwise size its backdrop to the centered panel instead of the screen.
usePopupModal = false
// #endif
const panelSize = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const width = Number.parseFloat(insets.value['--mobile-window-width'])
  const height = Number.parseFloat(insets.value['--mobile-window-height'])
  if (width > 0 && height > 0) {
    const horizontal = Math.max(16, Number.parseFloat(insets.value['--mobile-safe-left']) || 0, Number.parseFloat(insets.value['--mobile-safe-right']) || 0)
    const vertical = Math.max(16, Number.parseFloat(insets.value['--mobile-safe-top']) || 0, Number.parseFloat(insets.value['--mobile-safe-bottom']) || 0)
    const transition = fluid ? {
      transitionProperty: 'transform', transitionDuration: expanded.value ? '220ms' : '160ms',
      transitionTimingFunction: 'ease-out', transform: expanded.value ? 'scale(1)' : 'scale(.95)'
    } : {}
    return { ...transition, width: Math.min(width * .84, props.alert ? 320 : 360, Math.max(0, width - 2 * horizontal)) + 'px', maxHeight: Math.max(0, height - 2 * vertical) + 'px' }
  }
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
  if (!visible.value || props.busy || (outcome === 'confirm' && props.confirmDisabled)) return
  if (outcome === 'cancel' || !props.keepOpenOnConfirm) visible.value = false
  if (outcome === 'confirm') emit('confirm')
  else emit('cancel')
}

</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view v-if="visible" class="mobile-confirm-scrim" :style="{ zIndex: popupZIndex - 1, backgroundColor: fluid || display ? 'rgba(0,0,0,.24)' : 'rgba(0,0,0,.55)' }"
    aria-hidden="true" @click="!alert && close('cancel')" @touchmove.stop.prevent />
  <!-- #endif -->
  <wd-popup
    :model-value="visible"
    position="center"
    :z-index="popupZIndex"
    :duration="220"
    :lock-scroll="usePopupLock"
    :modal="usePopupModal"
    transition="fade"
    :close-on-click-modal="!busy && !alert"
    custom-class="mobile-confirm-popup"
    :custom-style="popupPositionStyle('center') + 'background:transparent;overflow:visible;'"
    :modal-style="popupScrimStyle() + (glass ? 'background-color:rgba(0,0,0,.3);' : display ? 'background-color:rgba(0,0,0,.24);' : '')"
    @update:model-value="close('cancel')"
    @after-leave="afterLeave"
  >
    <view
      ref="panel"
      class="mobile-confirm"
      :class="{ 'mobile-confirm--soft': !!display, 'mobile-confirm--open': !!display && visible, 'mobile-confirm--glass': glass }"
      :style="panelSize"
      tabindex="-1"
      :role="alert || destructive ? 'alertdialog' : 'dialog'"
      aria-modal="true"
      :aria-label="title"
      :aria-describedby="message ? messageId : undefined"
      :aria-busy="busy || undefined"
    >
      <slot name="icon" />
      <text class="mobile-confirm__title" :class="{ 'mobile-confirm__title--with-copy': message || $slots.default }" role="heading" aria-level="2">{{ title }}</text>
      <scroll-view v-if="message || $slots.default" class="mobile-confirm__body" scroll-y enhanced :show-scrollbar="false">
        <view class="mobile-confirm__copy">
          <text v-if="message" :id="messageId" class="mobile-confirm__message">{{ message }}</text>
          <slot />
        </view>
      </scroll-view>
      <view class="mobile-confirm__actions">
        <slot name="actions" :close="close">
        <MobileControlRow :field-basis="showCancel ? 104 : 0" :action-basis="104" :field-grow="showCancel ? 1 : 0" :action-grow="1" :gap="showCancel ? 10 : 0" stretch>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
          v-if="showCancel"
          class="mobile-action mobile-confirm__button mobile-confirm__cancel"
          :class="{ 'mobile-confirm__button--disabled': busy }"
          role="button"
          :tabindex="busy ? -1 : 0"
          :disabled="busy || undefined"
          :aria-disabled="busy || undefined"
          hover-class="mobile-action--pressed"
          @click="close('cancel')"
        >
          <text class="mobile-confirm__cancel-label">{{ cancelText }}</text>
        </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          v-if="showCancel"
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
<!-- #endif -->
        <template #action>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
          class="mobile-action mobile-confirm__button mobile-confirm__submit"
          :class="{ 'mobile-confirm__submit--danger': destructive, 'mobile-confirm__submit--normal': !destructive, 'mobile-confirm__button--disabled': busy || confirmDisabled }"
          role="button"
          :tabindex="busy || confirmDisabled ? -1 : 0"
          :disabled="busy || confirmDisabled || undefined"
          :aria-disabled="busy || confirmDisabled || undefined"
          hover-class="mobile-action--pressed"
          @click="close('confirm')"
        >
          <text class="mobile-confirm__submit-label" :class="{ 'mobile-confirm__submit-label--danger': destructive }">{{ busy ? busyText : confirmText }}</text>
        </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          class="mobile-action mobile-confirm__button mobile-confirm__submit"
          :class="{ 'mobile-confirm__submit--danger': destructive, 'mobile-confirm__submit--normal': !destructive, 'mobile-confirm__button--disabled': busy || confirmDisabled }"
          role="button"
          :tabindex="busy || confirmDisabled ? -1 : 0"
          :disabled="busy || confirmDisabled || undefined"
          :aria-disabled="busy || confirmDisabled || undefined"
          hover-class="mobile-action--pressed"
          @click="close('confirm')"
          @keydown="preventActionKey"
          @keyup="activateActionKey($event, () => close('confirm'))"
        >
          <text class="mobile-confirm__submit-label" :class="{ 'mobile-confirm__submit-label--danger': destructive }">{{ busy ? busyText : confirmText }}</text>
        </button>
<!-- #endif -->
        </template>
        </MobileControlRow>
        </slot>
      </view>
    </view>
  </wd-popup>
</template>

<style scoped lang="scss">
/* #ifdef H5 */
// A transformed sheet can be smaller than the viewport. Use its actual bounds.
// Keep display in CSS so Wot's inline display:none still wins after dismissal.
:global(.wd-popup.mobile-confirm-popup) {
  display: flex;
  flex-direction: column;
  max-height: calc(100% - 32px);
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-confirm-scrim {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, .55);
}
/* #endif */
$button-padding: 8px;
$button-border: 1px;

.mobile-confirm {
  --mobile-confirm-accent: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  --mobile-confirm-accent-rgb: var(--tms-primary-rgb, var(--smis-primary-rgb));
  display: flex;
  flex-direction: column;
  min-height: 0;
  box-sizing: border-box;
  /* #ifndef APP && VUE3-VAPOR */
  width: min(84vw, 360px, calc(100vw - 2 * max(16px, var(--mobile-safe-left, 0px), var(--mobile-safe-right, 0px))));
  max-height: 80vh;
  max-height: calc(100dvh - 2 * max(16px, var(--mobile-safe-top, 0px), var(--mobile-safe-bottom, 0px)));
  /* #endif */
  /* #ifndef APP && VUE3-VAPOR */
  gap: 12px;
  /* #endif */
  padding: 20px;
  overflow: hidden;
  border-radius: var(--mobile-glass-radius, 24px);
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface)));
  box-shadow: var(--tms-shadow-floating, var(--smis-shadow-floating));
  overflow-wrap: anywhere;
  text-align: start;
}

.mobile-confirm__body { flex: 0 1 auto; min-height: 0; width: 100%; }
.mobile-confirm__copy { display: flex; flex-direction: column; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-confirm__body { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); overscroll-behavior: contain; }
.mobile-confirm__copy { display: grid; gap: 12px; }
/* #endif */

.mobile-confirm__title {
  flex-shrink: 0;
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
  flex-shrink: 0;
  margin-top: 2px;
}

.mobile-confirm__button.mobile-action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  text-align: center;
  min-width: 0;
  flex-grow: 1;
  /* #ifndef APP && VUE3-VAPOR */
  min-height: max(44px, var(--tms-control-height, var(--smis-control-height)));
  /* #endif */
  /* #ifdef APP && VUE3-VAPOR */
  // Native min-height excludes padding and borders even with border-box.
  min-height: calc(var(--mobile-glass-dialog-action, var(--tms-control-height, var(--smis-control-height, 44px))) - #{2 * ($button-padding + $button-border)});
  /* #endif */
  padding: $button-padding;
  border: $button-border solid transparent;
  border-radius: var(--mobile-confirm-button-radius, 22px);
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
  color: var(--mobile-workspace-on-accent, #fff);
  background: var(--mobile-confirm-accent);
}

.mobile-confirm__submit--danger.mobile-action {
  color: var(--tms-red-strong, var(--smis-red-strong));
  background: var(--tms-red-soft, var(--smis-red-soft));
  border-color: rgba(220, 38, 38, .18);
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-confirm { width: 84%; max-width: 360px; background-color: var(--mobile-workspace-surface, #ffffff); }
.mobile-confirm__title--with-copy { margin-bottom: 12px; }
.mobile-confirm__actions { margin-top: 14px; }
.mobile-confirm__cancel.mobile-action {
  border-color: var(--mobile-workspace-line, #dbe4df);
  background-color: var(--mobile-glass-dialog-cancel, var(--tms-primary-soft));
}
.mobile-confirm__submit--normal.mobile-action { background-color: var(--mobile-workspace-accent, #0f6b5b); }
.mobile-confirm__submit--danger.mobile-action { background-color: var(--tms-red-soft, #fef2f2); }
.mobile-confirm__cancel-label, .mobile-confirm__submit-label { font-size: var(--mobile-type-action, 15px); font-weight: 700; }
.mobile-confirm__cancel-label { color: var(--mobile-workspace-accent, #0f6b5b); }
.mobile-confirm__submit-label { color: var(--mobile-workspace-on-accent, #ffffff); }
.mobile-confirm__submit-label--danger { color: var(--tms-red-strong, #b42331); }
/* #endif */
/* #ifdef H5 */
/* The panel owns the glass. Standard and slotted actions use the flat
   GlassDialogClose treatment, including in a workbench with button lift. */
.mobile-confirm--glass {
  --dialog-soft: color-mix(in srgb, var(--mobile-workspace-ink, #171717) 10%, transparent);
  --dialog-hover: color-mix(in srgb, var(--mobile-workspace-ink, #171717) 15%, transparent);
  .mobile-confirm__actions :deep(.mobile-action) {
    min-height: 48px;
    font-size: max(15px, var(--mobile-type-action, 15px));
    font-weight: 600;
    border-radius: 999px;
    border-color: transparent;
    background-image: none !important;
    box-shadow: none !important;
    backdrop-filter: none;
    transition: background-color 150ms, scale 150ms;
    &:focus-visible { outline: 2px solid #3291ff; outline-offset: 2px; }
    &:is([aria-disabled="true"],:disabled) { opacity: .4; }
    &:not([aria-disabled="true"],:disabled):active { opacity: 1; scale: .97; }
  }
  &[aria-busy="true"] .mobile-confirm__actions :deep(.mobile-action) { opacity: .6; }
  .mobile-confirm__actions :deep(.mobile-confirm__cancel),
  .mobile-confirm__actions :deep(.mobile-confirm__submit--danger) {
    background-color: var(--dialog-soft);
    @media (hover:hover) {
      &:not([aria-disabled="true"],:disabled):hover { background-color: var(--dialog-hover); }
    }
  }
  .mobile-confirm__actions :deep(.mobile-confirm__cancel) { color: var(--mobile-workspace-ink); }
  .mobile-confirm__actions :deep(.mobile-confirm__submit--danger) {
    color: var(--mobile-dialog-danger, var(--tms-red-strong, #c52b36));
  }
  .mobile-confirm__actions :deep(.mobile-confirm__submit--normal) {
    background-color: var(--mobile-confirm-accent);
    color: var(--mobile-workspace-on-accent, #fff);
    @media (hover:hover) {
      &:not([aria-disabled="true"],:disabled):hover { filter: brightness(.95); }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .mobile-confirm__actions :deep(.mobile-action) {
      transition: none;
      &:not([aria-disabled="true"],:disabled):active { scale: 1; }
    }
  }
}
.mobile-confirm.mobile-confirm--soft { border-radius: 32px; }
@supports (backdrop-filter: blur(18px)) {
  @media not ((prefers-reduced-transparency: reduce) or (prefers-contrast: more) or (forced-colors: active)) {
    .mobile-confirm.mobile-confirm--glass {
      width:min(var(--mobile-confirm-width,28rem),calc(100vw - 2 * max(16px,var(--mobile-safe-left,0px),var(--mobile-safe-right,0px))));
      border:1px solid transparent;
      padding:23px 14px 14px;
      gap:6px;
      border-radius:38px;
      --mobile-confirm-button-radius:24px;
      background: linear-gradient(145deg, var(--mobile-workspace-surface), color-mix(in srgb, var(--mobile-workspace-surface) 86%, transparent));
      backdrop-filter: blur(20px) saturate(150%);
      box-shadow: inset 0 1px 1px #ffffff68, inset 0 -1px 2px #0001, 0 14px 46px #0002;
    }
    .mobile-confirm--glass[role="alertdialog"] { --mobile-confirm-width:320px; }
    .mobile-confirm--glass .mobile-confirm__title { text-wrap:pretty; padding-inline:8px; font-size:max(17px,var(--mobile-type-subtitle,17px)); line-height:1.3; font-weight:600; }
    .mobile-confirm--glass .mobile-confirm__message { text-wrap:pretty; padding-inline:8px; font-weight:400; font-size:max(15px,var(--mobile-type-body,15px)); line-height:1.34; }
    .mobile-confirm--glass .mobile-confirm__copy { gap:16px; }
    // Keep the field focus outline inside the scrollport, even on its last line.
    .mobile-confirm--glass .mobile-confirm__copy:has(.mobile-field) {
      padding: 0 6px 6px;
      box-sizing: border-box;
      .mobile-confirm__message { padding-inline: 2px; }
    }
    .mobile-confirm--glass:has(.mobile-field) .mobile-confirm__actions { margin-top:14px; }
    .mobile-confirm--glass .mobile-confirm__actions { margin-top:20px; }
  }
}
@media (prefers-reduced-motion: no-preference) {
  .mobile-confirm--soft { scale: .96; transition: scale 160ms ease-in; }
  .mobile-confirm--soft.mobile-confirm--open { scale: 1; transition: scale 220ms cubic-bezier(.2,.8,.2,1); }
  @starting-style { .mobile-confirm--soft.mobile-confirm--open { scale: .94; } }
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-confirm--glass { border-color: rgba(255,255,255,.32); border-width: 1px; box-shadow: 0 8px 24px rgba(0,0,0,.14); }
/* #endif */
</style>
