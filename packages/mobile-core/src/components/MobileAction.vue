<script setup lang="ts">
import { activateActionKey, preventActionKey } from '../action-keyboard'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = withDefaults(defineProps<{
  disabled?: boolean
  variant?: 'plain' | 'link' | 'icon' | 'card' | 'row'
  wrap?: boolean
  block?: boolean
  ariaLabel?: string
  ariaPressed?: boolean
  ariaExpanded?: boolean
  ariaControls?: string
  ariaBusy?: boolean
  loading?: boolean
}>(), { wrap: undefined, ariaPressed: undefined, ariaExpanded: undefined, ariaBusy: undefined })
const emit = defineEmits<{ click: [] }>()

function activate() {
  if (!props.disabled) emit('click')
}
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view
    class="mobile-action"
    :class="{ 'mobile-action--link': variant === 'link', 'mobile-action--icon': variant === 'icon', 'mobile-action--card': variant === 'card', 'mobile-action--row': variant === 'row', 'mobile-action--block': block, 'mobile-action--nowrap': wrap === false, 'mobile-action--disabled': disabled }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :aria-disabled="!!disabled"
    :aria-label="ariaLabel"
    :aria-pressed="ariaPressed"
    :aria-expanded="ariaExpanded"
    :aria-controls="ariaControls"
    :aria-busy="loading || ariaBusy"
    hover-class="mobile-action--pressed"
    @click="activate"
    @keydown="preventActionKey"
    @keyup="activateActionKey($event, activate)"
  >
    <loading v-if="loading" />
    <slot />
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <button
    class="mobile-action"
    :class="{ 'mobile-action--link': variant === 'link', 'mobile-action--icon': variant === 'icon', 'mobile-action--card': variant === 'card', 'mobile-action--row': variant === 'row', 'mobile-action--block': block, 'mobile-action--nowrap': wrap === false, 'mobile-action--disabled': disabled }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :disabled="disabled || undefined"
    :aria-disabled="!!disabled"
    :aria-label="ariaLabel"
    :aria-pressed="ariaPressed"
    :aria-expanded="ariaExpanded"
    :aria-controls="ariaControls"
    :aria-busy="ariaBusy"
    :loading="loading || undefined"
    hover-class="mobile-action--pressed"
    @click="activate"
    @keydown="preventActionKey"
    @keyup="activateActionKey($event, activate)"
  >
    <slot />
  </button>
  <!-- #endif -->
</template>

<style scoped>
/* Own the control layout here: compound selectors combining parent and child
   scoped classes are not reliable across WeChat component boundaries. */
.mobile-action--card {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 4px var(--mobile-action-card-gap, 12px);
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
</style>
