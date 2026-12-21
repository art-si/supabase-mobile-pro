<script setup lang="ts">
import MobileAction from "./MobileAction.vue";
import { useControlGlass } from "../display-settings";
import { computed, getCurrentInstance, nextTick, ref, watch } from "vue";
import { activateActionKey, preventActionKey } from "../action-keyboard";
import MobileBottomSheet from "./MobileBottomSheet.vue";
import MobileIcon from "./MobileIcon.vue";
import MobilePickerTrigger from "./MobilePickerTrigger.vue";
import MobileSearch from "./MobileSearch.vue";

defineOptions({ options: { styleIsolation: "shared" } });

const props = withDefaults(defineProps<{
  options: readonly { id: string; name: string; disabled?: boolean }[];
  label: string;
  placeholder: string;
  field?: string;
  compact?: boolean;
  anchored?: boolean;
  pill?: boolean;
  iconOnly?: boolean;
  clearable?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}>(), { clearable: true, anchored: undefined });
const model = defineModel<string>({ default: "" });
const emit = defineEmits<{ select: [id: string] }>();
const instance = getCurrentInstance();
const uid = instance?.uid;
const triggerId = computed(() => props.field || `mobile-select-${uid}`);
const dialogId = computed(() => `${triggerId.value}-options`);
const optionListId = computed(() => `${dialogId.value}-list`);
const visible = ref(false);
const query = ref("");
const filterQuery = ref("");
const keyboardHeight = ref(0);
const measuredHeight = ref<number>();
// Compact action menus keep their emit-only behaviour until the host supplies a selection.
const checkable = computed(() => !props.compact || Boolean(model.value));
const canClear = computed(() => props.clearable && !props.disabled && Boolean(model.value));
const inlineClear = computed(() => canClear.value && (props.compact || props.iconOnly));
const availableOptions = computed(() => props.clearable && checkable.value ? props.options.filter(option => option.id !== "") : props.options);
const searchEnabled = computed(() => availableOptions.value.length > 8);
// Keep search and compact action menus in their full-size sheet.
const glass = useControlGlass();
const anchorMenu = computed(() => (props.anchored ?? (glass.value && !props.compact && !props.iconOnly))
  && !searchEnabled.value && availableOptions.value.length > 0);
const displayValue = computed(() =>
  props.compact
    ? undefined
    : availableOptions.value.find((option) => option.id === model.value)?.name,
);
const choices = computed(() => {
  const search = filterQuery.value.trim().toLowerCase();
  return search
    ? availableOptions.value.filter((option) =>
        option.name.toLowerCase().includes(search),
      )
    : availableOptions.value;
});
const optionHeight = computed(() =>
  Math.min(364, measuredHeight.value ?? Math.max(choices.value.length, 1) * 48),
);

function measureOptions() {
  if (!visible.value) return;
  const currentChoices = choices.value;
  const applySize = (height?: number) => {
    if (
      visible.value &&
      choices.value === currentChoices &&
      height &&
      height > 0
    ) {
      measuredHeight.value = Math.ceil(height);
    }
  };
  // #ifdef H5
  applySize(
    document.getElementById(optionListId.value)?.getBoundingClientRect().height,
  );
  // #endif
  // #ifndef H5
  if (!instance?.proxy) return;
  uni
    .createSelectorQuery()
    .in(instance.proxy)
    .select(".mobile-select__option-list")
    .boundingClientRect((rect) => {
      if (rect && !Array.isArray(rect)) applySize(rect.height);
    })
    .exec();
  // #endif
}

watch([visible, choices], measureOptions, { flush: "post" });

function open() {
  if (props.disabled) return;
  query.value = "";
  filterQuery.value = "";
  keyboardHeight.value = 0;
  measuredHeight.value = undefined;
  visible.value = true;
}

function choose(value: string) {
  if (value && availableOptions.value.some(option => option.id === value && option.disabled)) return;
  if (checkable.value) model.value = value;
  emit("select", value);
  visible.value = false;
}

function clearSelection() {
  if (!canClear.value || props.disabled || visible.value) return;
  choose("");
  // #ifdef H5
  void nextTick(() => document.getElementById(triggerId.value)?.focus({ preventScroll: true }));
  // #endif
}
</script>

<template>
  <view class="mobile-select" :class="{ 'mobile-select--compact': compact, 'mobile-select--clearable': canClear, 'mobile-select--inline-clear': inlineClear }">
    <MobilePickerTrigger
      :id="triggerId"
      class="mobile-select__control"
      :data-mobile-popup="anchorMenu ? 'select' : undefined"
      :class="{ 'mobile-select__control--pill': pill }"
      :value="displayValue"
      :placeholder="placeholder"
      :compact="compact" :icon-only="iconOnly" :trailing-action="canClear && !inlineClear"
      :expanded="visible"
      :disabled="disabled"
      :label="label"
      :invalid="invalid"
      :described-by="describedBy"
      :description="displayValue ? `当前选项：${displayValue}` : undefined"
      :aria-controls="visible ? dialogId : undefined"
      @click="open"
    />

    <MobileAction v-if="canClear" class="mobile-select__clear" :class="{ 'mobile-select__clear--separate': inlineClear }" variant="icon"
      :aria-label="clearLabel || '清除' + label + '筛选'" @click="clearSelection">
      <MobileIcon name="close" size="16px" tone="muted" aria-hidden="true" />
    </MobileAction>

    <MobileBottomSheet
      v-model="visible"
      :title="label"
      close-label="关闭选择"
      root-portal
      compact-title
      material="glass"
      :z-index="180"
      :trigger-id="triggerId"
      opening="stretch"
      :anchored="anchorMenu"
      :dialog-id="dialogId"
      :body-height="optionHeight"
      :keyboard-height="keyboardHeight"
      initial-focus=".mobile-select__option--selected"
      @after-enter="measureOptions"
    >
      <template v-if="searchEnabled" #toolbar>
        <MobileSearch
          v-model="query"
          class="mobile-select__search"
          :name="`${triggerId}-query`"
          :label="`搜索${label}的选项`"
          placeholder="搜索选项…"
          action-label=""
          live
          :debounce="0"
          @search="filterQuery = $event"
          fit-keyboard
          @keyboard="keyboardHeight = $event"
        />
      </template>
      <view :id="optionListId" class="mobile-select__option-list">
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
          v-for="choice in choices"
          :key="choice.id"
          :disabled="choice.disabled"
          class="mobile-action mobile-select__option"
          :class="{
            'mobile-select__option--selected': checkable && choice.id === model,
          }"
          role="button"
          :tabindex="choice.disabled ? -1 : 0"
          :aria-pressed="checkable && choice.id === model"
          hover-class="mobile-action--pressed"
          @click="choose(choice.id)"
        >
          <text class="mobile-select__option-label" :class="{ 'mobile-select__option-label--selected': checkable && choice.id === model }">{{ choice.name }}</text>
          <MobileIcon
            v-if="checkable && choice.id === model"
            class="mobile-select__tick" name="check"
            size="20px"
            color="var(--mobile-workspace-accent, #0f6b5b)"
            aria-hidden="true"
          />
        </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          v-for="(choice,index) in choices"
          data-glass-item="" :style="{ '--glass-i':index }"
          :key="choice.id"
          :disabled="choice.disabled"
          class="mobile-action mobile-select__option"
          :class="{
            'mobile-select__option--selected': checkable && choice.id === model,
          }"
          role="button"
          :tabindex="choice.disabled ? -1 : 0"
          :aria-pressed="checkable && choice.id === model"
          hover-class="mobile-action--pressed"
          @click="choose(choice.id)"
          @keydown="preventActionKey"
          @keyup="activateActionKey($event, () => choose(choice.id))"
        >
          <text>{{ choice.name }}</text>
          <MobileIcon
            v-if="checkable && choice.id === model"
            class="mobile-select__tick" name="check"
            size="20px"
            aria-hidden="true"
          />
        </button>
<!-- #endif -->
        <text
          v-if="!choices.length"
          class="mobile-select__empty"
          role="status"
          >{{ query ? "没有匹配的选项" : "暂无可选项" }}</text
        >
      </view>
    </MobileBottomSheet>
  </view>
</template>

<style scoped lang="scss">
.mobile-select__control.mobile-select__control--pill {
  min-height: 52px;
  padding-left: 16px;
  padding-right: 16px;
  border-width: 0;
  border-radius: 24px;
  background-color: var(--mobile-workspace-surface, #fff);
  font-size: var(--mobile-type-body, 16px);
}
.mobile-select { min-width: 0; }
.mobile-select--clearable { position: relative; }
.mobile-select--inline-clear { display:flex; flex-direction:row; align-items:center; gap:var(--mobile-space-1); }
.mobile-select__clear.mobile-action {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: var(--mobile-touch-min, 44px);
  min-width: var(--mobile-touch-min, 44px);
  min-height: var(--mobile-touch-min, 44px);
  margin: 0;
  padding: 0;
  border-radius: var(--mobile-control-radius, 12px);
}
.mobile-select__clear--separate.mobile-action { position:relative; flex-shrink:0; }
/* #ifdef H5 */
.mobile-select__clear.mobile-action:focus-visible { outline-offset: -3px; }
/* #endif */
.mobile-select--compact {
  /* #ifndef APP */
  width: fit-content;
  max-width: 100%;
  /* #endif */
  /* #ifdef APP */
  align-self: center;
  /* #endif */
}

.mobile-select__option-list {
  padding: var(--mobile-select-options-top, 0px) max(var(--mobile-space-4, 16px), var(--mobile-safe-right, 0px)) var(--mobile-space-2, 8px)
    max(var(--mobile-space-4, 16px), var(--mobile-safe-left, 0px));
  color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong, #172033)));
  font-family: var(--tms-font-family, var(--smis-font-family, sans-serif));
}

.mobile-select__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mobile-space-3, 12px);
  min-height: max(48px, var(--mobile-touch-min, 44px));
  width: 100%;
  padding: var(--mobile-space-2, 8px) var(--mobile-space-3, 12px);
  border-top: var(--mobile-select-option-border-width, 1px) solid var(--mobile-workspace-line, var(--tms-line-subtle, var(--smis-line-subtle)));
  font-size: var(--mobile-type-action, 15px);
  line-height: 1.35;
  /* #ifndef APP */
  text-align: start;
  /* #endif */
  white-space: normal;
  overflow-wrap: anywhere;
}

/* #ifndef APP && VUE3-VAPOR */
// The sheet header already separates the option group from the title.
.mobile-select__option:first-child {
  border-top-width: 0;
}
/* #endif */

.mobile-select__option--selected {
  border-radius: var(--mobile-control-radius, 10px);
  color: var(--mobile-workspace-accent, var(--tms-primary-strong, var(--smis-primary-strong)));
  background: var(--mobile-workspace-accent-surface, var(--tms-primary-soft, var(--smis-primary-soft)));
  font-weight: var(--mobile-font-semibold, 650);
}

.mobile-select__option:focus-visible {
  outline-offset: -3px;
}
.mobile-select__empty {
  /* #ifndef APP */
  display: block;
  /* #endif */
  padding: var(--mobile-space-3, 12px);
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted)));
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-select__option-list {
  padding-top: var(--mobile-select-options-top, 0px);
  padding-bottom: 8px;
  padding-left: var(--mobile-page-inset-left, 16px);
  padding-right: var(--mobile-page-inset-right, 16px);
}
.mobile-action.mobile-select__option {
  min-height: calc(52px - var(--mobile-select-option-border-width, 1px));
  border-top-width: var(--mobile-select-option-border-width, 1px);
  padding-top: 0;
  padding-bottom: 0;
  border-color: var(--mobile-workspace-line, #dbe4df);
}
.mobile-action.mobile-select__option--selected {
  background-color: var(--tms-primary-soft, #e6f1ed);
}
.mobile-select__option-label { color: var(--mobile-workspace-ink, #172033); }
.mobile-select__option-label--selected { color: var(--mobile-workspace-accent, #0f6b5b); font-weight: 650; }
/* #endif */
</style>
