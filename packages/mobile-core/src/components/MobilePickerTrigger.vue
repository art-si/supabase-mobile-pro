<script setup lang="ts">
import { computed, getCurrentInstance, inject } from 'vue'
import MobileIcon from './MobileIcon.vue'
// #ifdef APP-HARMONY
import MobileGlassRim from './MobileGlassRim.vue'
// #endif
import { activateActionKey, preventActionKey } from '../action-keyboard'
import { mobileFieldContext } from '../field-context'
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = defineProps<{
  value?: string
  placeholder?: string
  label: string
  inlineLabel?: boolean
  expanded: boolean
  disabled?: boolean
  invalid?: boolean
  compact?: boolean
  iconOnly?: boolean
  trailingAction?: boolean
  indicator?: 'schedule' | 'time'
  description?: string
  describedBy?: string
}>()
const emit = defineEmits<{ click: [] }>()
const context = inject(mobileFieldContext, undefined)
const valueId = `mobile-picker-value-${getCurrentInstance()?.uid}`
const valueDescription = computed(() => props.description || props.value)
const describedBy = computed(() => {
  const ids = [context?.value.describedBy, props.describedBy].filter(Boolean).join(' ').trim()
  if (!ids) return undefined
  return [...new Set([...ids.split(/\s+/), ...(valueDescription.value ? [valueId] : [])])].join(' ')
})
const isInvalid = computed(() => props.invalid || context?.value.invalid || undefined)

function activate() {
  if (!props.disabled) emit('click')
}
</script>

<template>
  <!-- #ifdef APP -->
  <view class="mobile-picker-trigger" :style="inlineLabel ? { minHeight: '52px', paddingLeft: '16px' } : undefined"
    :class="{ 'mobile-picker-trigger--frost': glass && !compact && !iconOnly && !disabled, 'mobile-picker-trigger--disabled': disabled, 'mobile-picker-trigger--compact': compact, 'mobile-picker-trigger--invalid': isInvalid, 'mobile-picker-trigger--icon-only': iconOnly, 'mobile-picker-trigger--trailing-action': trailingAction, 'mobile-picker-trigger--temporal': indicator }"
    role="button" :tabindex="disabled ? -1 : 0" :aria-disabled="disabled || undefined" :aria-label="label"
    :aria-description="valueDescription" aria-haspopup="dialog" :aria-expanded="expanded" :aria-invalid="isInvalid"
    :aria-describedby="describedBy" :hover-class="disabled ? 'none' : 'mobile-action--pressed'" @click="activate"
    @keydown="preventActionKey" @keyup="activateActionKey($event, activate)">
    <!-- #ifdef APP-HARMONY -->
    <MobileGlassRim v-if="glass && !compact && !iconOnly && !disabled" field />
    <!-- #endif -->
    <text v-if="inlineLabel" class="mobile-picker-trigger__label">{{ label }}</text>
    <text v-if="inlineLabel" class="mobile-picker-trigger__current">{{ value || placeholder }}</text>
    <text v-else-if="!iconOnly" class="mobile-picker-trigger__value"
      :class="{ 'mobile-picker-trigger__value--hint': (!glass && !value && !compact) || disabled, 'mobile-picker-trigger__value--frost': glass && !compact && !disabled, 'mobile-picker-trigger__value--compact': compact && !disabled }">{{ value || placeholder }}</text>
    <view v-if="inlineLabel && !trailingAction" class="mobile-picker-trigger__arrows" aria-hidden="true">
      <MobileIcon name="chevron-up" size="10px" tone="muted" />
      <MobileIcon name="chevron-down" size="10px" tone="muted" />
    </view>
    <view v-else-if="!trailingAction" class="mobile-picker-trigger__caret" :class="{ 'mobile-picker-trigger__indicator': indicator }" aria-hidden="true">
      <MobileIcon :name="indicator || 'chevron'" :size="indicator ? '18px' : '12px'" :tone="!disabled && (indicator || compact) ? 'accent' : 'muted'" />
    </view>
    <text v-if="describedBy && valueDescription" :id="valueId" class="mobile-picker-trigger__description">{{ valueDescription }}</text>
  </view>
  <!-- #endif -->
  <!-- #ifndef APP -->
  <button
    class="mobile-action mobile-picker-trigger"
    :style="inlineLabel ? { minHeight: '52px', paddingLeft: '16px' } : undefined"
    :class="{
      'mobile-picker-trigger--disabled': disabled,
      'mobile-picker-trigger--frost': glass && !compact && !iconOnly && !disabled,
      'mobile-picker-trigger--placeholder': !value && !compact,
      'mobile-picker-trigger--invalid': isInvalid,
      'mobile-picker-trigger--compact': compact,
      'mobile-picker-trigger--icon-only': iconOnly,
      'mobile-picker-trigger--trailing-action': trailingAction,
      'mobile-picker-trigger--temporal': indicator
    }"
    :disabled="disabled"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :aria-disabled="disabled || undefined"
    :aria-label="label"
    :aria-description="valueDescription"
    aria-haspopup="dialog"
    :aria-expanded="expanded"
    :aria-invalid="isInvalid"
    :aria-describedby="describedBy"
    :hover-class="disabled ? 'none' : 'mobile-action--pressed'"
    @click="activate"
    @keydown="preventActionKey"
    @keyup="activateActionKey($event, activate)"
  >
    <text v-if="inlineLabel" class="mobile-picker-trigger__label">{{ label }}</text>
    <text v-if="!iconOnly" :class="inlineLabel ? 'mobile-picker-trigger__current' : 'mobile-picker-trigger__value'">{{ value || placeholder }}</text>
    <text v-if="describedBy && valueDescription" :id="valueId" hidden>{{ valueDescription }}</text>
    <view v-if="inlineLabel && !trailingAction" class="mobile-picker-trigger__arrows" aria-hidden="true">
      <MobileIcon name="chevron-up" size="10px" tone="muted" />
      <MobileIcon name="chevron-down" size="10px" tone="muted" />
    </view>
    <view v-else-if="!trailingAction" class="mobile-picker-trigger__chevron" :class="{ 'mobile-picker-trigger__indicator': indicator }" aria-hidden="true">
      <MobileIcon :name="indicator || 'chevron'" :size="indicator ? '18px' : '12px'" />
    </view>
  </button>
  <!-- #endif -->
</template>

<style scoped lang="scss">
@use '../styles/form';

/* #ifndef APP */
.mobile-picker-trigger { @include form.select-trigger; }
/* #ifdef MP-WEIXIN */
.mobile-picker-trigger--frost {
  @include form.weixin-glass-frame();
  padding-left: var(--mobile-space-5, 20px);
}
/* #endif */
.mobile-picker-trigger--invalid { @include form.error-border; }
.mobile-picker-trigger--placeholder { color: var(--tms-muted, var(--smis-muted, #66738a)); }
.mobile-picker-trigger--compact {
  padding-inline: 10px;
  border-color: transparent;
  background: var(--tms-primary-soft, var(--smis-primary-soft, #e8f5f0));
  color: var(--tms-primary, var(--smis-primary, #0f766e));
  font-size: var(--mobile-type-label, max(24rpx, 13px));
  font-weight: 650;
}
.mobile-picker-trigger__value {
  min-width: 0;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.mobile-picker-trigger__chevron {
  @include form.select-chevron;
  display: grid;
  place-items: center;
}
.mobile-picker-trigger--icon-only { display: grid; place-items: center; width: 48px; min-width: 48px; min-height: 48px; padding: 0; background: transparent; border-color: transparent; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-picker-trigger {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  min-height: calc(var(--tms-control-height, 48px) - 2px);
  padding: 0 12px;
  border: 1px solid #d4d4da;
  border-radius: var(--tms-control-radius, 10px);
  border-color: var(--mobile-field-line, #d4d4da);
  background-color: var(--mobile-field-background, #f5f5f7);
}
.mobile-picker-trigger--compact { min-height: var(--tms-control-height, 48px); border-width: 0; background-color: var(--tms-primary-soft, #e6f4f1); }
.mobile-picker-trigger--icon-only { width: 48px; min-height: 48px; justify-content: center; padding: 0; background-color: transparent; border-width: 0; }
.mobile-picker-trigger--frost {
  min-height:48px;
  padding-left:20px;
  padding-right:16px;
  border-radius:24px;
  background-color:var(--mobile-workspace-surface, #fff);
  border-color:var(--mobile-workspace-line, #d4d4da);
  box-shadow:0 3px 9px rgba(20,24,36,.09);
}
.mobile-picker-trigger--invalid { border-color: var(--mobile-field-error, #c52228); }
.mobile-picker-trigger__value { flex-shrink: 1; color: var(--mobile-workspace-ink, #172033); font-size: var(--mobile-type-body, 16px); line-height: 1.45; }
.mobile-picker-trigger__value--frost { font-size:var(--mobile-type-action,15px); font-weight:500; }
.mobile-picker-trigger__value--hint { color: var(--mobile-workspace-muted, #566174); }
.mobile-picker-trigger__value--compact { color: var(--mobile-workspace-accent, #0f766e); font-size: var(--mobile-type-label, 13px); font-weight: 650; }
.mobile-picker-trigger__caret { flex-shrink: 0; margin-left: 8px; transform: rotate(90deg); }
.mobile-picker-trigger__description { position: absolute; width: 1px; height: 1px; opacity: 0; }
/* #endif */
.mobile-picker-trigger--trailing-action {
  min-height: var(--mobile-touch-min, 44px);
  padding-right: var(--mobile-touch-min, 44px);
}
.mobile-picker-trigger__indicator { transform: none; color: var(--mobile-workspace-accent); }
.mobile-picker-trigger__label, .mobile-picker-trigger__current {
  min-width: 0;
  font-size: var(--mobile-type-body, 16px);
  font-weight: 500;
  line-height: 1.45;
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}
.mobile-picker-trigger__label {
  flex: 1;
  color: var(--mobile-workspace-ink, #172033);
  /* #ifdef APP */
  margin-right: 8px;
  /* #endif */
}
.mobile-picker-trigger__current {
  /* #ifndef APP */
  max-width: 60%;
  /* #endif */
  /* #ifdef APP */
  width: 60%;
  flex-shrink: 1;
  /* #endif */
  text-align: right;
  color: var(--mobile-workspace-muted, #566174);
}
.mobile-picker-trigger__arrows {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  height: 17px;
  justify-content: center;
  color: var(--mobile-workspace-muted, #566174);
  /* #ifdef H5 */
  -webkit-text-stroke: .5px currentColor;
  /* #endif */
  /* #ifdef APP */
  margin-left: 8px;
  /* #endif */
}
/* The date/time glyph and the clear button share one trailing slot. */
/* #ifndef APP */
.mobile-picker-trigger--temporal .mobile-picker-trigger__value {
  white-space: nowrap;
  overflow-wrap: normal;
  word-break: keep-all;
}
/* #endif */
// Native H5/Uni button defaults can otherwise paint a disabled picker pale gray in dark mode.
.mobile-picker-trigger.mobile-picker-trigger--disabled {
  opacity: 1;
  color: var(--mobile-workspace-muted, var(--tms-muted, #66738a));
  background: var(--mobile-field-disabled-background, var(--mobile-workspace-canvas, var(--mobile-field-background, #f2f3f6)));
  border-color: var(--mobile-field-line, var(--mobile-workspace-line, transparent));
  box-shadow: none;
}
.mobile-picker-trigger--disabled.mobile-picker-trigger--icon-only { background: transparent; border-color: transparent; }
/* #ifndef APP */
.mobile-picker-trigger--disabled .mobile-picker-trigger__value,
.mobile-picker-trigger--disabled .mobile-picker-trigger__indicator { color: var(--mobile-workspace-muted, var(--tms-muted, #66738a)); }
/* #endif */
</style>
