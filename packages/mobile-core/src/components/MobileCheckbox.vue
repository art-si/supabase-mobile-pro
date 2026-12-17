<script setup lang="ts">
import { activateButtonKey, preventActionKey } from '../action-keyboard'
// #ifdef APP && VUE3-VAPOR
import MobileIcon from './MobileIcon.vue'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = withDefaults(defineProps<{
  modelValue: boolean
  disabled?: boolean
  ariaLabel?: string
  ariaDescribedby?: string
  ariaInvalid?: boolean
  shape?: 'circle' | 'square'
  indicatorSize?: string
  iconSize?: string
  checkedColor?: string
  uncheckedColor?: string
}>(), { shape: 'circle', indicatorSize: '18px', ariaInvalid: undefined })
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

function toggle() {
  if (!props.disabled) emit('update:modelValue', !props.modelValue)
}
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view
    class="mobile-action mobile-checkbox"
    :class="{ 'mobile-action--disabled': disabled }"
    role="checkbox"
    :aria-label="ariaLabel"
    :aria-checked="modelValue"
    :aria-describedby="ariaDescribedby"
    :aria-invalid="ariaInvalid"
    :tabindex="disabled ? -1 : 0"
    :aria-disabled="disabled || undefined"
    :hover-class="disabled ? 'none' : 'mobile-action--pressed'"
    @click="toggle"
    @keydown="preventActionKey"
    @keyup="activateButtonKey"
  >
    <view
      class="mobile-checkbox__native-indicator"
      :class="{ 'mobile-checkbox__native-indicator--checked': modelValue, 'mobile-checkbox__native-indicator--square': shape === 'square' }"
      :style="{ width: indicatorSize, height: indicatorSize, backgroundColor: modelValue ? checkedColor : undefined, borderColor: modelValue ? checkedColor : uncheckedColor }"
      aria-hidden="true"
    >
      <MobileIcon v-if="modelValue" name="check" :size="iconSize || indicatorSize" color="#ffffff" />
    </view>
    <slot />
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <button
    class="mobile-action mobile-checkbox"
    role="checkbox"
    :aria-label="ariaLabel"
    :aria-checked="modelValue"
    :aria-describedby="ariaDescribedby"
    :aria-invalid="ariaInvalid"
    :disabled="disabled || undefined"
    :tabindex="disabled ? -1 : 0"
    :aria-disabled="disabled || undefined"
    hover-class="mobile-action--pressed"
    @click="toggle"
    @keydown="preventActionKey"
    @keyup="activateButtonKey"
  >
    <!-- #ifndef APP -->
    <view class="mobile-checkbox__indicator" :style="{ '--mobile-checkbox-size': indicatorSize }" aria-hidden="true">
      <wd-checkbox
        :model-value="modelValue"
        :type="shape"
        :readonly="true"
        :checked-color="checkedColor"
        :unchecked-color="uncheckedColor"
        :custom-style="`--wot-checkbox-icon-size:${iconSize || indicatorSize};pointer-events:none;`"
      />
    </view>
    <!-- #endif -->
    <slot />
  </button>
  <!-- #endif -->
</template>

<style scoped>
/* #ifndef APP */
.mobile-checkbox {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  align-self: flex-start;
  gap: var(--mobile-checkbox-gap, 10px);
  flex: 0 1 auto;
  min-width: 48px;
  min-height: var(--mobile-checkbox-min-height, 48px);
  padding: 0;
  background: transparent;
}
.mobile-checkbox__indicator {
  display: grid;
  place-items: center;
  width: var(--mobile-checkbox-size);
  height: var(--mobile-checkbox-size);
  flex: 0 0 var(--mobile-checkbox-size);
  pointer-events: none;
}
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.mobile-checkbox {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  align-self: flex-start;
  flex-shrink: 1;
  min-width: 48px;
  min-height: var(--mobile-checkbox-min-height, 48px);
  padding: 0;
  border-width: 0;
  background-color: transparent;
}
.mobile-checkbox__native-indicator {
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-right: var(--mobile-checkbox-gap, 10px);
  border-width: 1px;
  border-style: solid;
  border-color: #98a3b5;
  border-radius: 50px;
}
.mobile-checkbox__native-indicator--square { border-radius: 4px; }
.mobile-checkbox__native-indicator--checked {
  border-color: var(--mobile-workspace-accent, #4f46e5);
  background-color: var(--mobile-workspace-accent, #4f46e5);
}
/* #endif */
/* #ifdef MP-WEIXIN */
.mobile-checkbox.mobile-action[disabled] { background-color: transparent; }
/* #endif */
</style>
