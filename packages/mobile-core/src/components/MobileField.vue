<script setup lang="ts">
import { preventActionKey, activateButtonKey } from '../action-keyboard'
// #ifdef APP && VUE3-VAPOR
import MobileIcon from './MobileIcon.vue'
// #endif
import { computed, provide, useSlots, ref, watch } from "vue";
defineOptions({ options: { styleIsolation: "apply-shared" } });
import { mobileFieldContext } from "../field-context";
import { nativeFieldOf, useNativeFieldAttributes, type ElementTarget } from "../form-focus";

const props = withDefaults(
  defineProps<{
    field: string;
    label: string;
    inputLabel?: string;
    placeholder?: string;
    maxlength?: number;
    error?: string;
    hint?: string;
    showCount?: boolean;
    required?: boolean;
    disabled?: boolean;
    focus?: boolean;
    password?: boolean;
    allowPasswordReveal?: boolean;
    multiline?: boolean;
    plain?: boolean;
    adjustPosition?: boolean;
    readonly?: boolean;
    inputmode?: "text" | "numeric" | "decimal" | "tel" | "email";
    autocomplete?: string;
  }>(),
  { maxlength: 120, inputmode: "text", autocomplete: "off", adjustPosition: true },
);

const model = defineModel<string>({ default: "" });
const passwordVisible = ref(false);
watch(
  () => [props.password, props.disabled, model.value === ""],
  () => {
    passwordVisible.value = false;
  },
);
const emit = defineEmits<{ confirm: []; keyboard: [height: number] }>();
function reportKeyboard(event: { detail?: { height?: number } }) {
  const height = event.detail?.height;
  if (typeof height === 'number' && Number.isFinite(height)) emit('keyboard', Math.max(0, height));
}
const slots = useSlots();
const labelParts = computed(() => {
  const chars = [...props.label];
  return { prefix: chars.slice(0, -1).join(""), last: chars[chars.length - 1] };
});
const nativeId = computed(() => `${props.field}-input`);
const describedBy = computed(
  () =>
    [props.hint && `${props.field}-hint`, props.error && `${props.field}-error`]
      .filter(Boolean)
      .join(" ") || undefined,
);
const requirementId = computed(() => `${props.field}-required`);
provide(
  mobileFieldContext,
  computed(() => ({
    describedBy:
      [
        props.error && `${props.field}-error`,
        props.required && requirementId.value,
        props.hint && `${props.field}-hint`,
      ]
        .filter(Boolean)
        .join(" ") || undefined,
    invalid: Boolean(props.error),
  })),
);
const hasCount = computed(
  () => props.showCount && !props.readonly && props.maxlength >= 0,
);
const fieldFocused = ref(false);
const controlState = computed(() => ({
  "mobile-field__control--focused": fieldFocused.value && !props.error && !props.disabled && !props.plain,
  "mobile-field__control--error": Boolean(props.error),
  "mobile-field__control--disabled": props.disabled,
  "mobile-field__control--plain": props.plain,
}));
const labelFor = computed(() => {
  // #ifdef H5
  if (!props.readonly && !slots.default) return nativeId.value;
  // #endif
  return props.field;
});
const fieldRoot = ref<ElementTarget>();
const control = useNativeFieldAttributes(() => ({
  id: nativeId.value,
  name: props.field,
  "aria-label": props.inputLabel || props.label,
  "aria-invalid": props.error ? "true" : undefined,
  "aria-required": props.required ? "true" : undefined,
  "aria-describedby": describedBy.value,
  autocomplete: props.autocomplete,
  inputmode: props.inputmode,
}), computed(() => props.readonly || slots.default ? undefined : fieldRoot.value));

function focusField() {
  // #ifdef H5
  (nativeFieldOf(fieldRoot.value) ?? nativeFieldOf(control.value))?.focus();
  // #endif
}

const type = computed(() => {
  // Keep OTPs as text: numeric input is a keyboard hint, not a number value.
  // This preserves leading zeroes, maxlength and system one-time-code AutoFill.
  // #ifdef H5
  if (
    props.autocomplete === "one-time-code" ||
    ["numeric", "decimal"].includes(props.inputmode)
  )
    return "text";
  // #endif
  if (props.inputmode === "numeric") return "number";
  if (props.inputmode === "decimal") return "digit";
  return "text";
});
</script>

<template>
  <view ref="fieldRoot" class="mobile-field" :class="{ 'mobile-field--plain': plain }">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view class="mobile-field__label">
      <text class="mobile-field__label-text">{{ label }}</text>
      <text v-if="required" class="mobile-field__required" aria-hidden="true">*</text>
    </view>
    <!-- #endif -->
    <!-- #ifndef APP -->
    <label class="mobile-field__label" :for="labelFor" @click="focusField">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <text>{{ label }}</text><text v-if="required" class="mobile-field__required" aria-hidden="true">*</text>
      <!-- #endif -->
      <!-- #ifndef APP && VUE3-VAPOR -->
      <template v-if="required"
        >{{ labelParts.prefix
        }}<text class="mobile-field__label-tail"
          >{{ labelParts.last
          }}<text class="mobile-field__required" aria-hidden="true"
            >*</text
          ></text
        ></template
      >
      <template v-else>{{ label }}</template>
      <!-- #endif -->
    </label>
    <!-- #endif -->
    <text v-if="required && $slots.default" class="mobile-field__requirement" :id="requirementId" hidden
      >必填</text
    >
    <slot>
      <text
        v-if="readonly"
        class="mobile-field__control mobile-field__control--readonly"
        :id="field"
      >
        {{ model || "—" }}
      </text>
      <textarea
        v-else-if="multiline"
        ref="control"
        :id="field"
        v-model="model"
        class="mobile-field__control mobile-field__control--textarea"
        :class="controlState"
        :name="field"
        :aria-label="inputLabel || label"
        :aria-invalid="Boolean(error)"
        :aria-required="required"
        :aria-describedby="describedBy"
        :autocomplete="autocomplete"
        :placeholder="placeholder"
        placeholder-class="mobile-field__placeholder"
        :maxlength="maxlength"
        :disabled="disabled"
        :focus="focus"
        :adjust-position="adjustPosition"
        @focus="fieldFocused = true"
        @blur="fieldFocused = false"
        @keyboardheightchange="reportKeyboard"
      />
      <view
        v-else
        class="mobile-field__input-wrap"
        :class="{
          'mobile-field__input-wrap--secret': password && allowPasswordReveal,
          'mobile-field__input-wrap--suffix': Boolean(slots.suffix),
        }"
      >
        <input
          ref="control"
          :id="field"
          v-model="model"
          class="mobile-field__control"
          :class="[
            controlState,
            {
              'mobile-field__control--numeric': ['numeric', 'decimal'].includes(
                inputmode,
              ),
              'mobile-field__control--affordance': (password && allowPasswordReveal) || Boolean(slots.suffix),
            },
          ]"
          :name="field"
          :aria-label="inputLabel || label"
          :aria-invalid="Boolean(error)"
          :aria-required="required"
          :aria-describedby="describedBy"
          :inputmode="inputmode"
          :type="type"
          :password="password && !passwordVisible"
          :autocomplete="autocomplete"
          :placeholder="placeholder"
          placeholder-class="mobile-field__placeholder"
          :maxlength="maxlength"
          :disabled="disabled"
          :focus="focus"
          :adjust-position="adjustPosition"
          @focus="fieldFocused = true"
          @blur="fieldFocused = false"
          @keyboardheightchange="reportKeyboard"
          @confirm="$emit('confirm')"
        />
        <view v-if="slots.suffix && !password" class="mobile-field__suffix"
          ><slot name="suffix"
        /></view>
        <button
          v-if="password && allowPasswordReveal"
          class="mobile-action mobile-field__reveal"
          :disabled="disabled || undefined"
          :aria-label="passwordVisible ? '隐藏密码' : '显示密码'"
          :aria-pressed="passwordVisible"
          @click="passwordVisible = !passwordVisible"
         role="button" :tabindex="(disabled) ? -1 : 0" :aria-disabled="(disabled) || undefined" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">
          <!-- #ifdef APP && VUE3-VAPOR -->
          <MobileIcon name="eye" size="20px" color="#66738a" />
          <view v-if="!passwordVisible" class="mobile-field__eye-slash" />
          <!-- #endif -->
          <!-- #ifndef APP -->
          <wd-icon
            :name="passwordVisible ? 'eye' : 'eye-invisible'"
            size="22px"
            aria-hidden="true"
          />
          <!-- #endif -->
        </button>
      </view>
    </slot>
    <text
      v-if="error"
      :id="`${field}-error`"
      class="mobile-field__error"
      role="alert"
      >{{ error }}</text
    >
    <view v-if="hint || hasCount" class="mobile-field__details">
      <text v-if="hint" :id="`${field}-hint`" class="mobile-field__hint">{{
        hint
      }}</text>
      <text v-if="hasCount" class="mobile-field__count"
        >{{ model.length }}/{{ maxlength }}</text
      >
    </view>
  </view>
</template>

<style lang="scss">
@use "../styles/form";

/* #ifndef APP */
.mobile-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 7px;
  min-width: 0;
}
.mobile-field__input-wrap {
  position: relative;
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
}
.mobile-field__input-wrap--secret .mobile-field__control,
.mobile-field__input-wrap--suffix .mobile-field__control {
  padding-inline-end: 56px;
}
.mobile-field__suffix {
  position: absolute;
  inset-inline-end: 2px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  min-height: 44px;
}
.mobile-field__reveal {
  position: absolute;
  inset-inline-end: 4px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  min-height: 48px;
  padding: 0;
  line-height: 1;
  color: var(--mobile-workspace-muted, #66738a);
  background: transparent;
}
.mobile-field__reveal:focus-visible {
  outline: 2px solid var(--tms-primary, var(--lake, #0f6b5b));
  outline-offset: -4px;
  border-radius: 10px;
}

.mobile-field__label {
  display: block;
  color: var(--tms-text-strong, var(--smis-text-strong, #172033));
  font-size: var(--mobile-type-label, max(26rpx, 14px, 0.875rem));
  line-height: 1.4;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.mobile-field__label-tail {
  display: inline-block;
  white-space: nowrap;
  font: inherit;
  color: inherit;
  vertical-align: top;
  overflow: visible;
}
.mobile-field__required {
  margin-inline-start: 4px;
}

.mobile-field__required,
.mobile-field__error {
  color: var(--tms-red-strong, var(--smis-red-strong, #b42318));
}
.mobile-field__error {
  font-size: var(--mobile-type-label, max(24rpx, 13px, 0.8125rem));
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.mobile-field__details {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 12px;
  min-width: 0;
  color: var(
    --mobile-workspace-muted,
    var(--tms-muted, var(--smis-text-muted, #66738a))
  );
  font-size: var(--mobile-type-caption, max(22rpx, 12px, 0.75rem));
  line-height: 1.45;
}
.mobile-field__hint {
  min-width: 0;
  overflow-wrap: anywhere;
}
.mobile-field__count {
  margin-inline-start: auto;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.mobile-field__control {
  @include form.control;
  height: max(
    var(--tms-control-height, var(--smis-control-height, 44px)),
    calc(1.4em + 12px)
  );
}

.mobile-field__control--textarea {
  display: block;
  height: auto;
  min-height: 80px;
  padding-block: 10px;
}

.mobile-field__control--readonly {
  display: flex;
  align-items: center;
  height: auto;
  padding-block: 8px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.mobile-field__control--numeric {
  font-variant-numeric: tabular-nums;
}
.mobile-field__control--error {
  @include form.error-border;
}
.mobile-field__control:focus-within {
  @include form.focus;
}
// Composite editors own their surface and focus ring. Keep this styling in the
// field itself so WeChat component isolation cannot bring back a second frame.
.mobile-field--plain { gap: 6px; }
.mobile-field--plain .mobile-field__control,
.mobile-field--plain .mobile-field__control:focus-within {
  border: 0;
  border-radius: 0;
  outline: none;
  box-shadow: none;
  background: transparent;
  padding: 4px 0;
}
.mobile-field--plain .mobile-field__control--textarea {
  min-height: var(--mobile-field-textarea-height, 84px);
  height: var(--mobile-field-textarea-height, 84px);
  padding-block: 0;
}
.mobile-field__control--disabled {
  opacity: 0.6;
}
.mobile-field__placeholder {
  color: var(--tms-muted, var(--smis-muted, #66738a));
}

/* #ifdef H5 */
// Uni places the real DOM input inside its component wrapper. Tab scrolls the DOM input into view.
.mobile-field__control :deep(.uni-input-input),
.mobile-field__control :deep(.uni-textarea-textarea) {
  scroll-margin-block-end: var(--mobile-field-scroll-clearance, 100px);
}
/* #endif */
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-field { display: flex; flex-direction: column; margin-bottom: 12px; }
.mobile-field__label { display: flex; flex-direction: row; align-items: center; margin-bottom: 6px; }
.mobile-field__label-text { color: var(--mobile-workspace-ink, #172033); font-size: var(--mobile-type-label, 14px); font-weight: 700; }
.mobile-field__requirement { display: none; }
.mobile-field__control {
  width: 100%;
  height: var(--tms-control-height, 44px);
  min-height: var(--tms-control-height, 44px);
  padding: 8px 12px;
  font-size: var(--mobile-type-input, 16px);
  border-width: 1px;
  border-style: solid;
  border-color: var(--mobile-field-line, #d4d4da);
  border-radius: 10px;
  color: var(--mobile-workspace-ink, #172033);
  background-color: var(--mobile-field-background, #f5f5f7);
}
.mobile-field__control--textarea { height: 100px; }
.mobile-field__control--readonly { height: auto; }
.mobile-field__control--disabled { opacity: 0.6; }
.mobile-field__control--focused { border-color: var(--mobile-workspace-accent, var(--tms-primary, #126a5b)); }
.mobile-field__control--error { border-color: var(--mobile-field-error, #e5484d); }
.mobile-field__placeholder, .mobile-field__hint, .mobile-field__count { color: var(--mobile-workspace-muted, #66738a); }
.mobile-field__required { margin-left: 4px; color: var(--mobile-field-error, #c52228); font-size: var(--mobile-type-label, 14px); }
.mobile-field__error { margin-top: 4px; color: var(--mobile-field-error, #c52228); font-size: var(--mobile-type-label, 13px); }
.mobile-field__details { flex-direction: row; justify-content: space-between; margin-top: 4px; }
.mobile-field__hint, .mobile-field__count { font-size: var(--mobile-type-caption, 12px); }
.mobile-field__input-wrap { position: relative; align-self: stretch; width: 100%; min-width: 0; }
.mobile-field__control--affordance { padding-right: 48px; }
.mobile-field__suffix, .mobile-field__reveal {
  position: absolute;
  right: 0;
  top: 0;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border-width: 0;
  background-color: transparent;
}
.mobile-field__eye-slash { position: absolute; width: 18px; height: 1px; background-color: #66738a; transform: rotate(45deg); }
.mobile-field__control--plain {
  border-width: 0;
  border-radius: 0;
  background-color: transparent;
  padding-left: 0;
  padding-right: 0;
}
/* #endif */
</style>
