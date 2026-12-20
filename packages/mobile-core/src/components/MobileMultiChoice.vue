<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
// #endif

import { preventActionKey, activateButtonKey } from '../action-keyboard'
import { computed, getCurrentInstance, ref, watch } from "vue";
import { revealControl } from "../form-focus";
// #ifdef APP && VUE3-VAPOR
import MobileIcon from './MobileIcon.vue'
// #endif
import MobileField from "./MobileField.vue";
import MobilePickerTrigger from "./MobilePickerTrigger.vue";
import MobileBottomSheet from "./MobileBottomSheet.vue";
import MobileSearch from "./MobileSearch.vue";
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
  selected = ref<string[]>([]),
  keyboardHeight = ref(0);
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
    keyboardHeight.value = 0;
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
  <MobileBottomSheet
    v-model="opened"
    :title="`选择${label}`"
    :trigger-id="field"
    :close-label="`取消选择${label}`"
    :keyboard-height="keyboardHeight"
    root-portal
    :z-index="180"
    :body-height="320"
  >
    <template #toolbar
      ><MobileSearch
        v-model="query"
        :name="field + '-search'"
        :label="`搜索${label}`"
        :placeholder="`搜索常用${label}`"
        live
        :debounce="0"
        fit-keyboard
        @search="filterQuery = $event"
        @keyboard="keyboardHeight = $event"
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
        role="checkbox"
        :aria-checked="selected.includes(name)"
        @click="toggle(name)"
       tabindex="0" hover-class="mobile-action--pressed"  >
        <text class="mobile-multi-choice__name">{{ name }}</text
        ><view aria-hidden="true">
          <!-- #ifdef APP && VUE3-VAPOR -->
          <view class="mobile-multi-choice__check" :class="{ 'mobile-multi-choice__check--selected': selected.includes(name) }">
            <MobileIcon v-if="selected.includes(name)" name="check" size="16px" color="var(--mobile-workspace-on-accent,#ffffff)" />
          </view>
          <!-- #endif -->
          <!-- #ifndef APP && VUE3-VAPOR -->
          <wd-checkbox
            :model-value="selected.includes(name)"
            :readonly="true"
            type="circle"
            checked-color="var(--tms-primary,var(--lake))"
            custom-style="--wot-checkbox-icon-size:22px;pointer-events:none">
            <!-- #ifdef MP-WEIXIN -->
            <template #icon>
              <wd-icon :name="selected.includes(name) ? 'check-circle-fill' : 'uncheck-circle'" size="22px"
                :color="selected.includes(name) ? 'var(--tms-primary,var(--lake))' : 'var(--wot-checkbox-unchecked-color,var(--wot-coolgrey-3,#e5e6eb))'" />
            </template>
            <!-- #endif -->
          </wd-checkbox>
          <!-- #endif -->
        </view>
      </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
        v-for="name in choices"
        :key="name"
        class="mobile-action mobile-multi-choice__option"
        role="checkbox"
        :aria-checked="selected.includes(name)"
        @click="toggle(name)"
       tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">
        <text class="mobile-multi-choice__name">{{ name }}</text
        ><view aria-hidden="true">
          <!-- #ifdef APP && VUE3-VAPOR -->
          <view class="mobile-multi-choice__check" :class="{ 'mobile-multi-choice__check--selected': selected.includes(name) }">
            <MobileIcon v-if="selected.includes(name)" name="check" size="16px" color="var(--mobile-workspace-on-accent,#ffffff)" />
          </view>
          <!-- #endif -->
          <!-- #ifndef APP && VUE3-VAPOR -->
          <wd-checkbox
            :model-value="selected.includes(name)"
            :readonly="true"
            type="circle"
            checked-color="var(--tms-primary,var(--lake))"
            custom-style="--wot-checkbox-icon-size:22px;pointer-events:none">
            <!-- #ifdef MP-WEIXIN -->
            <template #icon>
              <wd-icon :name="selected.includes(name) ? 'check-circle-fill' : 'uncheck-circle'" size="22px"
                :color="selected.includes(name) ? 'var(--tms-primary,var(--lake))' : 'var(--wot-checkbox-unchecked-color,var(--wot-coolgrey-3,#e5e6eb))'" />
            </template>
            <!-- #endif -->
          </wd-checkbox>
          <!-- #endif -->
        </view>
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
            inset-focus-ring
            :label="`添加其他${label}`"
            placeholder="输入名称，可用顿号分隔"
            :maxlength="maxlength"
            :adjust-position="false"
            @keyboard="keyboardHeight = $event"
            @confirm="add"
          />
          <!-- #ifdef APP && VUE3-VAPOR -->
          <MobileAction class="secondary mobile-multi-choice__add" @click="add">添加</MobileAction>
          <!-- #endif -->
          <!-- #ifndef APP && VUE3-VAPOR -->
          <button class="mobile-action secondary" @click="add"
             role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">添加</button>
          <!-- #endif -->
        </view>
        <text v-if="error" class="mobile-multi-choice__error" role="alert">{{
          error
        }}</text>
        <!-- #ifdef APP && VUE3-VAPOR -->
        <MobileAction class="primary mobile-multi-choice__confirm" @click="confirm">确定{{
            !single && selected.length ? `（已选 ${selected.length} 项）` : ""
          }}</MobileAction>
        <!-- #endif -->
        <!-- #ifndef APP && VUE3-VAPOR -->
        <button class="mobile-action primary" @click="confirm"
           role="button" tabindex="0" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">确定{{
            !single && selected.length ? `（已选 ${selected.length} 项）` : ""
          }}</button>
        <!-- #endif -->
      </view></template
    >
  </MobileBottomSheet>
</template>
<style scoped>
.mobile-multi-choice__list {
  display: flex;
  flex-direction: column;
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
  border-bottom: 1px solid var(--tms-line-subtle, var(--line));
  font-size: var(--mobile-type-body, max(16px, 1rem));
  text-align: start;
}
.mobile-multi-choice__name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.mobile-multi-choice__footer {
  display: flex;
  flex-direction: column;
  padding: 12px 16px;
  min-width: 0;
}
.mobile-multi-choice__custom {
  display: flex;
  flex-direction: row;
  align-items: flex-end;
}
.mobile-multi-choice__input { flex: 1; min-width: 0; }
.mobile-multi-choice__custom .secondary {
  flex-shrink: 0;
  min-height: 48px;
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
.mobile-multi-choice__option {
  flex-direction: row;
  /* Native content-box: 31 + 20 padding + 1 divider = the shared 52px row. */
  min-height: 31px;
}
.mobile-multi-choice__input { margin-bottom: 0; }
.mobile-multi-choice__add { margin-left: 12px; }
.mobile-multi-choice__confirm, .mobile-multi-choice__error { margin-top: 12px; }
.mobile-multi-choice__name { flex: 1; font-size: var(--mobile-type-body, 16px); }
.mobile-multi-choice__check {
  margin-left: 16px;
  width: 22px;
  height: 22px;
  border: 1px solid var(--mobile-choice-unchecked-color, #e5e6eb);
  border-radius: 11px;
  align-items: center;
  justify-content: center;
}
.mobile-multi-choice__check--selected {
  background-color: var(--mobile-workspace-accent, #0f6b5b);
  border-color: var(--mobile-workspace-accent, #0f6b5b);
  color: var(--mobile-workspace-on-accent, #ffffff);
}
/* #endif */
</style>
