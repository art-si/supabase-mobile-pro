<script setup lang="ts">
import { activateActionKey, preventActionKey } from '../action-keyboard'
import MobileIcon from './MobileIcon.vue'
// #ifdef APP && VUE3-VAPOR
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()
// #endif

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
  ariaBusy?: boolean
  loading?: boolean
}>(), { glassPull: undefined, wrap: undefined, ariaPressed: undefined, ariaExpanded: undefined, ariaBusy: undefined })
const emit = defineEmits<{ click: [] }>()

function activate() {
  // Ignore repeated touch and keyboard activation while preserving the trigger's focus.
  if (!props.disabled && !props.loading) emit('click')
}
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view
    class="mobile-action"
    :class="{ 'mobile-action--auth': variant === 'auth', 'mobile-action--auth-secondary': variant === 'auth' && tone !== 'primary', 'mobile-action--link': variant === 'link', 'mobile-action--danger': tone === 'danger', 'mobile-action--primary': tone === 'primary' && variant !== 'auth', 'mobile-action--auth-filled': tone === 'primary' && variant === 'auth', 'mobile-action--icon': variant === 'icon', 'mobile-action--card': variant === 'card', 'mobile-action--row': variant === 'row', 'mobile-action--block': block, 'mobile-action--nowrap': wrap === false, 'mobile-action--disabled': disabled, 'mobile-action--busy': loading || ariaBusy, 'mobile-action--icon-label': leadingIcon && label }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :aria-disabled="!!disabled || !!loading"
    :aria-label="ariaLabel"
    :aria-pressed="ariaPressed"
    :aria-expanded="ariaExpanded"
    :aria-controls="ariaControls"
    :aria-busy="loading || ariaBusy"
    :hover-class="loading || disabled ? 'none' : glass && (tone === 'primary' || variant === 'icon') ? 'mobile-action--glass-pressed' : 'mobile-action--pressed'"
    @click="activate"
    @keydown="preventActionKey"
    @keyup="activateActionKey($event, activate)"
  >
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
    :class="{ 'mobile-action--auth': variant === 'auth', 'mobile-action--auth-secondary': variant === 'auth' && tone !== 'primary', 'mobile-action--link': variant === 'link', 'mobile-action--danger': tone === 'danger', 'mobile-action--primary': tone === 'primary', 'mobile-action--icon': variant === 'icon', 'mobile-action--card': variant === 'card', 'mobile-action--row': variant === 'row', 'mobile-action--block': block, 'mobile-action--nowrap': wrap === false, 'mobile-action--disabled': disabled, 'mobile-action--busy': loading || ariaBusy, 'mobile-action--icon-label': leadingIcon && label }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :disabled="disabled || undefined"
    :aria-disabled="!!disabled || !!loading"
    :aria-label="ariaLabel"
    :aria-pressed="ariaPressed"
    :aria-expanded="ariaExpanded"
    :aria-controls="ariaControls"
    :aria-busy="loading || ariaBusy"
    :loading="loading || undefined"
    :hover-class="loading || disabled ? 'none' : 'mobile-action--pressed'"
    @click="activate"
    @keydown="preventActionKey"
    @keyup="activateActionKey($event, activate)"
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
  gap: var(--mobile-space-1, 4px) var(--mobile-action-card-gap, 12px);
  box-sizing: border-box;
  width: 100%;
  padding: var(--mobile-action-card-inset, 16px);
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
@include auth.actions();
/* #ifdef APP && VUE3-VAPOR */
.mobile-action--glass-pressed {
  transform: scale(.97);
  opacity: .88;
  transition-property: transform;
  transition-duration: 80ms;
}
/* #endif */
</style>
