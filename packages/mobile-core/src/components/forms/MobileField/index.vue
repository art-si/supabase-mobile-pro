<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
// #endif
import { nextTick } from 'vue'
// #ifdef H5
import { useEditingViewport } from '../../../composables/layout/visible-viewport'
// #endif
import MobileAction from '../../actions/MobileAction/index.vue'
import { preventActionKey, activateButtonKey } from '../../../utils/forms/action-keyboard'
import MobileIcon from '../../base/MobileIcon/index.vue'
import { useControlGlass } from '../../../stores/appearance/display-settings'
const glass = useControlGlass()
// #ifdef APP && VUE3-VAPOR
import MobileGlassInputLayer from '../../glass/surfaces/MobileGlassInputLayer/index.vue'
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { systemInsetsKey, useNativeLabelFont, useSystemInsets } from '../../../composables/layout/system-insets'
declare const __MOBILE_TMS_SC__: number[] | null
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
const labelFont = useNativeLabelFont()
// #endif
import { computed, inject, onScopeDispose, provide, useSlots, ref, watch } from "vue";
defineOptions({ options: { styleIsolation: "apply-shared" } });
import { mobileFieldContext, mobileFieldFocusReporter } from "../../../utils/forms/field-context";
import { nativeFieldOf, syncNativeField, useNativeFieldAttributes, type ElementTarget } from "../../../composables/forms/form-focus";

const props = withDefaults(
  defineProps<{
    field: string;
    label: string;
    inputLabel?: string;
    /** Recreate just the text input after an external edit, keeping suffix focus. */
    editVersion?: number;
    clearable?: boolean;
    /** Opt into a separate clear-button lens on Harmony. H5 already paints the lens. */
    glassClearPlate?: boolean;
    /** Align framed form text and the single-line clear lens on Harmony Vapor. */
    nativeFormLayout?: boolean;
    placeholder?: string;
    maxlength?: number;
    error?: string;
    hint?: string;
    showCount?: boolean;
    required?: boolean;
    showLabel?: boolean;
    showRequiredMark?: boolean;
    surface?: boolean;
    /** Keep the registration and recovery frame stable while input is disabled. */
    authSupport?: boolean;
    noBottomSpace?: boolean;
    disabled?: boolean;
    focus?: boolean;
    password?: boolean;
    allowPasswordReveal?: boolean;
    /** Accessible name of a masked value that is not a password. */
    revealLabel?: string;
    multiline?: boolean;
    /** Show the beginning of a long value when leaving an editor preview. */
    previewFromStart?: boolean;
    multilineMinHeight?: number;
    multilineRows?: number;
    /** Restore the caret on the next focus after using an external text tool. */
    multilineCursor?: number;
    /** Keep a compact, growing editor centred inside the full touch surface. */
    centeredMultiline?: boolean;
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
const revealAction = computed(() => (passwordVisible.value ? "隐藏" : "显示") + (props.revealLabel?.trim() || "密码"));
// Editing a revealed password must not hide it again on every keystroke.
watch([() => props.password, () => props.disabled, () => props.allowPasswordReveal, () => props.revealLabel], () => {
  passwordVisible.value = false;
});
watch(() => model.value === "", empty => {
  if (empty) passwordVisible.value = false;
});
const emit = defineEmits<{ confirm: []; clear: []; keyboard: [height: number]; linechange: [rows: number]; editing: [active: boolean, cursor?: number] }>();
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
  // #ifdef APP && VUE3-VAPOR
  // Pressing a native action can blur the editor after click. A new focus
  // request keeps the same keyboard and caret without remounting the input.
  focus.value = false;
  void nextTick(focusField);
  // #endif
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
const inputPainted = ref(false);
// #ifdef APP && VUE3-VAPOR
// A native label has no HTML "for" binding. Let either the form or the label
// request focus, then release the request on blur so a second tap works.
const focus = ref(props.focus);
watch(() => props.focus, value => { focus.value = value; });
// #endif
// #ifdef H5
useEditingViewport(() => fieldFocused.value && !props.adjustPosition, height => emit('keyboard', height))
// #endif
const reportFocus = inject(mobileFieldFocusReporter, undefined);
function setFieldFocused(focused: boolean, event?: { detail?: number | { value?: string; cursor?: number; height?: number } }) {
  // #ifdef APP-ANDROID && VUE3-VAPOR
  // Moving between inputs with an open IME need not change its height.
  // Hand the existing inset to the new editor before the old one blurs.
  const height = typeof event?.detail === 'object' ? event.detail.height : undefined;
  if (focused && !props.adjustPosition && typeof height === 'number' && height > 0 && Number.isFinite(height))
    emit('keyboard', height);
  // #endif
  // #ifdef APP && VUE3-VAPOR
  if (!focused) focus.value = false;
  // #endif
  // #ifdef H5
  if (focused) syncNativeField(fieldRoot.value ?? control.value, model.value);
  // Uni throttles input events. A tap on Submit can precede the last model update.
  const latest = typeof event?.detail === "object" ? event.detail?.value : undefined;
  if (!focused && typeof latest === "string" && latest !== model.value)
    model.value = latest;
  if (!focused && props.multiline && props.previewFromStart) {
    // Uni keeps the last caret line scrolled into view after blur. Reset only
    // the inner textarea without moving the form, its caret or keyboard focus.
    const input = nativeFieldOf(control.value);
    if (input) void nextTick(() => {
      if (!fieldFocused.value && input.isConnected) input.scrollTop = 0;
    });
  }
  // #endif
  fieldFocused.value = focused;
  // #ifndef H5
  if (!focused && !props.adjustPosition) emit('keyboard', 0)
  // #endif
  if (props.multiline) {
    const cursor = typeof event?.detail === 'object' ? event.detail.cursor : undefined;
    emit('editing', focused, typeof cursor === 'number' && cursor >= 0 ? cursor : undefined);
  }
  reportFocus?.(focused);
}
onScopeDispose(() => {
  if (fieldFocused.value) reportFocus?.(false);
});
const authGlass = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return props.authSupport && glass.value && !props.plain && !props.multiline
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return false
  // #endif
})
const glassFrame = computed(() => glass.value && !props.plain && (!props.disabled || authGlass.value))
// #ifdef APP && VUE3-VAPOR
const splitClear = computed(() => props.nativeFormLayout && glassFrame.value && canClear.value &&
  !props.multiline && !props.authSupport && !props.glassClearPlate && !props.error && !slots.suffix)
// #endif
// #ifdef APP && VUE3-VAPOR
// H5 styles the grouped field's default alert, independent of the disabled frame.
const glassError = computed(() => !!props.error && glass.value && !props.plain && !slots.error)
const errorEntering = ref(false)
watch(glassError, (visible, _, cleanup) => {
  errorEntering.value = visible && bindGlass('', '', false) !== 0
  if (!errorEntering.value) return
  const timer = setTimeout(() => { errorEntering.value = false }, 32)
  cleanup(() => clearTimeout(timer))
})
const errorStyle = computed(() => {
  if (!glassError.value) return {}
  const size = Math.max(14, Number.parseFloat(nativeInsets.value['--mobile-type-label']) || 14)
  return { fontSize: `${size}px`, lineHeight: `${size * 1.43}px`, letterSpacing: `${size * 0.02}px` }
})
// #endif
// #ifdef APP-HARMONY && VUE3-VAPOR
const insetTextarea = computed(() => props.nativeFormLayout && props.multiline && !props.plain)
// #endif
const controlState = computed(() => ({
  "mobile-field__control--error": Boolean(props.error),
  "mobile-field__control--disabled": props.disabled,
  "mobile-field__control--plain": props.plain,
  "mobile-field__control--surface": solidSurface.value,
  "mobile-field__control--grouped-textarea": props.multiline && !props.plain,
  // #ifdef APP-HARMONY && VUE3-VAPOR
  'mobile-field__control--frame-inset': insetTextarea.value,
  // #endif
  // #ifdef APP && VUE3-VAPOR
  'mobile-field__control--centered': props.multiline && props.plain && props.centeredMultiline,
  // #endif
}));
const inputState = computed(() => ({
  ...controlState.value,
  // #ifdef APP && VUE3-VAPOR
  'mobile-field__control--auth': authGlass.value && !slots.leading,
  'mobile-field__control--leading': Boolean(slots.leading),
  'mobile-field__control--drop': inputPainted.value && canClear.value,
  // #endif
  'mobile-field__control--numeric': ['numeric', 'decimal'].includes(props.inputmode),
  'mobile-field__control--dual': Boolean(slots.suffix && canClear.value),
  'mobile-field__control--affordance': (props.password && props.allowPasswordReveal) || Boolean(slots.suffix || canClear.value),
}));
const inputWrapState = computed(() => ({
  // #ifdef APP && VUE3-VAPOR || MP-WEIXIN
  'mobile-field__input-wrap--frost': glassFrame.value,
  // #endif
  // #ifdef APP-ANDROID || APP-HARMONY
  'mobile-field__input-wrap--auth': !!props.authSupport && glassFrame.value && !props.multiline,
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
    fontFamily: (!props.password && nativeInsets.value['--mobile-display-family']) ||
      (typeof __MOBILE_TMS_SC__ !== 'undefined' && __MOBILE_TMS_SC__ ? 'TmsSC400' : 'sans-serif'),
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
// #ifdef APP-HARMONY && VUE3-VAPOR
const centeredEditor = computed(() => {
  if (!props.plain || !props.centeredMultiline) return undefined;
  const size = Number.parseFloat(inputTextStyle.value.fontSize ?? '16') || 16;
  const leading = Math.round(size * 140) / 100;
  // The Harmony TextArea runtime parses its pixel height as an integer.
  // Round up once for the whole editor so the final line isn't clipped.
  const height = Math.ceil(leading * Math.max(1, props.multilineRows ?? 1));
  const frame = Number.parseFloat(textareaStyle.value.height);
  return { leading, height, inset: Math.max(0, Math.round((frame - height) * 50) / 100) };
});
// #endif
const placeholderStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const { fontFamily, fontSize } = inputTextStyle.value;
  const family = props.password ? '' : `font-family:${fontFamily};`;
  const style = `color:${nativeInsets.value['--mobile-workspace-muted'] || '#66738a'};font-size:${fontSize};${family}`;
  // #ifdef APP-HARMONY
  const editor = centeredEditor.value;
  if (editor) return style + 'line-height:' + editor.leading + 'px;top:' + editor.inset + 'px;';
  // #endif
  return style;
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return undefined;
  // #endif
});
// #ifdef APP-ANDROID && VUE3-VAPOR
// A compact glass editor with an explicit minimum can use the web frame by
// taking Android's extra font padding out of the two inner insets first.
const fittedTextarea = computed(() => {
  if (props.plain || props.multilineMinHeight == null || props.multilineRows == null || !glass.value || props.surface) return;
  const font = Math.max(16, Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16'));
  const lines = Math.max(1, props.multilineRows);
  const content = font * lines * 1.75;
  const height = Math.max(props.multilineMinHeight, lines * font * 1.4 + 22, content + 2);
  return { height, inset: Math.min(10, (height - content - 2) / 2) };
});
// #endif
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
    let leading = 1.4;
    // #ifdef APP-ANDROID
    // Android reserves font padding in each line of its native multiline editor.
    // Include that leading when a form specifies how many rows must be visible.
    if (fittedTextarea.value) return { height: fittedTextarea.value.height + 'px', minHeight: '0px' };
    if (props.multilineRows != null) leading = 1.75;
    // #endif
    const height = `${Math.ceil(Math.max(minimum, lines * leading * inputSize + 22) * 100) / 100}px`;
    // The H5 grouped glass frame defaults to four 1.4em lines and two 10px insets.
    const fallback = !explicit && glass.value && !props.surface
      ? `${Math.round((Math.max(16, inputSize) * 5.6 + 20) * 100) / 100}px` : height;
    style = { height: explicit ? height : `var(--mobile-field-grouped-textarea-height, ${fallback})`, minHeight: '0px' };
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
  // #ifdef APP-HARMONY && VUE3-VAPOR
  'mobile-field__textarea-wrap--inset': insetTextarea.value,
  'mobile-field__textarea-wrap--centered': props.plain && props.centeredMultiline,
  // #endif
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
  // #ifdef APP && VUE3-VAPOR
  // #ifdef APP-HARMONY
  const editor = centeredEditor.value;
  if (editor) {
    // ArkUI draws the caret inside the native editor. Centre the editor itself
    // so the independent empty-state label and typed lines share one origin.
    return {
      fontFamily: inputTextStyle.value.fontFamily, fontSize: inputTextStyle.value.fontSize,
      lineHeight: editor.leading + 'px', height: editor.height + 'px',
      minHeight: '0px', paddingTop: '0px', paddingBottom: '0px'
    };
  }
  // #endif
  // #ifdef APP-ANDROID
  if (fittedTextarea.value) {
    const padding = fittedTextarea.value.inset + 'px';
    return { fontFamily: inputTextStyle.value.fontFamily, paddingTop: padding, paddingBottom: padding };
  }
  // #endif
  // The frame measures height. Keep multiline leading and insets in CSS.
  return { fontFamily: inputTextStyle.value.fontFamily };
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return textareaStyle.value;
  // #endif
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
  // #ifdef APP && VUE3-VAPOR
  if (!props.disabled && !props.readonly && !slots.default) focus.value = true;
  // #endif
  // #ifdef H5
  (nativeFieldOf(fieldRoot.value) ?? nativeFieldOf(control.value))?.focus();
  // #endif
}

function focusEditorFrame() {
  // #ifdef APP-HARMONY && VUE3-VAPOR
  if (props.centeredMultiline && props.plain && !fieldFocused.value) focusField();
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
  // #ifdef APP-HARMONY && VUE3-VAPOR || APP-ANDROID && VUE3-VAPOR
  // Native inputmode="tel" alone still opens a full text keyboard.
  if (props.inputmode === "tel" && props.autocomplete === "tel") return "number";
  // #endif
  if (props.inputmode === "numeric") return "number";
  if (props.inputmode === "decimal") return "digit";
  return "text";
});
</script>

<template>
  <view ref="fieldRoot" class="mobile-field" :class="{ 'mobile-field--plain': plain, 'mobile-field--grouped': !plain, 'mobile-field--no-bottom-space': noBottomSpace, 'mobile-field--auth-gap': noBottomSpace && authSupport }">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="showLabel" :id="`${field}-field-label`" class="mobile-field__label" :class="{ 'mobile-field__label--plain': plain }" @click="focusField">
      <text class="mobile-field__label-text" :style="labelFont" :class="{ 'mobile-field__label-text--auth': authGlass }">{{ label }}</text>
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
        :style="textareaWrapStyle" @click="focusEditorFrame">
        <!-- #ifdef APP && VUE3-VAPOR -->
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
        :cursor="multilineCursor ?? -1"
        :maxlength="maxlength"
        :disabled="disabled"
        :focus="focus"
        :adjust-position="adjustPosition"
        @focus="setFieldFocused(true, $event)"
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
          <!-- #ifdef APP && VUE3-VAPOR -->
          <view v-if="glassClearPlate && glass" class="mobile-field__clear-plate" aria-hidden="true">
            <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
          </view>
          <MobileIcon v-else name="close" size="16px" tone="muted" aria-hidden="true" />
          <!-- #endif -->
          <!-- #ifndef APP && VUE3-VAPOR -->
          <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
          <!-- #endif -->
        </MobileAction>
      </view>
      <view
        v-else
        class="mobile-field__input-wrap mobile-field__input-wrap--single"
        :class="[inputWrapState, { 'mobile-field__input-wrap--painted': inputPainted }]"
      >
        <!-- #ifdef APP && VUE3-VAPOR -->
        <!-- Validation adds the outline above the lens. Keep the glass and clear target mounted. -->
        <MobileGlassInputLayer v-if="glassFrame && !glassClearPlate && !slots.suffix"
          :apart="canClear" @paint="inputPainted = $event" />
        <!-- #endif -->
        <!-- #ifdef APP && VUE3-VAPOR -->
        <view v-if="splitClear && !inputPainted" class="mobile-field__split" aria-hidden="true">
          <view class="mobile-field__split-body"><MobileGlassRim field /></view>
          <view class="mobile-field__split-drop"><MobileGlassRim field /></view>
        </view>
        <MobileGlassRim v-else-if="!inputPainted && glassFrame && !solidSurface" field />
        <!-- #endif -->
        <!-- #ifdef APP && VUE3-VAPOR -->
        <view v-if="glassFrame && error" class="mobile-field__error-outline" aria-hidden="true" />
        <!-- #endif -->
        <!-- #ifdef H5 || APP && VUE3-VAPOR -->
        <view v-if="slots.leading" class="mobile-field__leading" aria-hidden="true"><slot name="leading" /></view>
        <!-- #endif -->
        <input
          :key="inputVersion + (editVersion || 0)"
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
          @focus="setFieldFocused(true, $event)"
          @blur="setFieldFocused(false, $event)"
          @keyboardheightchange="reportKeyboard"
          @confirm="$emit('confirm')"
        />
        <!-- #ifdef H5 -->
        <Transition name="glass-cross">
        <!-- #endif -->
        <MobileAction v-if="canClear" variant="icon"
          class="mobile-field__suffix mobile-field__clear" :class="{ 'mobile-field__clear--dual': !!slots.suffix, 'mobile-field__clear--painted': inputPainted }"
          :aria-label="'清除' + label" @click="clearField">
          <!-- #ifdef APP && VUE3-VAPOR -->
          <MobileGlassRim v-if="!inputPainted && !splitClear && nativeFormLayout && glassFrame && !glassClearPlate && !error" field />
          <!-- #endif -->
          <!-- #ifdef APP && VUE3-VAPOR -->
          <view v-if="glassClearPlate && glass" class="mobile-field__clear-plate" aria-hidden="true">
            <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
          </view>
          <MobileIcon v-else name="close" size="16px" tone="muted" aria-hidden="true" />
          <!-- #endif -->
          <!-- #ifndef APP && VUE3-VAPOR -->
          <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
          <!-- #endif -->
        </MobileAction>
        <!-- #ifdef H5 -->
        </Transition>
        <!-- #endif -->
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
          :aria-label="revealAction"
          :aria-pressed="passwordVisible"
          :hover-class="disabled ? 'none' : 'mobile-action--pressed'"
          @click="togglePassword"
          @keydown="preventActionKey"
          @keyup="activateButtonKey"
        >
          <!-- #ifdef APP-ANDROID || APP-HARMONY -->
          <wd-icon :name="passwordVisible ? 'eye' : 'eye-invisible'" size="22px" color="var(--mobile-workspace-muted, #66738a)" aria-hidden="true" />
          <!-- #endif -->
          <!-- #ifndef APP-ANDROID || APP-HARMONY -->
          <MobileIcon name="eye" size="20px" color="var(--mobile-workspace-muted, #66738a)" />
          <view v-if="!passwordVisible" class="mobile-field__eye-slash" />
          <!-- #endif -->
        </view>
        <!-- #endif -->
        <!-- #ifndef APP && VUE3-VAPOR -->
        <button
          v-if="password && allowPasswordReveal"
          class="mobile-action mobile-field__reveal"
          :disabled="disabled || undefined"
          :aria-label="revealAction"
          :aria-pressed="passwordVisible"
          @mousedown.prevent
          @click="togglePassword"
         role="button" :tabindex="(disabled) ? -1 : 0" :aria-disabled="(disabled) || undefined" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">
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
    <slot v-if="error" name="error" :id="`${field}-error`" :message="error">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <view v-if="glassError" class="mobile-field__error-row">
        <text :id="`${field}-error`" class="mobile-field__error mobile-field__error--glass" role="alert"
          :class="{
            'mobile-field__error--dark': nativeInsets['--mobile-glass-track'] === '#34353b',
            'mobile-field__error--enter': errorEntering,
          }"
          :style="errorStyle"
        >{{ error }}</text>
      </view>
      <text v-else :id="`${field}-error`" class="mobile-field__error" role="alert">{{ error }}</text>
      <!-- #endif -->
      <!-- #ifndef APP && VUE3-VAPOR -->
      <text :id="`${field}-error`" class="mobile-field__error" role="alert">{{ error }}</text>
      <!-- #endif -->
    </slot>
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
@use "../../../styles/controls/form";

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
.mobile-field__control :deep(.uni-textarea-textarea) { scrollbar-width: none; }
.mobile-field__control :deep(.uni-textarea-textarea::-webkit-scrollbar) { display: none; }
.mobile-field__control :deep(.uni-input-input::placeholder),
.mobile-field__control :deep(.uni-textarea-textarea::placeholder) {
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted, #66738a)));
  font-weight: 400;
  opacity: 1;
}
/* #endif */
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-field { display: flex; flex-direction: column; margin-bottom: 12px; overflow: visible; }
.mobile-field--no-bottom-space { margin-bottom: var(--mobile-form-row-gap, 0px); }
.mobile-field--auth-gap { margin-bottom: var(--mobile-auth-field-gap, 12px); }
.mobile-field--plain { margin-bottom: 0; }
.mobile-field__label { display: flex; flex-direction: row; align-items: center; margin-bottom: var(--mobile-auth-field-inner-gap, 7px); }
.mobile-field__label--plain { margin-bottom: 6px; }
.mobile-field__label-text { color: var(--mobile-workspace-ink, #172033); font-size: var(--mobile-type-label, 14px); font-weight: 650; line-height: 1.4; }
.mobile-field__requirement { display: none; }
.mobile-field__control {
  width: 100%;
  height: var(--tms-control-height, 44px);
  min-height: var(--tms-control-height, 44px);
  padding: 8px 12px;
  /* #ifdef APP && VUE3-VAPOR */
  padding-left: var(--mobile-field-inset, 12px);
  padding-right: var(--mobile-field-inset, 12px);
  /* #endif */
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
/* #ifdef APP-ANDROID || APP-HARMONY */
.mobile-field__input-wrap--auth {
  background-color: var(--mobile-glass-auth-field-fill, var(--mobile-glass-field-fill, #fff));
}
/* #endif */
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
/* #ifdef APP && VUE3-VAPOR */
.mobile-field__input-wrap--frost.mobile-field__input-wrap--error { border-color: transparent; }
/* #ifdef APP-ANDROID */
.mobile-field__input-wrap--frost.mobile-field__input-wrap--error { overflow: visible; }
/* #endif */
.mobile-field__error-outline { @include form.native-glass-error-outline; }
/* #endif */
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
.mobile-field__control--centered { caret-color: var(--mobile-workspace-ink, #172033); }
/* #ifdef APP-HARMONY */
.mobile-field__control--readonly { line-height: 1.4; }
/* Vapor positions TextArea after its left padding, then ArkUI applies it
   again to the text. Let the frame own that inset once, like the placeholder. */
.mobile-field__textarea-wrap--inset { padding-left: var(--mobile-field-inset, 12px); }
.mobile-field__textarea-wrap--centered { display: flex; flex-direction: column; justify-content: center; }
.mobile-field__control--textarea.mobile-field__control--centered {
  padding-top: 0;
  padding-bottom: 0;
}
.mobile-field__control--frame-inset { padding-left: 0; }
.mobile-field__textarea-placeholder {
  position: absolute;
  top: 10px;
  left: var(--mobile-field-inset, 12px);
  right: var(--mobile-field-inset, 12px);
  line-height: 1.4;
  pointer-events: none;
}
.mobile-field__textarea-placeholder--plain { top: var(--mobile-field-plain-inset, 0px); left: 0; right: 0; }
/* #endif */
.mobile-field__control--disabled { opacity: 0.6; }
.mobile-field__control.mobile-field__control--error { border-color: var(--mobile-field-error, #e5484d); }
.mobile-field__placeholder, .mobile-field__hint, .mobile-field__count { color: var(--mobile-workspace-muted, #66738a); }
.mobile-field__required { margin-left: 4px; color: var(--tms-red-strong, var(--smis-red-strong, #c52228)); font-size: var(--mobile-type-label, 14px); }
/* #ifdef APP && VUE3-VAPOR */
.mobile-field__label-text, .mobile-field__required {
  font-size: var(--mobile-field-label-size, var(--mobile-type-label, 14px));
  line-height: var(--mobile-field-label-line-height, 1.4);
  font-weight: var(--mobile-field-label-weight, 650);
}
/* #endif */
.mobile-field__error { margin-top: var(--mobile-auth-field-inner-gap, 7px); color: var(--mobile-field-error, #c52228); font-size: var(--mobile-type-label, 13px); line-height: 1.45; }
/* A shrinkable row bounds long alerts without a percentage max-width on Vapor. */
.mobile-field__error-row { flex-direction: row; justify-content: center; }
.mobile-field__error--glass {
  min-width: 0;
  flex-shrink: 1;
  padding: 6px 14px;
  border-radius: 16px;
  color: #a12d39;
  background-color: rgba(206, 44, 60, .12);
  transition-property: opacity, transform;
  transition-duration: 354ms;
  transition-timing-function: ease-out;
}
.mobile-field__error--dark { color: #ffa3ac; background-color: rgba(255, 92, 108, .16); }
.mobile-field__error--enter { opacity: 0; transform: translateY(20px) scale(.9); }
.mobile-field__details { flex-direction: row; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; min-width: 0; margin-top: var(--mobile-auth-field-inner-gap, 7px); }
.mobile-field__hint, .mobile-field__count { font-size: var(--mobile-type-caption, 12px); line-height: 1.45; }
.mobile-field__hint { min-width: 0; flex-shrink: 1; }
.mobile-field__count { margin-left: auto; }
.mobile-field__input-wrap { position: relative; align-self: stretch; width: 100%; min-width: 0; }
.mobile-field__leading {
  position: absolute;
  left: 19px;
  top: 50%;
  margin-top: -9px;
  width: 18px;
  height: 18px;
  opacity: .6;
  pointer-events: none;
}
.mobile-field__control--leading { padding-left: 45px; }
.mobile-field__label-text--auth { font-size: var(--mobile-type-name, 14px); font-weight: 500; line-height: 1.43; }
.mobile-field__control--auth { padding-left: 19px; }
.mobile-field__control--affordance { padding-right: 48px; }
.mobile-field__input-wrap--painted {
  overflow: visible;
  background-color: transparent;
  border-color: transparent;
  box-shadow: none;
}
.mobile-field__control--drop { padding-right: 68px; }
.mobile-field__clear--painted { opacity: 0; }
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
/* #ifndef APP-ANDROID || APP-HARMONY */
.mobile-field__eye-slash { position: absolute; width: 18px; height: 1px; background-color: var(--mobile-workspace-muted, #66738a); transform: rotate(45deg); }
/* #endif */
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
/* #ifdef APP && VUE3-VAPOR */
/* The H5 input leaves 1.25 heights for the clear lens. Both reflections
   stay behind the editor and button so their hit rectangles never move. */
.mobile-field__split {
  position: absolute;
  pointer-events: none;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  opacity: .55;
}
.mobile-field__split-body, .mobile-field__split-drop {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 24px;
  border-width: 1px;
  border-style: solid;
  border-color: var(--mobile-glass-panel-edge, rgba(255, 255, 255, .72));
  box-shadow: 0 4.4px 8.16px rgba(0, 0, 0, .066);
}
.mobile-field__split-body { left: 0; right: 60px; }
.mobile-field__split-drop { right: 0; width: 48px; }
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
