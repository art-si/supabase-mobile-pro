<script setup lang="ts">
// #ifdef APP-HARMONY
import MobileGlassRim from './MobileGlassRim.vue'
// #endif
// #ifdef H5
import { nextTick } from 'vue'
import { useEditingViewport } from '../visible-viewport'
// #endif
import MobileAction from './MobileAction.vue'
import { preventActionKey, activateButtonKey } from '../action-keyboard'
import MobileIcon from './MobileIcon.vue'
import { useControlGlass } from '../display-settings'
const glass = useControlGlass()
// #ifdef APP && VUE3-VAPOR
import { systemInsetsKey, useSystemInsets } from '../system-insets'
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
// #endif
import { computed, inject, onScopeDispose, provide, useSlots, ref, watch } from "vue";
defineOptions({ options: { styleIsolation: "apply-shared" } });
import { mobileFieldContext, mobileFieldFocusReporter } from "../field-context";
import { nativeFieldOf, syncNativeField, useNativeFieldAttributes, type ElementTarget } from "../form-focus";

const props = withDefaults(
  defineProps<{
    field: string;
    label: string;
    inputLabel?: string;
    clearable?: boolean;
    /** Opt into a separate clear-button lens on Harmony. H5 already paints the lens. */
    glassClearPlate?: boolean;
    placeholder?: string;
    maxlength?: number;
    error?: string;
    hint?: string;
    showCount?: boolean;
    required?: boolean;
    showLabel?: boolean;
    showRequiredMark?: boolean;
    surface?: boolean;
    noBottomSpace?: boolean;
    disabled?: boolean;
    focus?: boolean;
    password?: boolean;
    allowPasswordReveal?: boolean;
    multiline?: boolean;
    multilineMinHeight?: number;
    multilineRows?: number;
    plain?: boolean;
    adjustPosition?: boolean;
    /** @deprecated Text focus uses the caret; kept for existing callers. */
    insetFocusRing?: boolean;
    readonly?: boolean;
    inputmode?: "text" | "numeric" | "decimal" | "tel" | "email";
    autocomplete?: string;
  }>(),
  { clearable: undefined, maxlength: 120, inputmode: "text", autocomplete: "off", adjustPosition: true, showLabel: true, showRequiredMark: true },
);

const model = defineModel<string>({ default: "" });
const passwordVisible = ref(false);
// Editing a revealed password must not hide it again on every keystroke.
watch([() => props.password, () => props.disabled, () => props.allowPasswordReveal], () => {
  passwordVisible.value = false;
});
watch(() => model.value === "", empty => {
  if (empty) passwordVisible.value = false;
});
const emit = defineEmits<{ confirm: []; clear: []; keyboard: [height: number]; linechange: [rows: number] }>();
function reportLines(event: { detail?: { lineCount?: number } }) {
  const count = event.detail?.lineCount;
  if (typeof count === 'number' && Number.isFinite(count) && count > 0) emit('linechange', count);
}
function reportKeyboard(event: { detail?: { height?: number } }) {
  const height = event.detail?.height;
  // #ifdef H5
  if (!props.adjustPosition) return // useEditingViewport owns the overlay measurement
  // #endif
  if (typeof height === 'number' && Number.isFinite(height)) emit('keyboard', Math.max(0, height));
}
// A solid authentication field is the fallback when glass controls are off.
const solidSurface = computed(() => !!props.surface && (!glass.value || !!props.plain))
const slots = useSlots();
// Keep clear opt-in for bare, custom and secret controls. A value of "0"
// is editable and must not disappear behind a truthiness check.
const offersClear = computed(() => !props.password && !props.readonly &&
  (props.clearable ?? (glass.value && !props.plain && !slots.suffix && props.autocomplete !== 'one-time-code')));
const canClear = computed(() => offersClear.value && !props.disabled && model.value != null && model.value !== '');
const inputVersion = ref(0);
function clearField() {
  if (!canClear.value) return;
  model.value = '';
  emit('clear');
  // #ifdef H5
  // Reset Uni's queued edit before refocusing so blur cannot replay a stale value.
  inputVersion.value++;
  void nextTick(() => nativeFieldOf(control.value)?.focus({ preventScroll: true }));
  // #endif
}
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
// #ifdef H5
useEditingViewport(() => fieldFocused.value && !props.adjustPosition, height => emit('keyboard', height))
// #endif
const reportFocus = inject(mobileFieldFocusReporter, undefined);
function setFieldFocused(focused: boolean, event?: { detail?: number | { value?: string } }) {
  // #ifdef H5
  if (focused) syncNativeField(fieldRoot.value ?? control.value, model.value);
  // Uni throttles input events. A tap on Submit can precede the last model update.
  const latest = typeof event?.detail === "object" ? event.detail?.value : undefined;
  if (!focused && typeof latest === "string" && latest !== model.value)
    model.value = latest;
  // #endif
  fieldFocused.value = focused;
  // #ifndef H5
  if (!focused && !props.adjustPosition) emit('keyboard', 0)
  // #endif
  reportFocus?.(focused);
}
onScopeDispose(() => {
  if (fieldFocused.value) reportFocus?.(false);
});
const glassFrame = computed(() => glass.value && !props.plain && !props.disabled)
const controlState = computed(() => ({
  "mobile-field__control--error": Boolean(props.error),
  "mobile-field__control--disabled": props.disabled,
  "mobile-field__control--plain": props.plain,
  "mobile-field__control--surface": solidSurface.value,
  "mobile-field__control--grouped-textarea": props.multiline && !props.plain,
}));
const inputState = computed(() => ({
  ...controlState.value,
  'mobile-field__control--numeric': ['numeric', 'decimal'].includes(props.inputmode),
  'mobile-field__control--dual': Boolean(slots.suffix && canClear.value),
  'mobile-field__control--affordance': (props.password && props.allowPasswordReveal) || Boolean(slots.suffix || canClear.value),
}));
const inputWrapState = computed(() => ({
  // #ifdef APP && VUE3-VAPOR || MP-WEIXIN
  'mobile-field__input-wrap--frost': glassFrame.value,
  // #endif
  'mobile-field__input-wrap--secret': props.password && props.allowPasswordReveal,
  'mobile-field__input-wrap--suffix': Boolean(slots.suffix || canClear.value),
  'mobile-field__input-wrap--clearable': offersClear.value,
  'mobile-field__input-wrap--dual': Boolean(slots.suffix && canClear.value),
  'mobile-field__input-wrap--surface': solidSurface.value,
  'mobile-field__input-wrap--error': Boolean(props.error),
}));
const inputTextStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const size = Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16');
  return {
    color: nativeInsets.value['--mobile-workspace-ink'] || '#172033',
    fontFamily: 'sans-serif',
    fontSize: `${size}px`,
    // #ifndef APP-HARMONY
    lineHeight: `${size * 1.4}px`,
    // #endif
  };
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return {};
  // #endif
});
const placeholderClass = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return undefined;
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return 'mobile-field__placeholder';
  // #endif
});
const placeholderStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const size = Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16');
  return `color:${nativeInsets.value['--mobile-workspace-muted'] || '#66738a'};font-size:${size}px;`;
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return undefined;
  // #endif
});
const textareaStyle = computed(() => {
  const explicit = props.multilineMinHeight !== undefined || props.multilineRows !== undefined;
  const minimum = props.multilineMinHeight ?? 100;
  const lines = Math.max(1, props.multilineRows ?? 3);
  let style: Record<string, string> = explicit ? {
    height: `max(${minimum}px, calc(${Math.round(lines * 140) / 100}em + 22px))`, minHeight: '0px'
  } : {};
  // #ifdef APP && VUE3-VAPOR
  if (!props.plain) {
    const inputSize = Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16');
    const height = `${Math.round(Math.max(minimum, lines * 1.4 * inputSize + 22) * 100) / 100}px`;
    style = { height: explicit ? height : `var(--mobile-field-grouped-textarea-height, ${height})`, minHeight: '0px' };
  } else {
    const windowHeight = Number.parseFloat(nativeInsets.value['--mobile-window-height'] || '0');
    const inputSize = Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16');
    const height = explicit ? Math.max(minimum, lines * 1.4 * inputSize + 22)
      : windowHeight > 0 ? Math.max(52, Math.min(84, windowHeight * 0.11)) : 84;
    style = { height: `${Math.round(height * 100) / 100}px`, minHeight: '0px' };
  }
  // #endif
  return style;
});
const textareaWrapState = computed(() => ({
  'mobile-field__textarea-wrap--framed': !props.plain,
  'mobile-field__input-wrap--surface': solidSurface.value,
  'mobile-field__input-wrap--error': Boolean(props.error),
  // #ifdef APP && VUE3-VAPOR || MP-WEIXIN
  'mobile-field__textarea-wrap--frost': glassFrame.value,
  // #endif
}))
const textareaWrapStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return props.plain ? { ...textareaStyle.value, overflow: 'hidden' } : textareaStyle.value;
  // #endif
  return undefined;
});
const textareaControlStyle = computed(() => {
  // #ifndef APP && VUE3-VAPOR
  return textareaStyle.value;
  // #endif
  return undefined;
});
const textareaPlaceholder = computed(() => {
  // Harmony Vapor's native placeholder collapses to one character per line.
  // Keep the native editor and draw its empty-state text within our field frame.
  // #ifdef APP-HARMONY && VUE3-VAPOR
  return '';
  // #endif
  return props.placeholder;
});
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
  placeholder: props.placeholder,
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

function togglePassword() {
  if (props.disabled) return;
  syncNativeField(fieldRoot.value ?? control.value, model.value);
  passwordVisible.value = !passwordVisible.value;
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
  // #ifdef APP-HARMONY && VUE3-VAPOR
  // Native inputmode="tel" alone still opens a full text keyboard.
  if (props.inputmode === "tel" && props.autocomplete === "tel") return "number";
  // #endif
  if (props.inputmode === "numeric") return "number";
  if (props.inputmode === "decimal") return "digit";
  return "text";
});
</script>

<template>
  <view ref="fieldRoot" class="mobile-field" :class="{ 'mobile-field--plain': plain, 'mobile-field--grouped': !plain, 'mobile-field--no-bottom-space': noBottomSpace }">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="showLabel" :id="`${field}-field-label`" class="mobile-field__label" :class="{ 'mobile-field__label--plain': plain }">
      <text class="mobile-field__label-text">{{ label }}</text>
      <text v-if="required && showRequiredMark" class="mobile-field__required" aria-hidden="true">*</text>
    </view>
    <!-- #endif -->
    <!-- #ifndef APP -->
    <label v-if="showLabel" class="mobile-field__label" :for="labelFor" @click="focusField">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <text>{{ label }}</text><text v-if="required" class="mobile-field__required" aria-hidden="true">*</text>
      <!-- #endif -->
      <!-- #ifndef APP && VUE3-VAPOR -->
      <template v-if="required"
        >{{ labelParts.prefix
        }}<text class="mobile-field__label-tail"
          >{{ labelParts.last
          }}<text v-if="showRequiredMark" class="mobile-field__required" aria-hidden="true"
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
        :class="{ 'mobile-field__control--detail': glassFrame }"
        :id="field"
      >
        {{ model || "—" }}
      </text>
      <view v-else-if="multiline" class="mobile-field__input-wrap mobile-field__textarea-wrap"
        :class="textareaWrapState"
        :style="textareaWrapStyle">
        <!-- #ifdef APP-HARMONY -->
        <MobileGlassRim v-if="glassFrame && !solidSurface" field area />
        <!-- #endif -->
      <textarea
        :key="inputVersion"
        ref="control"
        :id="field"
        v-model="model"
        class="mobile-field__control mobile-field__control--textarea"
        :class="[controlState, { 'mobile-field__control--affordance': canClear }]"
        :style="textareaControlStyle"
        :name="field"
        :aria-label="inputLabel || label"
        :aria-invalid="Boolean(error)"
        :aria-required="required"
        :aria-describedby="describedBy"
        :autocomplete="autocomplete"
        :placeholder="textareaPlaceholder"
        :placeholder-class="placeholderClass"
        :placeholder-style="placeholderStyle"
        @linechange="reportLines"
        :maxlength="maxlength"
        :disabled="disabled"
        :focus="focus"
        :adjust-position="adjustPosition"
        @focus="setFieldFocused(true)"
        @blur="setFieldFocused(false, $event)"
        @keyboardheightchange="reportKeyboard"
      />
        <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
        <text v-if="!model && placeholder" class="mobile-field__textarea-placeholder"
          :class="{ 'mobile-field__textarea-placeholder--plain': plain }"
          :style="placeholderStyle" aria-hidden="true">{{ placeholder }}</text>
        <!-- #endif -->
        <MobileAction v-if="canClear" variant="icon" class="mobile-field__clear mobile-field__clear--multiline"
          :aria-label="'清除' + label" @click="clearField">
          <!-- #ifdef APP-HARMONY -->
          <view v-if="glassClearPlate && glass" class="mobile-field__clear-plate" aria-hidden="true">
            <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
          </view>
          <MobileIcon v-else name="close" size="16px" tone="muted" aria-hidden="true" />
          <!-- #endif -->
          <!-- #ifndef APP-HARMONY -->
          <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
          <!-- #endif -->
        </MobileAction>
      </view>
      <view
        v-else
        class="mobile-field__input-wrap mobile-field__input-wrap--single"
        :class="inputWrapState"
      >
        <!-- #ifdef APP-HARMONY -->
        <MobileGlassRim v-if="glassFrame && !solidSurface" field />
        <!-- #endif -->
        <!-- #ifdef H5 -->
        <view v-if="slots.leading" class="mobile-field__leading" aria-hidden="true"><slot name="leading" /></view>
        <!-- #endif -->
        <input
          :key="inputVersion"
          ref="control"
          :id="field"
          v-model="model"
          class="mobile-field__control mobile-field__control--single"
          :class="inputState"
          :style="inputTextStyle"
          :name="field"
          :aria-label="inputLabel || label"
          :aria-invalid="Boolean(error)"
          :aria-required="required"
          :aria-describedby="describedBy"
          :inputmode="inputmode"
          :type="type"
          :password="password && !passwordVisible"
          :autocomplete="autocomplete"
          :placeholder="model != null && model !== '' ? '' : placeholder"
          :placeholder-class="placeholderClass"
          :placeholder-style="placeholderStyle"
          :maxlength="maxlength"
          :disabled="disabled"
          :focus="focus"
          :adjust-position="adjustPosition"
          @focus="setFieldFocused(true)"
          @blur="setFieldFocused(false, $event)"
          @keyboardheightchange="reportKeyboard"
          @confirm="$emit('confirm')"
        />
        <MobileAction v-if="canClear" variant="icon"
          class="mobile-field__suffix mobile-field__clear" :class="{ 'mobile-field__clear--dual': !!slots.suffix }"
          :aria-label="'清除' + label" @click="clearField">
          <!-- #ifdef APP-HARMONY -->
          <view v-if="glassClearPlate && glass" class="mobile-field__clear-plate" aria-hidden="true">
            <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
          </view>
          <MobileIcon v-else name="close" size="16px" tone="muted" aria-hidden="true" />
          <!-- #endif -->
          <!-- #ifndef APP-HARMONY -->
          <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
          <!-- #endif -->
        </MobileAction>
        <view v-if="slots.suffix && !password" class="mobile-field__suffix"
          ><slot name="suffix"
        /></view>
        <!-- #ifdef APP && VUE3-VAPOR -->
        <view
          v-if="password && allowPasswordReveal"
          class="mobile-action mobile-field__reveal"
          :class="{ 'mobile-action--disabled': disabled }"
          role="button"
          :tabindex="disabled ? -1 : 0"
          :aria-disabled="disabled || undefined"
          :aria-label="passwordVisible ? '隐藏密码' : '显示密码'"
          :aria-pressed="passwordVisible"
          :hover-class="disabled ? 'none' : 'mobile-action--pressed'"
          @click="togglePassword"
          @keydown="preventActionKey"
          @keyup="activateButtonKey"
        >
          <MobileIcon name="eye" size="20px" color="var(--mobile-workspace-muted, #66738a)" />
          <view v-if="!passwordVisible" class="mobile-field__eye-slash" />
        </view>
        <!-- #endif -->
        <!-- #ifndef APP && VUE3-VAPOR -->
        <button
          v-if="password && allowPasswordReveal"
          class="mobile-action mobile-field__reveal"
          :disabled="disabled || undefined"
          :aria-label="passwordVisible ? '隐藏密码' : '显示密码'"
          :aria-pressed="passwordVisible"
          @mousedown.prevent
          @click="togglePassword"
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
        <!-- #endif -->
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

/* #ifndef MP-WEIXIN */
.mobile-field,
.mobile-field__input-wrap {
  overflow: visible;
}
/* #endif */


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
  /* #ifdef MP-WEIXIN */
  // Compact composers keep the input's aria-label across native slot boundaries.
  display: var(--mobile-field-label-display, block);
  /* #endif */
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
  flex-direction: row;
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
  max-width: 100%;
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
  height: var(--mobile-field-grouped-textarea-height, auto);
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
/* #ifdef MP-WEIXIN */
.mobile-field__input-wrap--frost .mobile-field__control {
  @include form.weixin-glass-frame();
  padding-left: var(--mobile-space-5, 20px);
}
.mobile-field__textarea-wrap--frost .mobile-field__control {
  @include form.weixin-glass-frame(form.$glass-textarea-radius);
  min-height: 80px;
}
.mobile-field__input-wrap--error .mobile-field__control { @include form.error-border; }
/* #endif */
.mobile-field__control--error {
  @include form.error-border;
}
/* #ifdef H5 */
// Text focus is indicated by the insertion caret, not a second coloured frame.
.mobile-field__control :is(input,textarea):focus { outline:none; }
/* #endif */
// Composite editors own their surface. Keep this styling in the
// field itself so WeChat component isolation cannot bring back a second frame.
.mobile-field--plain { gap: 6px; }
.mobile-field--plain .mobile-field__control,
.mobile-field--plain .mobile-field__control:focus-within {
  border: 0;
  border-radius: 0;
  outline: none;
  box-shadow: none;
  background: transparent;
  padding: var(--mobile-field-plain-inset, 4px) 0;
}
.mobile-field--plain .mobile-field__control--textarea {
  min-height: var(--mobile-field-textarea-height, 84px);
  height: var(--mobile-field-textarea-height, 84px);
  padding-block: var(--mobile-field-plain-inset, 0px);
}
.mobile-field__control--disabled {
  opacity: 0.6;
}
.mobile-field__placeholder {
  color: var(--tms-muted, var(--smis-muted, #66738a));
}

/* #ifdef H5 */
.mobile-field__leading {
  position:absolute; inset-inline-start:19px; top:50%; transform:translateY(-50%);
  display:flex; align-items:center; width:18px; height:18px; color:var(--mobile-workspace-ink);
  pointer-events:none; opacity:.6; z-index:1;
}
.mobile-field__input-wrap--single:has(.mobile-field__leading) .mobile-field__control {
  padding-inline-start:45px !important;
  padding-block:1px;
}
.mobile-field__input-wrap--single:has(.mobile-field__leading):not(.mobile-field__input-wrap--suffix) .mobile-field__control {
  padding-inline-end:19px;
}
// Uni places the real DOM input inside its component wrapper. Tab scrolls the DOM input into view.
.mobile-field__control :deep(.uni-input-input),
.mobile-field__control :deep(.uni-textarea-textarea) {
  scroll-margin-block-end: var(--mobile-field-scroll-clearance, 100px);
}
.mobile-field__control :deep(.uni-input-input::placeholder),
.mobile-field__control :deep(.uni-textarea-textarea::placeholder) {
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)));
  font-weight: 400;
  opacity: 1;
}
/* #endif */
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-field { display: flex; flex-direction: column; margin-bottom: 12px; }
.mobile-field--no-bottom-space { margin-bottom: 0; }
/* #ifdef APP-HARMONY */
.mobile-field--no-bottom-space { margin-bottom: var(--mobile-auth-field-gap, 0px); }
/* #endif */
.mobile-field--plain { margin-bottom: 0; }
.mobile-field__label { display: flex; flex-direction: row; align-items: center; margin-bottom: 7px; }
.mobile-field__label--plain { margin-bottom: 6px; }
.mobile-field__label-text { color: var(--mobile-workspace-ink, #172033); font-size: var(--mobile-type-label, 14px); font-weight: 650; line-height: 1.4; }
.mobile-field__requirement { display: none; }
.mobile-field__control {
  width: 100%;
  height: var(--tms-control-height, 44px);
  min-height: var(--tms-control-height, 44px);
  padding: 8px 12px;
  font-size: var(--mobile-type-input, 16px);
  font-weight: 400;
  /* #ifndef APP-HARMONY */
  line-height: 1.4;
  /* #endif */
  border-width: 1px;
  border-style: solid;
  border-color: var(--mobile-field-line, #d4d4da);
  border-radius: var(--tms-control-radius, 10px);
  color: var(--mobile-workspace-ink, #172033);
  background-color: var(--mobile-field-background, #f5f5f7);
}
.mobile-field__control--surface {
  background-color: var(--mobile-workspace-surface, #ffffff);
  border-color: var(--mobile-workspace-muted, #66738a);
  border-radius: var(--tms-control-radius, 12px);
}
.mobile-field__input-wrap--single { min-height: 42px; }
.mobile-field__input-wrap--single,
.mobile-field__textarea-wrap--framed {
  box-sizing: border-box;
  height: var(--tms-control-height, 44px);
  border: 1px solid var(--mobile-field-line, #d4d4da);
  border-radius: var(--tms-control-radius, 10px);
  background-color: var(--mobile-field-background, #f5f5f7);
}
.mobile-field__input-wrap--frost {
  @include form.native-glass-frame();
  min-height: 48px;
}
.mobile-field__textarea-wrap--frost {
  @include form.native-glass-frame(form.$glass-textarea-radius);
}
.mobile-field__input-wrap--single.mobile-field__input-wrap--surface,
.mobile-field__textarea-wrap--framed.mobile-field__input-wrap--surface {
  background-color: var(--mobile-workspace-surface, #ffffff);
  border-color: var(--mobile-workspace-muted, #66738a);
}
.mobile-field__input-wrap--single.mobile-field__input-wrap--error,
.mobile-field__textarea-wrap--framed.mobile-field__input-wrap--error { border-color: var(--mobile-field-error, #c52228); }
.mobile-field__control--single,
.mobile-field__control--grouped-textarea {
  height: 100%;
  min-height: 0;
  border-width: 0;
  background-color: transparent;
}
.mobile-field__control--textarea { padding-top: 10px; padding-bottom: 10px; line-height: 1.4; }
.mobile-field__control--plain.mobile-field__control--textarea {
  height: 100%;
  min-height: 0;
  padding-top: var(--mobile-field-plain-inset, 0px);
  padding-bottom: var(--mobile-field-plain-inset, 0px);
}
.mobile-field__control--readonly { height: auto; }
/* #ifdef APP-HARMONY */
.mobile-field__control--readonly { line-height: 1.4; }
.mobile-field__textarea-placeholder {
  position: absolute;
  top: 10px;
  left: 12px;
  right: 12px;
  line-height: 1.4;
  pointer-events: none;
}
.mobile-field__textarea-placeholder--plain { top: var(--mobile-field-plain-inset, 0px); left: 0; right: 0; }
/* #endif */
.mobile-field__control--disabled { opacity: 0.6; }
.mobile-field__control.mobile-field__control--error { border-color: var(--mobile-field-error, #e5484d); }
.mobile-field__placeholder, .mobile-field__hint, .mobile-field__count { color: var(--mobile-workspace-muted, #66738a); }
.mobile-field__required { margin-left: 4px; color: var(--tms-red-strong, var(--smis-red-strong, #c52228)); font-size: var(--mobile-type-label, 14px); }
.mobile-field__error { margin-top: 7px; color: var(--mobile-field-error, #c52228); font-size: var(--mobile-type-label, 13px); line-height: 1.45; }
.mobile-field__details { flex-direction: row; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; min-width: 0; margin-top: 7px; }
.mobile-field__hint, .mobile-field__count { font-size: var(--mobile-type-caption, 12px); line-height: 1.45; }
.mobile-field__hint { min-width: 0; flex-shrink: 1; }
.mobile-field__count { margin-left: auto; }
.mobile-field__input-wrap { position: relative; align-self: stretch; width: 100%; min-width: 0; }
.mobile-field__control--affordance { padding-right: 48px; }
.mobile-field__suffix, .mobile-field__reveal {
  position: absolute;
  right: 4px;
  top: 0;
  bottom: 0;
  width: 48px;
  height: auto;
  align-items: center;
  justify-content: center;
  border-width: 0;
  background-color: transparent;
}
.mobile-field__eye-slash { position: absolute; width: 18px; height: 1px; background-color: var(--mobile-workspace-muted, #66738a); transform: rotate(45deg); }
.mobile-field__control--plain {
  border-width: 0;
  border-radius: 0;
  background-color: transparent;
  padding-left: 0;
  padding-right: 0;
}
/* #endif */

/* Read-only values belong to the surrounding card, not a second input. */
.mobile-field__control--detail {
  /* #ifdef H5 */
  text-wrap: balance;
  overflow-wrap: anywhere;
  /* #endif */
  min-height: 0;
  padding: 0;
  border-width: 0;
  background-color: transparent;
  color: var(--mobile-workspace-muted, #566175);
  font-size: var(--mobile-type-label, 14px);
}

.mobile-field__clear.mobile-action {
  position: absolute;
  top: 0;
  right: 0;
  width: 48px;
  min-height: 44px;
  padding: 0;
  margin: 0;
  border-width: 0;
  background-color: transparent;
  align-items: center;
  justify-content: center;
}
/* #ifdef APP-HARMONY */
/* The decorative lens is smaller than the 48 by 44 touch target. */
.mobile-field__clear-plate {
  width: 32px;
  height: 32px;
  border-radius: 16px;
  background-color: var(--mobile-workspace-accent-surface, var(--mobile-workspace-line));
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
/* #endif */
/* Vapor does not match an ancestor whose class changes with the field value. */
.mobile-field__clear--dual.mobile-action { right: 52px; }
.mobile-field__control--dual { padding-right: 100px; }
/* #ifndef APP */
.mobile-field__input-wrap--dual .mobile-field__control { padding-inline-end: 100px; }
/* #endif */
.mobile-field__clear--multiline.mobile-action { height: 44px; }
.mobile-field__control--textarea.mobile-field__control--affordance { padding-right: 48px; }
/* #ifdef H5 */
.mobile-field__textarea-wrap { position:relative; }
.mobile-field__clear.mobile-action { inset-inline-end:auto; right:0; display:flex; height:100%; transform:none; z-index:1; }
.mobile-field__input-wrap--dual .mobile-field__clear.mobile-action { right:50px; }
.mobile-field__clear--multiline.mobile-action { height:44px; }
.mobile-field__clear.mobile-action:focus-visible { outline:2px solid var(--mobile-workspace-accent); outline-offset:-4px; }
/* #endif */
</style>
