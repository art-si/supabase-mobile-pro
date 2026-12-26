<script setup lang="ts">
import { computed } from 'vue'
import { activateActionKey, preventActionKey } from '../action-keyboard'
import MobileIcon from './MobileIcon.vue'
// #ifdef APP && VUE3-VAPOR
import { inject, provide } from 'vue'
import MobileGlassRim from './MobileGlassRim.vue'
import { useNativeGlassPress } from '../native-glass-press'
import { pressShadow } from '../glass-button-motion'
import { systemInsetsKey } from '../system-insets'
// #endif
import { useWechatGlassPress } from '../wechat-glass-press'
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = withDefaults(defineProps<{
  disabled?: boolean
  variant?: 'plain' | 'link' | 'icon' | 'card' | 'row' | 'auth'
  tone?: 'danger' | 'primary'
  leadingIcon?: string
  iconSize?: number | string
  iconTone?: 'accent' | 'muted'
  label?: string
  compactLabel?: boolean
  glassMaterial?: 'clear' | 'tinted'
  glassTint?: number
  glassPull?: boolean
  wrap?: boolean
  block?: boolean
  ariaLabel?: string
  ariaPressed?: boolean
  ariaExpanded?: boolean
  ariaControls?: string
  ariaCurrent?: 'page' | 'step' | 'location' | 'date' | 'time' | 'true' | 'false'
  ariaDescribedby?: string
  ariaBusy?: boolean
  loading?: boolean
  /** In H5 Vapor, use the existing UniButton keyboard activation instead of a second handler. */
  nativeButtonKeys?: boolean
  // #ifdef APP && VUE3-VAPOR
  /** A parent that paints the complete press response can own the hover class. */
  nativeHoverClass?: string
  /** A circular header action has its own edge, unlike grouped map buttons. */
  nativeRoundIcon?: boolean
  // #endif
}>(), { glassPull: undefined, wrap: undefined, ariaPressed: undefined, ariaExpanded: undefined, ariaBusy: undefined })
const emit = defineEmits<{ click: [] }>()

// #ifdef APP && VUE3-VAPOR

const lens = computed(() => glass.value && !props.disabled && !props.loading && !props.ariaBusy &&
  (props.tone === 'primary' || !!props.glassMaterial))
const tinted = computed(() => props.tone === 'primary' || props.glassMaterial === 'tinted')
const { pressStyle, gleam, startPress, movePress, endPress, cancelPress } = useNativeGlassPress(
  () => lens.value, () => props.glassPull !== false, () => tinted.value)
// The default clear GlassButton has a frosted body beneath its moving
// reflection. An explicit tint, variant or tone owns its own material.
const palette = inject(systemInsetsKey, null)
const neutralClear = computed(() => lens.value && props.glassMaterial === 'clear' &&
  props.glassTint == null && !props.tone && (!props.variant || props.variant === 'plain'))
const roundIcon = computed(() => lens.value && props.nativeRoundIcon && props.variant === 'icon' &&
  !props.block && !props.tone && props.glassMaterial === 'clear' && props.glassTint == null &&
  palette?.value['--mobile-glass-track'] !== '#34353b')
const lightFrost = computed(() => neutralClear.value && palette?.value['--mobile-glass-track'] !== '#34353b')
const clearBlock = computed(() => neutralClear.value && props.block)
// A scoped border can override the component's border-width rule. Keep
// horizontal content insets, but let the inner rim own the vertical edge.
const actionStyle = computed(() => clearBlock.value || lightFrost.value ? {
  ...(clearBlock.value ? { borderTopWidth: '0px', borderBottomWidth: '0px', borderColor: 'transparent' } : {}),
  // Like web-glass's light clearButton, keep the ink's accent out of the
  // glass. A consumer's .secondary fill would otherwise tint the entire lens.
  ...(lightFrost.value ? { backgroundColor: '#ffffff' } : {}),
  ...pressStyle.value
} : roundIcon.value ? {
  borderWidth: '0px', borderColor: 'transparent',
  backgroundColor: palette?.value['--mobile-workspace-canvas'] || '#f2f3f6',
  boxShadow: pressShadow(Number.parseFloat(palette?.value['--mobile-header-accessory-size'] || '44') || 44, 0),
  ...pressStyle.value
} : pressStyle.value)
const singleRowCard = computed(() => props.variant === 'card' && props.wrap === false)
if (props.variant === 'card') provide('mobile-single-row-card', singleRowCard)
// #endif

// #ifndef APP && VUE3-VAPOR
const mini = useWechatGlassPress('.mobile-action',
  () => glass.value && !props.disabled && !props.loading && !props.ariaBusy && (props.tone === 'primary' || !!props.glassMaterial),
  () => props.glassPull !== false, () => props.tone === 'primary' || props.glassMaterial === 'tinted')
// #endif

function activate() {
  // Ignore repeated touch and keyboard activation while preserving the trigger's focus.
  if (!props.disabled && !props.loading) emit('click')
}

// #ifndef APP && VUE3-VAPOR
let uniOwnsActionKeys = false
// #ifdef H5 && VUE3-VAPOR
uniOwnsActionKeys = true
// #endif
const delegateButtonKeys = computed(() => uniOwnsActionKeys && props.nativeButtonKeys)
const buttonKeydown = computed(() => delegateButtonKeys.value ? undefined : preventActionKey)
const buttonKeyup = computed(() => delegateButtonKeys.value ? undefined :
  (event: KeyboardEvent) => activateActionKey(event, activate))
// #endif
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view
    class="mobile-action"
    :class="{ 'mobile-action--auth': variant === 'auth', 'mobile-action--auth-secondary': variant === 'auth' && tone !== 'primary', 'mobile-action--link': variant === 'link', 'mobile-action--danger': tone === 'danger', 'mobile-action--primary': tone === 'primary' && variant !== 'auth', 'mobile-action--auth-filled': tone === 'primary' && variant === 'auth', 'mobile-action--icon': variant === 'icon', 'mobile-action--card': variant === 'card', 'mobile-action--row': variant === 'row', 'mobile-action--block': block, 'mobile-action--lens': lens && variant !== 'icon' && (variant !== 'link' || !!glassMaterial), 'mobile-action--frost': lens && glassMaterial === 'clear' && variant !== 'icon', 'mobile-action--capsule': block && (tone === 'primary' || glassMaterial === 'clear') && glass, 'mobile-action--clear': block && glassMaterial === 'clear', 'mobile-action--nowrap': wrap === false, 'mobile-action--disabled': disabled, 'mobile-action--busy': loading || ariaBusy, 'mobile-action--icon-label': leadingIcon && label }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :aria-disabled="!!disabled || !!loading"
    :aria-label="ariaLabel"
    :aria-pressed="ariaPressed"
    :aria-expanded="ariaExpanded"
    :aria-controls="ariaControls"
    :aria-current="ariaCurrent"
    :aria-describedby="ariaDescribedby"
    :aria-busy="loading || ariaBusy"
    :hover-class="loading || disabled || lens ? 'none' : (nativeHoverClass ?? 'mobile-action--pressed')"
    :style="actionStyle"
    @touchstart="startPress" @touchmove="movePress" @touchend="endPress" @touchcancel="cancelPress"
    @click="activate"
    @keydown="preventActionKey"
    @keyup="activateActionKey($event, activate)"
  >
    <MobileGlassRim v-if="lens" action :gleam="gleam" :field="glassMaterial === 'clear'" :tinted="tinted" :round-icon="roundIcon" :frost="lightFrost" />
    <loading v-if="loading" />
    <view v-if="leadingIcon && label" class="mobile-action__icon-label">
      <MobileIcon :name="leadingIcon" :size="iconSize" :tone="iconTone" />
      <text class="mobile-action__icon-label-text" :class="{ 'mobile-action__icon-label-text--compact': compactLabel }">{{ label }}</text>
    </view>
    <slot v-else />
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <button
    :data-material="glassMaterial"
    :data-tint="glassTint"
    :data-pull="glassPull === false ? 'off' : undefined"
    class="mobile-action"
    :class="{ 'mobile-action--auth': variant === 'auth', 'mobile-action--auth-secondary': variant === 'auth' && tone !== 'primary', 'mobile-action--link': variant === 'link', 'mobile-action--danger': tone === 'danger', 'mobile-action--primary': tone === 'primary', 'mobile-action--icon': variant === 'icon', 'mobile-action--card': variant === 'card', 'mobile-action--row': variant === 'row', 'mobile-action--block': block, 'mobile-action--capsule': block && (tone === 'primary' || glassMaterial === 'clear') && glass, 'mobile-action--clear': block && glassMaterial === 'clear', 'mobile-action--nowrap': wrap === false, 'mobile-action--disabled': disabled, 'mobile-action--busy': loading || ariaBusy, 'mobile-action--icon-label': leadingIcon && label }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :disabled="disabled || undefined"
    :aria-disabled="!!disabled || !!loading"
    :aria-label="ariaLabel"
    :aria-pressed="ariaPressed"
    :aria-expanded="ariaExpanded"
    :aria-controls="ariaControls"
    :aria-current="ariaCurrent"
    :aria-describedby="ariaDescribedby"
    :aria-busy="loading || ariaBusy"
    :loading="loading || undefined"
    :hover-class="loading || disabled || mini.active ? 'none' : 'mobile-action--pressed'"
    :style="mini.style"
    @touchstart="mini.start" @touchmove="mini.move" @touchend="mini.end" @touchcancel="mini.cancel"
    @click="activate"
    @keydown="buttonKeydown"
    @keyup="buttonKeyup"
  >
    <view v-if="leadingIcon && label" class="mobile-action__icon-label">
      <MobileIcon :name="leadingIcon" :size="iconSize" :tone="iconTone" />
      <text class="mobile-action__icon-label-text" :class="{ 'mobile-action__icon-label-text--compact': compactLabel }">{{ label }}</text>
    </view>
    <slot v-else />
  </button>
  <!-- #endif -->
</template>

<style scoped lang="scss">
@use '../styles/workbench-auth.scss' as auth;

.mobile-action--icon-label { min-width: 44px; min-height: 44px; }
.mobile-action__icon-label {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  min-width: 0;
}
.mobile-action__icon-label-text {
  margin-left: var(--mobile-action-icon-gap, 6px);
  font-size: var(--mobile-type-label, 13px);
  line-height: 1.25;
}
.mobile-action__icon-label-text--compact { font-size: var(--mobile-type-caption, 12px); }
.mobile-action--primary {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  margin: 0;
  padding: 0 var(--mobile-space-3, 12px);
  font-size: var(--mobile-type-body, 16px);
  font-weight: 700;
  /* #ifdef APP && VUE3-VAPOR */
  // Keep a touch target when Vapor cannot resolve chained theme variables.
  min-height: 44px;
  border-radius: var(--mobile-action-primary-radius, 10px);
  background-color: var(--mobile-workspace-accent, #0f6b5b);
  /* #endif */
  /* #ifndef APP && VUE3-VAPOR */
  min-height: var(--mobile-workspace-action-height, 44px);
  border-radius: var(--mobile-action-primary-radius, 10px);
  background-color: var(--mobile-action-primary-fill, var(--mobile-workspace-accent, #0f6b5b));
  /* #endif */
  color: var(--mobile-action-primary-ink, var(--mobile-workspace-on-accent, #fff));
}
/* #ifdef MP-WEIXIN */
/* WeChat paints a grey box over disabled buttons. Keep native disabled
   semantics and the same surface and contrast while a request is pending. */
.mobile-action.mobile-action--disabled {
  background-color: transparent;
  opacity: .64;
}
.mobile-action.mobile-action--disabled.mobile-action--primary {
  background-color: var(--mobile-workspace-surface, #fff);
  color: var(--mobile-workspace-muted, #505057);
  opacity: .55;
}
.mobile-action.mobile-action--busy.mobile-action--disabled.mobile-action--primary {
  background-color: var(--mobile-action-primary-fill, var(--mobile-workspace-accent, #0f6b5b));
  color: var(--mobile-action-primary-ink, var(--mobile-workspace-on-accent, #fff));
  opacity: 1;
}
.mobile-action.mobile-action--disabled.mobile-action--busy { opacity: 1; }
/* #endif */
.mobile-action--danger {
  --mobile-action-link-color: var(--mobile-action-danger, var(--tms-red-strong, #b42331));
  color: var(--mobile-action-danger, var(--tms-red-strong, #b42331));
}
/* Own the control layout here: compound selectors combining parent and child
   scoped classes are not reliable across WeChat component boundaries. */
.mobile-action--card {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  box-sizing: border-box;
  width: 100%;
  /* #ifdef APP && VUE3-VAPOR */
  // Vapor adds padding outside the content minimum. Let the largest
  // child set the row height and use the page's resolved inset directly.
  min-height: 44px;
  padding: var(--mobile-workspace-card-padding, 16px);
  /* #endif */
  /* #ifndef APP && VUE3-VAPOR */
  gap: var(--mobile-space-1, 4px) var(--mobile-action-card-gap, 12px);
  padding: var(--mobile-action-card-inset, 16px);
  /* #endif */
  color: var(--mobile-workspace-ink, var(--tms-text, #182d27));
  text-align: left;
  white-space: normal;
}
.mobile-action--row {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  min-height: 48px;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 6px;
  /* #endif */
}
.mobile-action--nowrap { flex-wrap: nowrap; }
.mobile-action--block { width: 100%; min-width: 0; }
.mobile-action--clear {
  display:flex;
  flex-direction:row;
  justify-content:center;
  align-items:center;
  min-height:48px;
  box-sizing:border-box;
  border-radius:24px;
  color:var(--mobile-workspace-accent);
  font-size:var(--mobile-type-name,16px);
  font-weight:600;
  background-color:var(--mobile-workspace-accent-surface);
}
.mobile-action--capsule { min-height:48px; border-radius:24px; }
@include auth.actions();
/* #ifdef APP && VUE3-VAPOR */
// A single outer shadow is supported on Vapor. The translucent rim keeps
// the centre at the brand colour, including when the label uses dark ink.
.mobile-action--lens {
  box-sizing: border-box;
  // MobileGlassRim paints the edge inside the button. A flow border adds
  // two pixels to Vapor's minimum height and moves every following row.
  border-width: 0;
  box-shadow: 0 4px 8px rgba(0,0,0,.066);
}
.mobile-action--frost {
  background-color: var(--mobile-glass-panel-fill, var(--mobile-workspace-surface, #fff));
}
/* #endif */
</style>
