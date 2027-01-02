<script setup lang="ts">
import MobileAction from "../../actions/MobileAction/index.vue"

import { preventActionKey, activateButtonKey } from '../../../utils/forms/action-keyboard'
import { computed, getCurrentInstance, ref, watch } from "vue";
import { revealControl, useFieldKeyboard } from "../../../composables/forms/form-focus";
import MobileSelectionMark from '../MobileSelectionMark/index.vue'
import MobileField from "../MobileField/index.vue";
import MobilePickerTrigger from "../../pickers/MobilePickerTrigger/index.vue";
import MobileBottomSheet from "../../overlays/MobileBottomSheet/index.vue";
import MobileSearch from "../../navigation/MobileSearch/index.vue";
defineOptions({ options: { styleIsolation: "apply-shared" } });
const props = withDefaults(
  defineProps<{
    field: string;
    label: string;
    inputLabel?: string;
    options: readonly { id: string; name: string }[];
    maxlength?: number;
    maxSelected?: number;
    single?: boolean;
    placeholder?: string;
    disabled?: boolean;
    error?: string;
    focus?: boolean;
    noBottomSpace?: boolean;
  }>(),
  { maxlength: 60, maxSelected: 8 },
);
const model = defineModel<string>({ default: "" });
const nativeScope = getCurrentInstance()?.proxy;
watch(
  () => props.focus,
  (value) => {
    if (value) void revealControl(props.field, { nativeScope });
  },
  { flush: "post", immediate: true },
);
const opened = ref(false),
  query = ref(""),
  filterQuery = ref(""),
  custom = ref(""),
  error = ref(""),
  selected = ref<string[]>([]);
const { keyboardHeight, fieldKeyboard } = useFieldKeyboard(() => opened.value, false);
const split = (value: string) => props.single ? (value.trim() ? [value.trim()] : []) : [
  ...new Set(
    value
      .split(/[、,，;；\n]/)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
const summary = computed(() => split(model.value).join("、"));
const choices = computed(() =>
  [...new Set([...props.options.map((o) => o.name), ...selected.value])].filter(
    (name) =>
      name.toLowerCase().includes(filterQuery.value.trim().toLowerCase()),
  ),
);
watch(opened, (value) => {
  if (value) {
    selected.value = split(model.value);
    query.value = "";
    filterQuery.value = "";
    custom.value = "";
    error.value = "";
  }
});
function update(next: string[]) {
  error.value = "";
  if (next.length > (props.single ? 1 : props.maxSelected)) {
    error.value = `最多选择 ${props.maxSelected} 项`;
    return false;
  }
  if (
    (!props.single && next.some((x) => x.length > 20)) ||
    next.join("、").length > props.maxlength
  ) {
    error.value = `${props.label}合计最多 ${props.maxlength} 字，单项最多 20 字`;
    return false;
  }
  selected.value = next;
  return true;
}
function toggle(name: string) {
  update(
    selected.value.includes(name)
      ? selected.value.filter((x) => x !== name)
      : props.single ? [name] : [...selected.value, name],
  );
}
function add() {
  const values = split(custom.value);
  if (!values.length) return;
  if (update(props.single ? values.slice(-1) : [...new Set([...selected.value, ...values])])) custom.value = "";
}
function confirm() {
  if (custom.value.trim()) {
    add();
    if (error.value) return;
  }
  model.value = selected.value.join("、");
  opened.value = false;
}
</script>
<template>
  <MobileField :field="field" :label="label" :error="$props.error" :no-bottom-space="noBottomSpace">
    <MobilePickerTrigger
      :id="field"
      :label="inputLabel || `选择${label}`"
      :value="summary"
      :placeholder="placeholder || (single ? `请选择或自定义${label}` : `可多选，也可自定义${label}`)"
      :disabled="disabled"
      :expanded="opened"
      @click="opened = true"
    />
  </MobileField>
  <MobileBottomSheet picker content-insets :initial-snap="0.75"
    v-model="opened"
    :title="`选择${label}`"
    :trigger-id="field"
    :close-label="`取消选择${label}`"
    :keyboard-height="keyboardHeight"
    root-portal
    :z-index="180"
    glass-controls
    :body-height="Math.min(320, Math.max(choices.length, 1) * 56 + 4)"
  >
    <template #toolbar
      ><MobileSearch liquid
        v-model="query"
        :name="field + '-search'"
        :label="`搜索${label}`"
        :placeholder="`搜索${label}`"
        live
        :debounce="0"
        fit-keyboard
        :clear-focus-active="opened && !disabled"
        @search="filterQuery = $event"
        @keyboard="fieldKeyboard($event, 'search')"
    /></template>
    <view
      class="mobile-multi-choice__list"
      role="group"
      :aria-label="`${label}多选列表`"
    >
      <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
        v-for="name in choices"
        :key="name"
        class="mobile-action mobile-multi-choice__option"
        :class="{ 'mobile-multi-choice__option--selected':selected.includes(name) }"
        role="checkbox"
        :aria-checked="selected.includes(name)"
        @click="toggle(name)"
       tabindex="0" hover-class="mobile-action--pressed"  >
        <text class="mobile-multi-choice__name" :class="{ 'mobile-multi-choice__name--selected': selected.includes(name) }">{{ name }}</text>
        <MobileSelectionMark :selected="selected.includes(name)" :multiple="!single" />
      </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
        v-for="name in choices"
        :key="name"
        class="mobile-action mobile-multi-choice__option"
        :class="{ 'mobile-multi-choice__option--selected':selected.includes(name) }"
        role="checkbox"
        :aria-checked="selected.includes(name)"
        @click="toggle(name)"
       tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">
        <text class="mobile-multi-choice__name" :class="{ 'mobile-multi-choice__name--selected': selected.includes(name) }">{{ name }}</text>
        <MobileSelectionMark :selected="selected.includes(name)" :multiple="!single" />
      </button>
<!-- #endif -->
      <text v-if="!choices.length" class="mobile-multi-choice__hint"
        >没有匹配的预设，可在下方添加。</text
      >
    </view>
    <template #footer
      ><view class="mobile-multi-choice__footer">
        <view class="mobile-multi-choice__custom"
          ><MobileField
            v-model="custom"
            class="mobile-multi-choice__input"
            :field="field + '-custom'"
            inset-focus-ring no-bottom-space clearable
            :label="`添加其他${label}`"
            placeholder="输入名称，可用顿号分隔"
            :maxlength="maxlength"
            :adjust-position="false"
            @keyboard="fieldKeyboard($event, 'custom')"
            @confirm="add"
          />
          <MobileAction class="mobile-multi-choice__add" variant="link" @click="add"><text class="mobile-multi-choice__add-label">添加</text></MobileAction>
        </view>
        <text v-if="error" class="mobile-multi-choice__error" role="alert">{{
          error
        }}</text>
        <MobileAction class="mobile-multi-choice__confirm" tone="primary" block @click="confirm">确定{{
          !single && selected.length ? `（已选 ${selected.length} 项）` : ""
        }}</MobileAction>
      </view></template
    >
  </MobileBottomSheet>
</template>
<style scoped>
.mobile-multi-choice__list {
  display: flex;
  flex-direction: column;
  padding: 4px 12px 0;
  min-width: 0;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-multi-choice__option { gap: 16px; }
.mobile-multi-choice__footer, .mobile-multi-choice__custom { gap: 12px; }
/* #endif */
.mobile-multi-choice__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 52px;
  width: 100%;
  padding: 10px 16px;
  margin-bottom: 4px;
  border-radius: 16px;
  font-size: var(--mobile-type-body, max(16px, 1rem));
  text-align: start;
}
.mobile-multi-choice__option--selected { background-color:var(--glass-option-highlight, var(--mobile-workspace-accent-surface)); }
.mobile-multi-choice__name {
  min-width: 0;
  font-size: var(--mobile-type-name, 16px);
  font-weight: 500;
  overflow-wrap: anywhere;
}
.mobile-multi-choice__name--selected { font-weight: 600; }
.mobile-multi-choice__footer {
  display: flex;
  flex-direction: column;
  padding: 0;
  --mobile-action-primary-radius: 24px;
  min-width: 0;
}
.mobile-multi-choice__custom {
  display: flex;
  flex-direction: row;
  align-items: flex-end;
}
.mobile-multi-choice__input { flex: 1; min-width: 0; }
.mobile-multi-choice__add.mobile-action {
  --mobile-action-link-min-width: 64px;
  --mobile-action-link-height: 48px;
  display: flex;
  flex-direction: row;
  justify-content: center;
  align-items: center;
  box-sizing: border-box;
  margin: 0;
  padding: 0 12px;
  min-width: 64px;
  flex-shrink: 0;
  min-height: 48px;
  font-size: var(--mobile-type-name, 16px);
  font-weight: 600;
  color: var(--mobile-workspace-accent);
}
.mobile-multi-choice__hint {
  padding: 16px;
  color: var(--tms-muted, var(--reed));
}
.mobile-multi-choice__error {
  color: var(--tms-red-strong, var(--danger));
  font-size: var(--mobile-type-label, 14px);
  overflow-wrap: anywhere;
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-multi-choice__list {
  padding-left: var(--sheet-left, 12px);
  padding-right: var(--sheet-right, 12px);
  padding-bottom: 8px;
}
.mobile-multi-choice__option {
  flex-direction: row;
  /* Native content-box: 32 + 20 padding = the shared 52px row. */
  min-height: 32px;
}
.mobile-multi-choice__input { margin-bottom: 0; }
/* #ifdef APP-ANDROID */
/* The footer is hosted outside the field group that opened the picker. */
.mobile-multi-choice__custom {
  --mobile-field-inset: 19px;
  --mobile-field-label-size: var(--mobile-type-name, 14px);
  --mobile-field-label-weight: 500;
  --mobile-field-label-line-height: 1.43;
  --mobile-auth-field-inner-gap: 8px;
}
/* #endif */
.mobile-multi-choice__add { margin-left: 12px; }
.mobile-multi-choice__confirm, .mobile-multi-choice__error { margin-top: 12px; }
/* Native text in a teleported sheet cannot inherit ink from the button. */
.mobile-multi-choice__name { flex: 1; color: var(--mobile-workspace-ink, #172033); }
.mobile-multi-choice__add-label {
  color: var(--mobile-workspace-accent, #0f6b5b);
  font-size: var(--mobile-type-name, 16px);
  font-weight: 600;
}
.mobile-multi-choice__hint { color: var(--mobile-workspace-muted, #66738a); }
/* #endif */
</style>
