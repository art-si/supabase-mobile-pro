<script setup lang="ts">
import { activateActionKey, preventActionKey } from '../action-keyboard'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = withDefaults(defineProps<{
  disabled?: boolean
  variant?: 'plain' | 'link' | 'icon'
  ariaLabel?: string
  ariaPressed?: boolean
  ariaExpanded?: boolean
  ariaControls?: string
  ariaBusy?: boolean
  loading?: boolean
}>(), { ariaPressed: undefined, ariaExpanded: undefined, ariaBusy: undefined })
const emit = defineEmits<{ click: [] }>()

function activate() {
  if (!props.disabled) emit('click')
}
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view
    class="mobile-action"
    :class="{ 'mobile-action--link': variant === 'link', 'mobile-action--icon': variant === 'icon', 'mobile-action--disabled': disabled }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :aria-disabled="disabled || undefined"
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
    :class="{ 'mobile-action--link': variant === 'link', 'mobile-action--icon': variant === 'icon', 'mobile-action--disabled': disabled }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :disabled="disabled || undefined"
    :aria-disabled="disabled || undefined"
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
