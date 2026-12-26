<script setup lang="ts">
import MobileAction from "./MobileAction.vue";
import { useControlGlass } from "../display-settings";
import { computed, getCurrentInstance, nextTick, ref, watch } from "vue";
import { activateActionKey, preventActionKey } from "../action-keyboard";
import MobileBottomSheet from "./MobileBottomSheet.vue";
import MobileSelectionMark from "./MobileSelectionMark.vue";
import MobileIcon from "./MobileIcon.vue";
import MobilePickerTrigger from "./MobilePickerTrigger.vue";
import MobileSearch from "./MobileSearch.vue";
import { searchTerms } from "../search-terms";
// #ifdef H5
import { revealSheetItem } from "../overlay-focus";
// #endif

defineOptions({ options: { styleIsolation: "shared" } });

const props = withDefaults(defineProps<{
  options: readonly { id: string; name: string; group?: string; disabled?: boolean }[];
  label: string;
  placeholder: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  field?: string;
  compact?: boolean;
  anchored?: boolean;
  pill?: boolean;
  inlineLabel?: boolean;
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
// #ifdef APP && VUE3-VAPOR
import { stretchRows } from "../glass-select-motion";
// #endif
const menuFrame = ref<{ reveal: number; out: number; trigger: string }>();
const query = ref("");
const filterQuery = ref("");
const keyboardHeight = ref(0);
const measuredHeight = ref<number>();
// Compact action menus keep their emit-only behaviour until the host supplies a selection.
const checkable = computed(() => !props.compact || Boolean(model.value));
const canClear = computed(() => props.clearable && !props.disabled && Boolean(model.value));
const inlineClear = computed(() => canClear.value && (props.compact || props.iconOnly));
const availableOptions = computed(() => props.clearable && checkable.value ? props.options.filter(option => option.id !== "") : props.options);
const searchEnabled = computed(() => !!props.searchPlaceholder || availableOptions.value.length > 8);
// Search defaults to the keyboard-aware sheet. Only opt in to a floating search
// when the host requests it. MobileSheetFrame checks the available space.
const anchoredSearch = computed(() => {
  // #ifdef H5
  return props.anchored === true && !!props.searchPlaceholder && !keyboardHeight.value
  // #endif
  // #ifndef H5
  return false
  // #endif
})
const glass = useControlGlass();
const anchorMenu = computed(() => (props.anchored ?? (glass.value && !props.compact && !props.iconOnly))
  && (!searchEnabled.value || anchoredSearch.value) && availableOptions.value.length > 0);
const displayValue = computed(() =>
  props.compact
    ? undefined
    : availableOptions.value.find((option) => option.id === model.value)?.name,
);
const choices = computed(() => {
  const search = searchTerms(filterQuery.value);
  return search
    ? availableOptions.value.filter(option => search(option.name, option.group))
    : availableOptions.value;
});
// Measure the real wrapper. A field label and a nested trigger may share
// business identifiers across repeated rows.
const anchorId = 'mobile-select-anchor-' + uid
const anchorTouch = ref<{ x: number; y: number }>()
// #ifdef APP-HARMONY
watch(visible, open => { if (!open) anchorTouch.value = undefined })
// #endif
function rememberTouch(event: TouchEvent) {
  // #ifdef APP-HARMONY
  if (visible.value || !anchorMenu.value) return
  const point = event.touches[0]
  anchorTouch.value = point ? { x: point.clientX, y: point.clientY } : undefined
  // #endif
}
const sheetTrigger = computed(() => {
  // #ifdef APP-HARMONY
  if (anchorMenu.value) return anchorId
  // #endif
  return triggerId.value
})
const optionHeight = computed(() =>
  // #ifdef APP-HARMONY
  anchorMenu.value && glass.value ? Math.min(364, Math.max(measuredHeight.value || 0, choices.value.length * 44 + 12)) :
  // #endif
  // Filtering must not move the search field under the user’s finger. The sheet
  // still shrinks to the available viewport when the keyboard opens.
  searchEnabled.value && glass.value ? 364 : Math.min(364, measuredHeight.value ?? Math.max(choices.value.length, 1) * 48),
);

function measureOptions() {
  if (!visible.value || (searchEnabled.value && glass.value)) return;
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

// Reveal once, after the sheet and any async choices have mounted. Never
// take the list back from someone who has started searching or scrolling.
// Uni H5 re-registers event listeners when a button's id changes. Use the
// selected class in its own list there, and reserve ids for scroll-into-view.
let selectedRowId: string | undefined;
// #ifndef H5
selectedRowId = "mobile-select-current-" + uid;
// #endif
const scrollTarget = ref("");
const entered = ref(false);
let revealPending = false;
function stopReveal() {
  revealPending = false;
  scrollTarget.value = "";
}
function afterEnter() {
  measureOptions();
  entered.value = true;
}
watch([entered, choices, model], () => {
  if (!visible.value || !entered.value || !revealPending) return;
  if (query.value || !checkable.value) return stopReveal();
  if (!choices.value.some(choice => choice.id === model.value)) return;
  revealPending = false;
  // #ifdef H5
  const row = document.getElementById(optionListId.value)
    ?.querySelector<HTMLElement>(".mobile-select__option--selected");
  if (row) revealSheetItem(row);
  // #endif
  // #ifndef H5
  scrollTarget.value = selectedRowId ?? "";
  // #endif
}, { flush: "post" });
watch(query, value => { if (value) stopReveal(); });

function open() {
  if (props.disabled) return;
  entered.value = false;
  scrollTarget.value = "";
  revealPending = true;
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

// #ifdef H5
import { createSelectTypeahead } from "../select-typeahead";

const typing = createSelectTypeahead();
const enabledOptions = computed(() => choices.value.filter(choice => !choice.disabled));
watch(visible, () => typing.reset());
function findByKey(event: KeyboardEvent, current: string) {
  // Action-only triggers can execute commands. Never invoke them by typing.
  if (searchEnabled.value || !anchorMenu.value || props.compact || props.iconOnly || event.key.length !== 1) return;
  const enabled = enabledOptions.value;
  const index = typing.find(enabled.map(choice => choice.name), enabled.findIndex(choice => choice.id === current),
    event.key, Date.now());
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  return enabled[index];
}
function optionButtons() {
  // Uni may expose a metadata object as currentTarget. Use the portalled list.
  const list = document.getElementById(optionListId.value);
  return list ? Array.from(list.querySelectorAll<HTMLElement>(".mobile-select__option:not([disabled])")) : [];
}
// #endif

function triggerKey(event: KeyboardEvent) {
  // #ifdef H5
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || props.disabled || visible.value) return;
  if ((event.key === "Delete" || event.key === "Backspace") && canClear.value) {
    event.preventDefault();
    typing.reset();
    clearSelection();
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    open();
  } else if (anchorMenu.value && (event.key === "Home" || event.key === "End")) {
    event.preventDefault();
    open();
    void nextTick(() => {
      if (!visible.value) return;
      const rows = optionButtons();
      rows[event.key === "Home" ? 0 : rows.length - 1]?.focus();
    });
  } else {
    const match = findByKey(event, model.value);
    if (match && match.id !== model.value) choose(match.id);
  }
  // #endif
}

function moveOption(event: KeyboardEvent) {
  // #ifdef H5
  if (event.isComposing || event.ctrlKey || event.metaKey || !visible.value) return;
  const options = optionButtons();
  if (!options.length) return;
  const current = options.indexOf(document.activeElement as HTMLElement);
  const last = options.length - 1;
  if (event.altKey) {
    if (event.key === "ArrowUp" && current >= 0) {
      event.preventDefault();
      options[current].click();
    }
    return;
  }
  let next: number;
  if (event.key === "Home" || event.key === "PageUp") next = 0;
  else if (event.key === "End" || event.key === "PageDown") next = last;
  else if (event.key === "ArrowDown") next = (current + 1) % options.length;
  else if (event.key === "ArrowUp") next = current <= 0 ? last : current - 1;
  else {
    const enabled = enabledOptions.value;
    const match = findByKey(event, enabled[current]?.id ?? "");
    if (!match) return;
    next = enabled.indexOf(match);
  }
  event.preventDefault();
  options[next]?.focus();
  // #endif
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
  <view class="mobile-select" :id="anchorId" @touchstart="rememberTouch" :class="{ 'mobile-select--compact': compact, 'mobile-select--clearable': canClear, 'mobile-select--inline-clear': inlineClear }">
    <MobilePickerTrigger
      :id="triggerId"
      class="mobile-select__control"
      :style="menuFrame ? { transform: menuFrame.trigger } : undefined"
      :data-mobile-popup="anchorMenu ? 'select' : undefined"
      :class="{ 'mobile-select__control--pill': pill }"
      :value="displayValue"
      :placeholder="placeholder"
      :compact="compact" :icon-only="iconOnly" :trailing-action="canClear && !inlineClear && !(anchorMenu && visible)"
      :expanded="visible"
      :disabled="disabled"
      :label="label"
      :inline-label="inlineLabel && !compact && !iconOnly"
      :invalid="invalid"
      :described-by="describedBy"
      :description="displayValue ? `当前选项：${displayValue}` : undefined"
      :aria-controls="visible ? dialogId : undefined"
      @keydown.capture="triggerKey"
      @click="open"
    />

    <MobileAction v-if="canClear && !(anchorMenu && visible)" class="mobile-select__clear" :class="{ 'mobile-select__clear--separate': inlineClear }" variant="icon"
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
      :trigger-id="sheetTrigger"
      :anchor-touch="anchorTouch"
      opening="stretch"
      :anchored="anchorMenu"
      :picker="!anchorMenu"
      :dialog-id="dialogId"
      :body-height="optionHeight"
      :body-scroll-target="scrollTarget"
      :keyboard-height="keyboardHeight"
      initial-focus=".mobile-select__option--selected"
      @menu-frame="menuFrame = $event"
      @after-enter="afterEnter"
    >
      <template v-if="searchEnabled" #toolbar>
        <MobileSearch liquid
          v-model="query"
          class="mobile-select__search"
          :name="`${triggerId}-query`"
          :label="`搜索${label}的选项`"
          :placeholder="searchPlaceholder || '搜索选项…'"
          action-label=""
          live
          :debounce="0"
          @search="filterQuery = $event"
          fit-keyboard
          @keyboard="keyboardHeight = $event"
        />
      </template>
      <view :id="optionListId" class="mobile-select__option-list" :class="{ 'mobile-select__option-list--short': anchorMenu && glass }"
        @touchstart="stopReveal" @keydown.capture="moveOption"
      >
        <!-- #ifdef APP && VUE3-VAPOR -->
        <template v-for="(choice, index) in choices" :key="choice.id">
          <text v-if="choice.group && (!index || choices[index - 1].group !== choice.group)" class="mobile-select__group">{{ choice.group }}</text>
          <MobileAction
            :id="checkable && choice.id === model ? selectedRowId : undefined"
            :style="menuFrame ? stretchRows(menuFrame.reveal, index, menuFrame.out) : undefined"
            :disabled="choice.disabled"
            class="mobile-action mobile-select__option"
            :class="{
              'mobile-select__option--selected': checkable && choice.id === model,
              'mobile-select__option--glass': glass,
              'mobile-select__option--short': glass && anchorMenu,
            }"
            role="button"
            :tabindex="choice.disabled ? -1 : 0"
            :aria-pressed="checkable && choice.id === model"
            hover-class="mobile-action--pressed"
            @click="choose(choice.id)"
          >
            <text class="mobile-select__option-label" :class="{ 'mobile-select__option-label--selected': checkable && choice.id === model, 'mobile-select__option-label--glass': glass && checkable && choice.id === model }">{{ choice.name }}</text>
            <MobileSelectionMark v-if="checkable" :selected="choice.id === model" />
          </MobileAction>
        </template>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
        <template v-for="(choice, index) in choices" :key="choice.id">
          <text v-if="choice.group && (!index || choices[index - 1].group !== choice.group)" class="mobile-select__group">{{ choice.group }}</text>
          <button
            :id="checkable && choice.id === model ? selectedRowId : undefined"
            data-glass-item="" :style="{ '--glass-i':index }"
            :aria-disabled="choice.disabled || undefined"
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
            <text class="mobile-select__option-label">{{ choice.name }}</text>
            <MobileSelectionMark v-if="checkable" :selected="choice.id === model" />
          </button>
        </template>
<!-- #endif -->
        <text
          v-if="!choices.length"
          class="mobile-select__empty"
          role="status"
          >{{ query ? emptyLabel || "没有匹配的选项" : "暂无可选项" }}</text
        >
      </view>
    </MobileBottomSheet>
  </view>
</template>

<style scoped lang="scss">
.mobile-select__group {
  /* #ifndef APP */
  display:block;
  /* #endif */
  padding:12px 12px 4px; font-size:13px; font-weight:600; color:var(--mobile-workspace-muted); }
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
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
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

.mobile-select__option-label { flex:1; min-width:0; }
/* #ifdef APP */
.mobile-select__option-label { word-break: break-all; }
/* #endif */
/* #ifndef APP */
.mobile-select__option-label { overflow-wrap:anywhere; }
.mobile-select__option:focus-visible {
  outline-offset: -3px;
}
/* #endif */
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
/* #ifdef APP-HARMONY */
.mobile-select__option-list--short { padding: 6px; }
/* #endif */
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
.mobile-action.mobile-select__option--glass {
  border-top-width: 0;
  border-radius: 16px;
}
.mobile-action.mobile-select__option--glass.mobile-select__option--selected {
  background-color: var(--glass-option-highlight, rgba(0,0,0,.08));
}
/* #ifdef APP-HARMONY */
.mobile-action.mobile-select__option--short { min-height: 44px; }
/* #endif */
.mobile-select__option-label { color: var(--mobile-workspace-ink, #172033); }
.mobile-select__option-label--selected { color: var(--mobile-workspace-accent, #0f6b5b); font-weight: 650; }
.mobile-select__option-label--glass { color: var(--mobile-workspace-ink, #172033); font-weight: 600; }
/* #endif */
</style>
