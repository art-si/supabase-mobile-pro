<script setup lang="ts">
import { useControlGlass, useDisplaySettings } from '../../../stores/appearance/display-settings'
// #ifdef APP && VUE3-VAPOR
import MobileAction from "../../actions/MobileAction/index.vue"
// #endif

import { computed, ref, watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { inject, type CSSProperties } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
import { useNativeOverlayPresentation } from '../../../composables/overlays/overlay-identity'
import { onBackPress } from '@dcloudio/uni-app'
// #endif
// #ifdef APP && VUE3-VAPOR
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { animateConfirmScale } from '../../../utils/platform/native/overlays/native-confirm-motion'
// #endif
import { nextConfirmMessageId } from '../../../composables/overlays/overlay-identity'
// #ifdef H5
import { shallowRef } from 'vue'
import { activeSheetSurface } from '../../../composables/overlays/overlay-focus'
import { elementOf, type ElementTarget } from '../../../composables/forms/form-focus'
import { useOverlayScrollLock } from '../../../composables/overlays/overlay-scroll'
// #endif
import { useOverlayFocus } from '../../../composables/overlays/overlay-focus'
import { activateActionKey, preventActionKey } from '../../../utils/forms/action-keyboard'
import { popupPositionStyle, popupScrimStyle } from '../../../utils/layout/popup-presentation'
import MobileControlRow from '../../forms/MobileControlRow/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const visible = defineModel<boolean>({ required: true })
const props = withDefaults(defineProps<{
  title: string
  message?: string
  cancelText?: string
  showCancel?: boolean
  confirmText?: string
  confirmDisabled?: boolean
  initialFocus?: string
  busyText?: string
  destructive?: boolean
  keepOpenOnConfirm?: boolean
  alert?:boolean
  /** The surrounding H5 page remains scrollable outside a framed dialog. */
  inline?: boolean
  /** Lift a confirmation out of a card or tab panel, keeping the page theme. */
  rootPortal?: boolean
  /** Use a locally positioned native frame that already centers its content. */
  nativeInline?: boolean
  /** Opt in to the inset glass notice and the Android confirmation layout. */
  nativeNotice?: boolean
  /** Opt a standard two-action preview into the wide Harmony glass panel. */
  nativeGlassPair?: boolean
  busy?: boolean
}>(), { cancelText: '取消', showCancel: true, confirmText: '确认', busyText: '处理中…', destructive: true, nativeNotice: true })
const emit = defineEmits<{ cancel: []; confirm: []; 'after-enter': []; 'after-close': [] }>()
const panel = ref<HTMLElement | { $el: HTMLElement }>()
const display = useDisplaySettings()
const glass = useControlGlass()

// #ifdef APP && VUE3-VAPOR
const fluid = inject('mobile-fluid-motion', false)
const expanded = ref(false)
const reduced = ref(false)
watch(visible, (open, _, cleanup) => {
  // #ifndef APP-ANDROID
  if (!fluid) return
  // #endif
  if (!open) { expanded.value = false; return }
  reduced.value = bindGlass('', '', false) === 0
  if (reduced.value) { expanded.value = true; return }
  const timer = setTimeout(() => { expanded.value = true }, 32)
  cleanup(() => clearTimeout(timer))
}, { immediate: true })
const insets = inject(systemInsetsKey, useSystemInsets, true)
const { host: nativeHost, zIndex: nativeZIndex, handleBack: handleOverlayBack } = useNativeOverlayPresentation(() => visible.value, () => 70)
const nativePortal = computed(() => props.rootPortal && !props.nativeInline ? nativeHost : undefined)
onBackPress(() => handleOverlayBack(() => close('cancel')))
// #endif
// #ifdef APP && VUE3-VAPOR
const panelScale = ref(.92)
// Wait for the mounted panel, then start its spring and
// reverse from the current frame if dismissal interrupts the entrance.
watch([panel, visible, glass, reduced], ([element, open, enabled, quiet], _, cleanup) => {
  if (!fluid || !enabled || quiet) { panelScale.value = 1; return }
  if (!element) { panelScale.value = .92; return }
  cleanup(animateConfirmScale(open, panelScale.value, value => { panelScale.value = value }))
}, { flush: 'post' })
// #endif
const fadeDuration = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (reduced.value) return 1
  // #endif
  // #ifdef H5 || APP && VUE3-VAPOR
  if (glass.value) return visible.value ? 200 : 150
  // #endif
  return 220
})
const noticeLayout = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  // #ifdef APP-ANDROID
  return !!props.nativeNotice && glass.value && !props.nativeInline
  // #endif
  // #ifndef APP-ANDROID
  return !!props.nativeNotice && glass.value && !props.showCancel && !props.destructive && !props.alert && !props.nativeInline
  // #endif
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return false
  // #endif
})
const pairLayout = computed(() => {
  // #ifdef APP-HARMONY && VUE3-VAPOR
  return !!props.nativeGlassPair && !props.nativeNotice && glass.value && !!props.showCancel
    && !props.destructive && !props.alert && !props.inline && !props.nativeInline
  // #endif
  // #ifndef APP-HARMONY && VUE3-VAPOR
  return false
  // #endif
})
const wideLayout = computed(() => noticeLayout.value || pairLayout.value)
// #ifdef APP && VUE3-VAPOR
const noticeLabelStyle = computed(() => {
  if (!wideLayout.value) return undefined
  const action = Number.parseFloat(insets.value['--mobile-type-action']) || 15
  return { fontSize: Math.max(15, action) + 'px' }
})
const pairCancelStyle = computed(() => {
  if (!pairLayout.value) return undefined
  // Vapor does not evaluate the web dialog's color-mix(ink 10%, transparent).
  const color = insets.value['--mobile-workspace-ink'] || ''
  const ink = /^#[0-9a-f]{6}$/i.test(color) ? color : insets.value['--mobile-glass-track'] === '#34353b' ? '#f5f5f7' : '#172033'
  const rgb = [1, 3, 5].map(i => Number.parseInt(ink.slice(i, i + 2), 16))
  return { backgroundColor: 'rgba(' + rgb.join(',') + ',0.1)', borderColor: 'transparent' }
})
// #endif
const localDialog = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return props.nativeInline
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return false
  // #endif
})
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
    const transition = !fluid ? {} :
      reduced.value ? {} : glass.value ? { transform: 'scale(' + panelScale.value + ')' } :
      {
        transitionProperty: 'transform', transitionDuration: expanded.value ? '220ms' : '160ms',
        transitionTimingFunction: 'ease-out', transform: expanded.value ? 'scale(1)' : 'scale(.95)'
      }
    if (localDialog.value) return { ...transition, width: '100%', maxWidth: '448px', alignSelf:'center' }
    if (wideLayout.value) {
      const top = Math.max(0, Number.parseFloat(insets.value['--mobile-safe-top']) || 0)
      const bottom = Math.max(0, Number.parseFloat(insets.value['--mobile-safe-bottom']) || 0)
      const limit = props.alert || props.destructive ? 320 : 448
      const dark = insets.value['--mobile-glass-track'] === '#34353b'
      // The fixed popup centers on the full screen. Include asymmetric system
      // bars in its outer box, keeping the panel centered in the usable area.
      return {
        ...transition,
        width: Math.min(limit, Math.max(0, width - 2 * horizontal)) + 'px', maxWidth: limit + 'px',
        maxHeight: Math.max(0, height - top - bottom - 32) + 'px',
        marginTop: top + 'px', marginBottom: bottom + 'px',
        // #ifdef APP-ANDROID
        '--mobile-confirm-title-size': Math.max(17, Number.parseFloat(insets.value['--mobile-type-subtitle']) || 0) + 'px',
        '--mobile-confirm-message-size': Math.max(15, Number.parseFloat(insets.value['--mobile-type-body']) || 0) + 'px',
        '--mobile-confirm-soft-fill': dark ? 'rgba(255,255,255,.10)' : 'rgba(24,27,34,.10)',
        backgroundColor: dark ? 'rgba(34,35,40,.94)' : 'rgba(255,255,255,.92)',
        backdropFilter: 'blur(18px)',
        // #endif
        // #ifndef APP-ANDROID
        ...(insets.value['--mobile-glass-popup-fill'] === '#ffffff' ? { backgroundColor: '#f8f8f9' } : {})
        // #endif
      }
    }
    return { ...transition, width: Math.min(width * .84, props.alert ? 320 : 360, Math.max(0, width - 2 * horizontal)) + 'px', maxHeight: Math.max(0, height - 2 * vertical) + 'px' }
  }
  // #endif
  return {}
})
const messageId = nextConfirmMessageId()
let usePopupLock = true
const presented = ref(visible.value)
// #ifdef APP && VUE3-VAPOR
// Keep both native layers in the same host through the popup's leave transition.
const renderPortal = computed(() => !nativePortal.value || (nativePortal.value.ready.value && presented.value))
// #endif
// #ifdef H5
usePopupLock = false
const portalOrigin = shallowRef<ElementTarget>()
const pageHost = computed(() => props.rootPortal && !props.inline
  ? elementOf(portalOrigin.value)?.closest<HTMLElement>('.mobile-workspace') ?? 'body'
  : undefined)
const drawerHost = shallowRef<HTMLElement>()
const layer = shallowRef<ElementTarget>()
// Drawer transforms also offset fixed children. A manual popover uses the
// viewport for centering while remaining inside the drawer's focus boundary.
watch(layer, target => {
  const el = elementOf(target)
  if (drawerHost.value && el?.isConnected && el.showPopover && !el.matches(':popover-open')) el.showPopover()
}, { flush:'post' })
// #endif
// Capture the drawer before this dialog takes focus. Its outside siblings
// are inert. Keep the popup above the scroll clip through its exit animation.
watch(visible, open => {
  if (!open) return
  // #ifdef H5
  drawerHost.value = props.inline ? undefined : activeSheetSurface()?.closest<HTMLElement>('.glass-sheet') ?? undefined
  // #endif
  presented.value = true
}, { immediate:true, flush:'sync' })
// #ifdef H5
useOverlayScrollLock(() => !props.inline && (visible.value || presented.value))
// #endif
function afterLeave() {
  if (visible.value) return
  presented.value = false
  // #ifdef H5
  drawerHost.value = undefined
  // #endif
  emit('after-close')
}
useOverlayFocus(visible, {
  panel: () => panel.value,
  // Handle Command-Period alongside Escape, even if the input's scroll view
  // consumes bubbling key events or the content is rendered in a portal.
  get cancelOnCommandPeriod() { return glass.value },
  get initial() { return props.initialFocus || '.mobile-confirm__cancel' },
  cancel: () => close('cancel')
})

// #ifdef APP-ANDROID && VUE3-VAPOR
// Vapor can detach one of two fixed siblings when text resizing reflows
// the scroll view. Keep the panel and hit area in a single fixed frame.
// Cancel the previous completion when the user reverses the transition.
watch([visible, panel], ([open, element], _, cleanup) => {
  if (open ? !element : !presented.value) return
  const delay = fadeDuration.value + (open && !reduced.value ? 32 : 0)
  const timer = setTimeout(() => {
    if (open && visible.value) emit('after-enter')
    else if (!open) afterLeave()
  }, delay)
  cleanup(() => clearTimeout(timer))
}, { immediate: true, flush: 'post' })
// #endif

// #ifdef APP && VUE3-VAPOR
const showScrim = computed(() => {
  if (presented.value && panel.value) return true
  return visible.value
})
let singleFrame = false
// #ifdef APP-ANDROID
singleFrame = true
// #endif
const scrimStyle = computed<CSSProperties>(() => ({
  position: localDialog.value ? 'absolute' : 'fixed',
  zIndex: localDialog.value ? 0 : popupZIndex.value - (singleFrame ? 0 : 1),
  opacity: (!singleFrame && !fluid) || reduced.value || expanded.value ? 1 : 0,
  backgroundColor:
    glass.value ? 'rgba(0,0,0,.3)' :
    fluid || display ? 'rgba(0,0,0,.24)' : 'rgba(0,0,0,.55)',
  transitionProperty: 'opacity',
  transitionDuration: fadeDuration.value + 'ms',
}))
// #endif

function close(outcome: 'cancel' | 'confirm') {
  if (!visible.value || props.busy || (outcome === 'confirm' && props.confirmDisabled)) return
  if (outcome === 'cancel' || !props.keepOpenOnConfirm) visible.value = false
  if (outcome === 'confirm') emit('confirm')
  else emit('cancel')
}

</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <Teleport v-if="renderPortal" :to="nativePortal?.selector || ''" :disabled="!nativePortal">
  <!-- #ifdef APP-ANDROID -->
  <view v-if="showScrim" class="mobile-confirm-scrim mobile-confirm-frame" :style="scrimStyle">
    <view class="mobile-confirm-hit-area" aria-hidden="true" @click.stop="!alert && close('cancel')" @touchmove.stop.prevent />
  <!-- #endif -->
  <!-- #ifndef APP-ANDROID -->
  <view v-if="showScrim" class="mobile-confirm-scrim" :style="scrimStyle"
    aria-hidden="true" @click.stop="!alert && close('cancel')" @touchmove.stop.prevent />
  <!-- #endif -->
  <!-- #endif -->
  <!-- #ifdef H5 -->
  <view v-if="rootPortal && !inline" ref="portalOrigin" aria-hidden="true" style="display:none" />
  <teleport v-if="presented" :to="drawerHost || pageHost || 'body'" :disabled="!drawerHost && !pageHost">
  <view ref="layer" class="mobile-confirm-layer" :popover="drawerHost ? 'manual' : undefined">
  <!-- #endif -->
  <!-- #ifndef APP-ANDROID && VUE3-VAPOR -->
  <wd-popup
    :model-value="visible"
    position="center"
    :z-index="popupZIndex"
    :duration="fadeDuration"
    :lock-scroll="usePopupLock && !localDialog"
    :modal="usePopupModal"
    transition="fade"
    :close-on-click-modal="!busy && !alert"
    custom-class="mobile-confirm-popup"
    :custom-style="(localDialog ? 'position:relative;top:0;left:0;transform:translate(0px,0px);' : popupPositionStyle('center')) + 'background:transparent;overflow:visible;'"
    :modal-style="popupScrimStyle() + (glass ? 'background-color:rgba(0,0,0,.3);' : display ? 'background-color:rgba(0,0,0,.24);' : '')"
    @update:model-value="close('cancel')"
    @after-enter="visible && emit('after-enter')"
    @after-leave="afterLeave"
  >
  <!-- #endif -->
    <view
      ref="panel"
      class="mobile-confirm"
      :class="{ 'mobile-confirm--soft': !!display, 'mobile-confirm--open': (!!display || glass) && visible, 'mobile-confirm--glass': glass, 'mobile-confirm--notice': wideLayout }"
      :style="panelSize"
      tabindex="-1"
      :role="alert || destructive ? 'alertdialog' : 'dialog'"
      :aria-modal="localDialog || inline ? undefined : true"
      :aria-label="title"
      :aria-describedby="message ? messageId : undefined"
      :aria-busy="busy || undefined"
    >
      <slot name="icon" />
      <text class="mobile-confirm__title" :class="{ 'mobile-confirm__title--with-copy': message || $slots.default, 'mobile-confirm__title--notice': wideLayout }" role="heading" aria-level="2">{{ title }}</text>
      <scroll-view v-if="message || $slots.default" class="mobile-confirm__body" scroll-y enhanced :show-scrollbar="false">
        <view class="mobile-confirm__copy">
          <text v-if="message" :id="messageId" class="mobile-confirm__message" :class="{ 'mobile-confirm__message--notice': wideLayout }">{{ message }}</text>
          <slot />
        </view>
      </scroll-view>
      <view class="mobile-confirm__actions" :class="{ 'mobile-confirm__actions--notice': wideLayout }">
        <slot name="actions" :close="close">
        <MobileControlRow :field-basis="showCancel ? 104 : 0" :action-basis="104" :field-grow="showCancel ? 1 : 0" :action-grow="1" :gap="showCancel ? 10 : 0" stretch>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
          v-if="showCancel"
          class="mobile-action mobile-confirm__button mobile-confirm__cancel"
          :class="{ 'mobile-confirm__button--disabled': busy, 'mobile-confirm__cancel--pair': pairLayout, 'mobile-confirm__button--soft': noticeLayout }"
          :style="pairCancelStyle"
          role="button"
          :tabindex="busy ? -1 : 0"
          :disabled="busy || undefined"
          :aria-disabled="busy || undefined"
          hover-class="mobile-action--pressed"
          @click="close('cancel')"
        >
          <text class="mobile-confirm__cancel-label" :class="{ 'mobile-confirm__cancel-label--notice': noticeLayout, 'mobile-confirm__cancel-label--pair': pairLayout }" :style="noticeLabelStyle">{{ cancelText }}</text>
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
          :class="{ 'mobile-confirm__submit--danger': destructive, 'mobile-confirm__submit--normal': !destructive, 'mobile-confirm__button--disabled': busy || confirmDisabled, 'mobile-confirm__submit--notice': wideLayout, 'mobile-confirm__button--soft': noticeLayout && destructive }"
          role="button"
          :tabindex="busy || confirmDisabled ? -1 : 0"
          :disabled="busy || confirmDisabled || undefined"
          :aria-disabled="busy || confirmDisabled || undefined"
          hover-class="mobile-action--pressed"
          @click="close('confirm')"
        >
          <text class="mobile-confirm__submit-label" :class="{ 'mobile-confirm__submit-label--danger': destructive, 'mobile-confirm__submit-label--notice': wideLayout }" :style="noticeLabelStyle">{{ busy ? busyText : confirmText }}</text>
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
  <!-- #ifndef APP-ANDROID && VUE3-VAPOR -->
  </wd-popup>
  <!-- #endif -->
  <!-- #ifdef APP-ANDROID && VUE3-VAPOR -->
  </view>
  <!-- #endif -->
  <!-- #ifdef H5 -->
  </view>
  </teleport>
  <!-- #endif -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  </Teleport>
  <!-- #endif -->
</template>

<style scoped lang="scss">
/* #ifdef H5 */
// A transformed sheet can be smaller than the viewport. Use its actual bounds.
// Keep display in CSS so Wot's inline display:none still wins after dismissal.
.mobile-confirm-layer { display: contents; }
@supports selector(:popover-open) {
  .mobile-confirm-layer[popover]:popover-open {
    display:block;
    position:fixed;
    inset:0;
    width:auto;
    height:auto;
    margin:0;
    border:0;
    padding:0;
    background:transparent;
    color:inherit;
    overflow:visible;
  }
}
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
/* #ifdef APP-ANDROID */
.mobile-confirm-frame {
  align-items: center;
  justify-content: center;
}
.mobile-confirm-hit-area {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
}
/* #endif */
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
    .mobile-confirm--glass .mobile-confirm__title { text-wrap:pretty; padding-inline:8px; font-size:max(17px,var(--mobile-type-subtitle,17px)); line-height:calc(22 / 17); font-weight:600; }
    .mobile-confirm--glass .mobile-confirm__message { text-wrap:pretty; padding-inline:8px; font-weight:400; font-size:max(15px,var(--mobile-type-body,15px)); line-height:calc(20 / 15); }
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
  // Wot owns the scrim and fade. Apply the pane spring once, about its centre.
  .mobile-confirm--glass { scale:.97; transition:scale 150ms cubic-bezier(.23,1,.32,1); }
  .mobile-confirm--glass.mobile-confirm--open {
    scale:1;
    transition:scale 600ms linear(0,.094,.303,.54,.752,.914,1.02,1.076,1.094,1.089,1.07,1.048,1.027,1.011,1,.993,.991,.991,.993,.995,1);
  }
  @starting-style { .mobile-confirm--glass.mobile-confirm--open { scale:.92; } }
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-confirm.mobile-confirm--glass { background-color: var(--mobile-glass-popup-fill, var(--mobile-workspace-surface)); border-color: rgba(255,255,255,.32); border-width: 1px; box-shadow: 0 8px 24px rgba(0,0,0,.14); }
.mobile-confirm.mobile-confirm--notice {
  border: 1px solid rgba(255,255,255,.52);
  border-color: var(--mobile-glass-panel-edge, rgba(255,255,255,.52));
  border-radius: 38px;
  padding: 23px 14px 14px;
  box-shadow: 0 14px 46px rgba(0,0,0,.13);
}
.mobile-confirm__title--notice, .mobile-confirm__message--notice {
  padding-left: 8px;
  padding-right: 8px;
}
.mobile-confirm__title--notice { margin-bottom: 6px; line-height: 1.3; font-weight: 600; }
.mobile-confirm__message--notice { line-height: 1.34; font-weight: 400; }
// Vapor has no flex gap. The web action margin follows a 6px gap.
.mobile-confirm__actions--notice { margin-top: 26px; }
.mobile-confirm__cancel--pair.mobile-action,
.mobile-confirm__submit--notice.mobile-action {
  min-height: calc(48px - #{2 * ($button-padding + $button-border)});
  border-radius: 24px;
}
.mobile-confirm__cancel-label--pair { color: var(--mobile-workspace-ink, #172033); }
.mobile-confirm__cancel-label--pair,
.mobile-confirm__submit-label--notice { line-height: 1.4; font-weight: 600; }
/* #ifdef APP-ANDROID */
.mobile-confirm__title--notice { font-size: var(--mobile-confirm-title-size, 17px); }
.mobile-confirm__message--notice { font-size: var(--mobile-confirm-message-size, 15px); }
.mobile-confirm__button--soft.mobile-action {
  min-height: calc(48px - #{2 * ($button-padding + $button-border)});
  border-radius: 24px;
  border-color: transparent;
  background-color: var(--mobile-confirm-soft-fill, rgba(24,27,34,.10));
}
.mobile-confirm__cancel-label--notice { line-height: 1.4; font-weight: 600; color: var(--mobile-workspace-ink, #181b22); }
/* #endif */
/* #endif */
</style>
