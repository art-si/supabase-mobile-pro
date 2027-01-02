<script setup lang="ts">
import MobileAction from "../../actions/MobileAction/index.vue";
import { useControlGlass } from "../../../stores/appearance/display-settings";
import { computed, getCurrentInstance, nextTick, onScopeDispose, ref, watch } from "vue";
import { activateActionKey, preventActionKey } from "../../../utils/forms/action-keyboard";
import MobileBottomSheet from "../../overlays/MobileBottomSheet/index.vue";
import MobileListFooter from "../../feedback/MobileListFooter/index.vue";
import MobileLoadError from "../../feedback/MobileLoadError/index.vue";
import MobileSelectionMark from "../MobileSelectionMark/index.vue";
import MobileCheckMark from "../MobileCheckMark/index.vue";
import MobileIcon from "../../base/MobileIcon/index.vue";
import MobilePickerTrigger from "../../pickers/MobilePickerTrigger/index.vue";
import MobileSearch from "../../navigation/MobileSearch/index.vue";
import { searchTerms } from "../../../utils/forms/search-terms";
import { useOptionReload } from "../../../composables/lists/option-reload";
import { glassSelectResults, type SelectOption, type SelectResult } from "../../../utils/forms/select-typeahead";
// #ifdef H5
import { inActiveOverlay, revealSheetItem } from "../../../composables/overlays/overlay-focus";
// #endif

defineOptions({ options: { styleIsolation: "shared" } });

const props = withDefaults(defineProps<{
  options: readonly SelectOption[];
  label: string;
  placeholder: string;
  searchPlaceholder?: string;
  reloadOptions?: () => Promise<void>;
  emptyLabel?: string;
  noMatchesLabel?: string;
  field?: string;
  compact?: boolean;
  anchored?: boolean;
  compactRows?: boolean;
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
import { stretchRows } from "../../../utils/glass/motion/glass-select-motion";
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
// An empty field without a refresh action has nothing to open. Preserve existing
// selections, prerequisite placeholders, and the trigger while a sheet is open.
const inlineEmpty = computed(() => !!props.emptyLabel && !availableOptions.value.length &&
  !model.value && !visible.value && !props.disabled && !props.reloadOptions &&
  !props.compact && !props.iconOnly && !props.inlineLabel);
const emptyText = computed(() => {
  if (!availableOptions.value.length && props.emptyLabel) return props.emptyLabel;
  return query.value ? props.noMatchesLabel || "没有匹配的选项" : "暂无可选项";
});
const searchEnabled = computed(() => !!props.searchPlaceholder || availableOptions.value.length > 8);
const glass = useControlGlass();
const triggerPill = computed(() => {
  // The web glass rule overrides the ordinary pill for a single value.
  // Keep the taller two-part row and let MobilePickerTrigger size the lens.
  // #ifdef APP && VUE3-VAPOR
  if (glass.value && !props.inlineLabel && !props.compact && !props.iconOnly) return false;
  // #endif
  return props.pill;
});
const glassSearch = computed(() => props.anchored === true && !!props.compactRows && !!props.searchPlaceholder && glass.value);
// Search defaults to the keyboard-aware sheet. Only opt in to a floating search
// when the host requests it. Keep the same native toolbar mounted as the IME
// appears. MobileBottomSheet moves the panel above the keyboard in place.
const anchoredSearch = computed(() => {
  // #ifdef APP-HARMONY || APP-ANDROID
  return glassSearch.value
  // #endif
  // #ifdef H5
  return props.anchored === true && !!props.searchPlaceholder && !keyboardHeight.value
  // #endif
  // #ifndef H5 || APP-HARMONY || APP-ANDROID
  return false
  // #endif
})
const anchorMenu = computed(() => (props.anchored ?? (glass.value && !props.compact && !props.iconOnly))
  && (!searchEnabled.value || anchoredSearch.value) && availableOptions.value.length > 0);
// A searchable picker uses the full GlassSheet header even when its trigger
// requests an anchor. Filtering and the keyboard must not change its layout.
const searchDrawer = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return glass.value && searchEnabled.value && !anchorMenu.value && !glassSearch.value;
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return false;
  // #endif
});
// #ifdef APP-HARMONY || APP-ANDROID
let keyboardClose: ReturnType<typeof setTimeout> | undefined
function cancelKeyboardClose() { clearTimeout(keyboardClose) }
onScopeDispose(cancelKeyboardClose)
watch(visible, cancelKeyboardClose)
// #endif
function fitSearchKeyboard(height: number) {
  // #ifdef APP-HARMONY || APP-ANDROID
  cancelKeyboardClose()
  if (anchoredSearch.value) {
    if (!visible.value) return
    // Blur can arrive on touch-down. Do not move the option out from
    // under a finger before click, or interrupt a subsequent IME resize.
    if (keyboardHeight.value > 0 && height === 0) {
      keyboardClose = setTimeout(() => { keyboardHeight.value = 0 }, 200)
      return
    }
  }
  // #endif
  keyboardHeight.value = height
}
const selectedOption = computed(() => props.compact ? undefined : availableOptions.value.find(item => item.id === model.value));
const displayValue = computed(() => {
  const option = selectedOption.value;
  return option?.secondaryLabel ? option.name + " · " + option.secondaryLabel : option?.name;
});
const choices = computed<readonly SelectResult[]>(() => {
  if (glassSearch.value) return glassSelectResults(availableOptions.value, filterQuery.value);
  const search = searchTerms(filterQuery.value);
  return search
    ? availableOptions.value.filter(option => search(option.name, option.secondaryLabel, option.group))
    : availableOptions.value;
});
const enabledOptions = computed(() => choices.value.filter(choice => !choice.disabled));
const pageSize = 32;
const optionLimit = ref(pageSize);
const renderedChoices = computed(() => choices.value.slice(0, optionLimit.value));
function includeChoice(id: string | null | undefined) {
  if (!id) return;
  const index = choices.value.findIndex(choice => choice.id === id);
  if (index >= optionLimit.value) optionLimit.value = Math.ceil((index + 1) / pageSize) * pageSize;
}
function moreOptions() {
  if (optionLimit.value < choices.value.length) optionLimit.value += pageSize;
}
watch([visible, filterQuery], () => {
  optionLimit.value = pageSize;
  if (visible.value && !filterQuery.value) includeChoice(model.value);
}, { flush: "sync" });
const { reloading, reloadError, reload } = useOptionReload(visible, props, () => {
  optionLimit.value = pageSize;
  includeChoice(model.value);
});
// A touch opens the panel with just a tick. A query or arrow key starts
// highlighting, without moving the input's focus into the result rows.
const highlight = ref<string | null>();
const activeOption = computed(() => glassSearch.value && highlight.value !== null
  ? enabledOptions.value.find(item => item.id === highlight.value) ?? enabledOptions.value[0]
  : undefined);
function optionId(choice: SelectResult) {
  return optionListId.value + "-" + choice.id;
}
watch(filterQuery, () => { highlight.value = undefined; }, { flush: "sync" });
function confirmSearch() {
  // MobileSearch commits pending composition and v-model before selection.
  void nextTick(() => {
    if (visible.value && activeOption.value) choose(activeOption.value.id);
  });
}
// Measure the real wrapper. A field label and a nested trigger may share
// business identifiers across repeated rows.
const anchorId = 'mobile-select-anchor-' + uid
const anchorTouch = ref<{ x: number; y: number }>()
const touchOpen = ref(false);
function rememberPointer(event: PointerEvent) {
  // #ifdef H5
  if (!visible.value) touchOpen.value = event.pointerType === "touch";
  // #endif
}
// #ifdef APP-HARMONY || APP-ANDROID
watch(visible, open => { if (!open) anchorTouch.value = undefined })
// #endif
function rememberTouch(event: TouchEvent) {
  if (!visible.value && glassSearch.value) touchOpen.value = true;
  // #ifdef APP-HARMONY || APP-ANDROID
  if (visible.value || !anchorMenu.value) return
  const point = event.touches[0]
  anchorTouch.value = point ? { x: point.clientX, y: point.clientY } : undefined
  // #endif
}
const sheetTrigger = computed(() => {
  // #ifdef APP-HARMONY || APP-ANDROID
  if (anchorMenu.value) return anchorId
  // #endif
  return triggerId.value
})
// Native menus can open before the list is measurable. Include the second
// line and each group header in the initial fit, then allow for wrapped text.
const shortListHeight = computed(() => {
  const plain = props.compactRows ? 40 : 44;
  const estimate = choices.value.reduce((height, row, index, rows) => {
    const heading = row.group && (!index || row.group !== rows[index - 1].group);
    return height + (row.secondaryLabel ? 56 : plain) + (heading ? 36 : 0);
  }, 12);
  return Math.min(364, Math.max(measuredHeight.value || 0, estimate));
});
const optionHeight = computed(() =>
  // #ifdef APP-HARMONY || APP-ANDROID
  glassSearch.value && !keyboardHeight.value ? searchListHeight.value :
  anchorMenu.value && !searchEnabled.value && glass.value ? shortListHeight.value :
  // #endif
  // Filtering must not move the search field under the user’s finger. The sheet
  // still shrinks to the available viewport when the keyboard opens.
  searchEnabled.value && glass.value ? 364 : Math.min(364, measuredHeight.value ?? Math.max(choices.value.length, 1) * 48),
);
// The header stays pinned while the scrollable list shrinks to filtered rows.
const searchListHeight = computed(() => {
  const rows = choices.value;
  if (!rows.length) return 68 + 6;
  const groups = rows.filter((item, i) => item.group && (!i || item.group !== rows[i - 1].group)).length;
  const secondaryRows = rows.filter(item => item.secondaryLabel).length;
  const estimate = rows.length * 40 + secondaryRows * 24 + groups * 28;
  return Math.min(288, secondaryRows ? measuredHeight.value ?? estimate : estimate) + 6;
});

function measureOptions() {
  if (!visible.value) return;
  if (searchEnabled.value && glass.value) {
    if (!glassSearch.value || !choices.value.some(row => !!row.secondaryLabel)) return;
    measuredHeight.value = undefined;
  }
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
  // #ifdef H5
  // A retained portal can finish reopening after the browser has restored
  // focus to the trigger. Only reclaim that focus on a touch-opened search.
  if (visible.value && glassSearch.value && touchOpen.value) {
    const panel = document.getElementById(dialogId.value);
    const trigger = document.getElementById(triggerId.value);
    if (panel && inActiveOverlay(panel) && (document.activeElement === trigger || document.activeElement === document.body))
      panel.focus({ preventScroll: true });
  }
  // #endif
}
watch([entered, choices, model], async () => {
  if (!visible.value || !entered.value || !revealPending) return;
  if (query.value || !checkable.value) return stopReveal();
  if (!choices.value.some(choice => choice.id === model.value)) return;
  includeChoice(model.value);
  await nextTick();
  if (!visible.value || !revealPending) return;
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
  if (props.disabled || inlineEmpty.value) return;
  entered.value = false;
  scrollTarget.value = "";
  revealPending = true;
  query.value = "";
  filterQuery.value = "";
  highlight.value = touchOpen.value ? null : model.value;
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
import { createSelectTypeahead } from "../../../utils/forms/select-typeahead";
import { elementOf, type ElementTarget } from "../../../composables/forms/form-focus";

// Uni H5 template key events only carry key and code. Bind to each actual
// element so modifiers and IME state survive the sheet's portal and remounts.
function bindKeys(handler: (event: KeyboardEvent) => void, capture = false) {
  const root = ref<ElementTarget>();
  watch(root, (target, _, cleanup) => {
    const node = elementOf(target);
    node?.addEventListener("keydown", handler, capture);
    cleanup(() => node?.removeEventListener("keydown", handler, capture));
  }, { flush: "post" });
  return root;
}
const triggerRoot = bindKeys(triggerKey, true);
const searchRoot = bindKeys(searchKey);
const optionsRoot = bindKeys(moveOption, true);

const typing = createSelectTypeahead();
watch(visible, () => typing.reset());
function findByKey(event: KeyboardEvent, current: string) {
  // Action-only triggers can execute commands. Never invoke them by typing.
  if (!anchorMenu.value || props.compact || props.iconOnly || event.key.length !== 1 ||
      event.altKey || event.ctrlKey || event.metaKey) return;
  if (searchEnabled.value && (!glassSearch.value || visible.value)) return;
  // Closed searchable triggers search all options, even after a filtered pick.
  const enabled = glassSearch.value ? availableOptions.value.filter(item => !item.disabled) : enabledOptions.value;
  const index = typing.find(enabled, enabled.findIndex(choice => choice.id === current),
    event.key, Date.now());
  if (index < 0) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  return enabled[index];
}
function optionButtons() {
  // Uni may expose a metadata object as currentTarget. Use the portalled list.
  const list = document.getElementById(optionListId.value);
  return list ? Array.from(list.querySelectorAll<HTMLElement>(".mobile-select__option:not([disabled])")) : [];
}
watch(activeOption, item => {
  if (!visible.value || !item) return;
  const row = document.getElementById(optionId(item));
  // Arrow and page keys move only enough to reveal the active option.
  if (row) revealSheetItem(row, "nearest");
}, { flush: "post" });

function nextOption(event: KeyboardEvent, current: number, count: number, field: boolean) {
  const key = event.key;
  if (key === "PageUp" || (!field && key === "Home") || (event.metaKey && key === "ArrowUp")) return 0;
  if (key === "PageDown" || (!field && key === "End") || (event.metaKey && key === "ArrowDown")) return count - 1;
  const appleControl = event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey &&
    /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  if (key === "ArrowDown" || (appleControl && key === "n")) return (current + 1) % count;
  if (key === "ArrowUp" || (appleControl && key === "p")) return current <= 0 ? count - 1 : current - 1;
}

function searchKey(event: KeyboardEvent) {
  if (!glassSearch.value || !visible.value || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
  if (event.altKey && event.key === "ArrowUp") {
    event.preventDefault();
    if (activeOption.value) confirmSearch();
    else visible.value = false;
    return;
  }
  const enabled = enabledOptions.value;
  if (!enabled.length) return;
  const current = activeOption.value ? enabled.indexOf(activeOption.value) : -1;
  const next = nextOption(event, current, enabled.length, true);
  if (next === undefined) return;
  event.preventDefault();
  includeChoice(enabled[next].id);
  highlight.value = enabled[next].id;
}

function triggerKey(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || props.disabled || visible.value) return;
  touchOpen.value = false;
  if ((event.key === "Delete" || event.key === "Backspace") && canClear.value) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    typing.reset();
    clearSelection();
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    open();
  } else if (anchorMenu.value && (event.key === "Home" || event.key === "End")) {
    event.preventDefault();
    open();
    const list = enabledOptions.value;
    const target = list[event.key === "Home" ? 0 : list.length - 1];
    includeChoice(target?.id);
    if (glassSearch.value) {
      highlight.value = target?.id;
      return;
    }
    void nextTick(() => {
      if (!visible.value) return;
      const rows = optionButtons();
      rows[event.key === "Home" ? 0 : rows.length - 1]?.focus();
    });
  } else {
    const match = findByKey(event, model.value);
    if (match && match.id !== model.value) choose(match.id);
  }
}

function moveOption(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || !visible.value) return;
  const options = optionButtons();
  if (!options.length) return;
  const current = options.indexOf(document.activeElement as HTMLElement);
  const enabled = enabledOptions.value;
  if (event.altKey && event.key === "ArrowDown") return;
  if (event.altKey && event.key === "ArrowUp") {
    event.preventDefault();
    if (current >= 0) options[current].click();
    else visible.value = false;
    return;
  }
  let next = nextOption(event, current, enabled.length, false);
  if (next === undefined) {
    const match = findByKey(event, enabled[current]?.id ?? "");
    if (!match) return;
    next = enabled.indexOf(match);
  }
  event.preventDefault();
  includeChoice(enabled[next]?.id);
  if (options[next]) options[next].focus();
  else void nextTick(() => { if (visible.value) optionButtons()[next]?.focus(); });
}
// #endif

function clearSelection() {
  if (!canClear.value || props.disabled || visible.value) return;
  choose("");
  // #ifdef H5
  void nextTick(() => document.getElementById(triggerId.value)?.focus({ preventScroll: true }));
  // #endif
}
</script>

<template>
  <view class="mobile-select" :id="anchorId" @touchstart="rememberTouch" :class="{ 'mobile-select--compact': compact, 'mobile-select--pill': pill, 'mobile-select--clearable': canClear, 'mobile-select--inline-clear': inlineClear }">
    <text v-if="inlineEmpty" :id="triggerId" class="mobile-select__hint" role="status">{{ emptyLabel }}</text>
    <MobilePickerTrigger v-else
      :id="triggerId"
      class="mobile-select__control"
      :style="menuFrame ? { transform: menuFrame.trigger } : undefined"
      :data-mobile-popup="anchorMenu ? 'select' : undefined"
      :class="{ 'mobile-select__control--pill': triggerPill }"
      :value="inlineLabel ? displayValue : selectedOption?.name"
      :secondary-label="inlineLabel ? undefined : selectedOption?.secondaryLabel"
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
      @pointerdown.capture="rememberPointer"
      ref="triggerRoot"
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
      :compact-title="!searchDrawer"
      :glass-controls="searchDrawer"
      :content-insets="searchDrawer"
      :initial-snap="searchDrawer ? 0.75 : undefined"
      material="glass"
      :z-index="180"
      :trigger-id="sheetTrigger"
      :anchor-touch="anchorTouch"
      opening="stretch"
      :anchored="anchorMenu"
      :anchored-search="glassSearch"
      :picker="!anchorMenu"
      :dialog-id="dialogId"
      :body-height="optionHeight"
      :body-scroll-target="scrollTarget"
      :refreshable="!!reloadOptions" :refreshing="reloading" @refresh="reload" @reach-bottom="moreOptions"
      :keyboard-height="keyboardHeight"
      :initial-focus="glassSearch ? (touchOpen ? ':scope' : '.mobile-select__search input') : '.mobile-select__option--selected'"
      @menu-frame="menuFrame = $event"
      @after-enter="afterEnter"
    >
      <template v-if="searchEnabled" #toolbar>
        <MobileSearch
          :data-glass-item="glassSearch ? '' : undefined"
          :liquid="!glassSearch"
          :clearable="!glassSearch"
          :separate-clear="searchDrawer"
          :menu-list="glassSearch ? optionListId : undefined"
          :menu-active="activeOption ? optionId(activeOption) : undefined"
          v-model="query"
          class="mobile-select__search"
          :name="`${triggerId}-query`"
          :label="glassSearch && searchPlaceholder ? searchPlaceholder : `搜索${label}的选项`"
          :placeholder="searchPlaceholder || '搜索选项…'"
          action-label=""
          live
          :debounce="0"
          @search="filterQuery = $event"
          ref="searchRoot"
          @submit="confirmSearch"
          fit-keyboard
          :clear-focus-active="visible && !disabled && !glassSearch"
          @keyboard="fitSearchKeyboard"
        />
        <view v-if="glassSearch" class="mobile-select__rule" aria-hidden="true" />
      </template>
      <MobileLoadError v-if="reloadError" inline title="选项未能刷新" message="请重试。" @retry="reload" />
      <view :id="optionListId" class="mobile-select__option-list" :role="glassSearch ? 'listbox' : undefined" :class="{ 'mobile-select__option-list--short': anchorMenu && glass, 'mobile-select__option-list--dense': compactRows && anchorMenu, 'mobile-select__option-list--search': glassSearch }"
        @touchstart="stopReveal" ref="optionsRoot"
      >
        <!-- #ifdef APP && VUE3-VAPOR -->
        <template v-for="(choice, index) in renderedChoices" :key="choice.id">
          <text v-if="choice.group && (!index || choices[index - 1].group !== choice.group)" class="mobile-select__group" :class="{ 'mobile-select__group--search': glassSearch }">{{ choice.group }}</text>
          <MobileAction
            :id="checkable && choice.id === model ? selectedRowId : undefined"
            :style="menuFrame ? stretchRows(menuFrame.reveal, glassSearch ? index + 1 : index, menuFrame.out) : undefined"
            :disabled="choice.disabled"
            class="mobile-action mobile-select__option"
            :class="{
              'mobile-select__option--selected': glassSearch ? choice.id === activeOption?.id : checkable && choice.id === model,
              'mobile-select__option--glass': glass,
              'mobile-select__option--short': glass && anchorMenu,
              'mobile-select__option--dense': compactRows && glass && anchorMenu,
            }"
            role="button"
            :tabindex="choice.disabled ? -1 : 0"
            :aria-pressed="checkable && choice.id === model"
            hover-class="mobile-action--pressed"
            @click="choose(choice.id)"
          >
            <!-- Keep plain values directly on styled Text nodes. Vapor otherwise creates unstyled nested spans. -->
            <view class="mobile-select__option-copy" :class="{ 'mobile-select__option-copy--stacked': !!choice.secondaryLabel }">
              <text v-if="choice.match" class="mobile-select__option-title"><text v-if="choice.match.before" class="mobile-select__muted">{{ choice.match.before }}</text>{{ choice.match.hit }}<text v-if="choice.match.after" class="mobile-select__muted">{{ choice.match.after }}</text></text>
              <text v-else class="mobile-select__option-title" :class="{ 'mobile-select__option-label--selected': checkable && choice.id === model, 'mobile-select__option-label--glass': glass && checkable && choice.id === model }">{{ choice.name }}</text>
              <text v-if="choice.secondaryMatch" class="mobile-select__option-secondary"><text v-if="choice.secondaryMatch.before" class="mobile-select__muted">{{ choice.secondaryMatch.before }}</text>{{ choice.secondaryMatch.hit }}<text v-if="choice.secondaryMatch.after" class="mobile-select__muted">{{ choice.secondaryMatch.after }}</text></text>
              <text v-else-if="choice.secondaryLabel" class="mobile-select__option-secondary">{{ choice.secondaryLabel }}</text>
            </view>
            <MobileSelectionMark v-if="checkable" :selected="choice.id === model" />
          </MobileAction>
        </template>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
        <template v-for="(choice, index) in renderedChoices" :key="choice.id">
          <text v-if="choice.group && (!index || choices[index - 1].group !== choice.group)" class="mobile-select__group"
            :class="{ 'mobile-select__group--search': glassSearch }" :data-glass-item="glassSearch ? '' : undefined"
            :style="glassSearch ? { '--glass-i':index + 1, '--glass-base':.55 } : undefined">{{ choice.group }}</text>
          <button
            :id="glassSearch ? optionId(choice) : checkable && choice.id === model ? selectedRowId : undefined"
            :data-highlighted="glassSearch && choice.id === activeOption?.id ? '' : undefined"
            data-glass-item="" :style="{ '--glass-i':glassSearch ? index + 1 : index }"
            :aria-disabled="choice.disabled || undefined"
            :disabled="choice.disabled"
            class="mobile-action mobile-select__option"
            :class="{
              'mobile-select__option--selected': checkable && choice.id === model,
            }"
            :role="glassSearch ? 'option' : 'button'"
            :tabindex="choice.disabled || glassSearch ? -1 : 0"
            :aria-pressed="glassSearch ? undefined : checkable && choice.id === model"
            :aria-selected="glassSearch ? choice.id === model : undefined"
            @mousemove="glassSearch && !choice.disabled && (highlight = choice.id)"
            hover-class="mobile-action--pressed"
            @click="choose(choice.id)"
            @keydown="preventActionKey"
            @keyup="activateActionKey($event, () => choose(choice.id))"
          >
            <view v-if="choice.secondaryLabel" class="mobile-select__option-copy">
              <text class="mobile-select__option-title"><template v-if="choice.match"><text v-if="choice.match.before" class="mobile-select__muted">{{ choice.match.before }}</text>{{ choice.match.hit }}<text v-if="choice.match.after" class="mobile-select__muted">{{ choice.match.after }}</text></template><template v-else>{{ choice.name }}</template></text>
              <text class="mobile-select__option-secondary"><template v-if="choice.secondaryMatch"><text v-if="choice.secondaryMatch.before" class="mobile-select__muted">{{ choice.secondaryMatch.before }}</text>{{ choice.secondaryMatch.hit }}<text v-if="choice.secondaryMatch.after" class="mobile-select__muted">{{ choice.secondaryMatch.after }}</text></template><template v-else>{{ choice.secondaryLabel }}</template></text>
            </view>
            <text v-else class="mobile-select__option-label"><template v-if="choice.match"><text v-if="choice.match.before" class="mobile-select__muted">{{ choice.match.before }}</text>{{ choice.match.hit }}<text v-if="choice.match.after" class="mobile-select__muted">{{ choice.match.after }}</text></template><template v-else>{{ choice.name }}</template></text>
            <MobileSelectionMark v-if="checkable && !(glass && anchorMenu)" :selected="choice.id === model" />
            <!-- #ifdef H5 -->
            <svg v-else-if="checkable && glassSearch && choice.id === model" aria-hidden="true" width="16" height="16"
              viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            <!-- #endif -->
            <MobileCheckMark v-else-if="checkable && searchEnabled && choice.id === model" size="16px" color="var(--mobile-workspace-ink, #171717)" />
          </button>
        </template>
<!-- #endif -->
        <text
          v-if="!choices.length"
          class="mobile-select__empty"
          :class="{ 'mobile-select__empty--search': glassSearch }"
          role="status"
          >{{ emptyText }}</text
        >
      </view>
      <MobileListFooter v-if="renderedChoices.length < choices.length" auto-load can-load-more
        :count="renderedChoices.length" :auto-load-key="renderedChoices.length" @more="moreOptions" />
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
/* #ifdef APP && VUE3-VAPOR */
.mobile-select { overflow: visible; }
/* #endif */
/* #ifdef H5 */
.mobile-select__option-list--dense.mobile-select__option-list {
  --mobile-glass-menu-row: 40px;
  font-family: var(--glass-anchor-font, inherit);
}
.mobile-select__option-list--dense .mobile-action.mobile-select__option {
  font-family: inherit;
  line-height: 1.5;
}
/* #endif */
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
.mobile-select__option-copy { display:flex; flex-direction:column; flex:1; min-width:0; }
.mobile-select__option-title, .mobile-select__option-secondary {
  white-space: normal;
  line-height: 1.4;
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
  /* #ifdef APP */
  word-break: break-all;
  /* #endif */
}
.mobile-select__option-secondary {
  margin-top: var(--mobile-space-1, 4px);
  color: var(--mobile-workspace-muted, #566174);
  font-size: var(--mobile-type-label, 13px);
  font-weight: 400;
}
/* #ifdef APP */
.mobile-select__option-label { word-break: break-all; }
/* #endif */
/* #ifndef APP */
.mobile-select__option-label { overflow-wrap:anywhere; }
.mobile-select__option:focus-visible {
  outline-offset: -3px;
}
/* #endif */
.mobile-select__hint {
  /* #ifdef APP && VUE3-VAPOR */
  // The empty value uses the H5 text line box, not a 40px editor.
  min-height: 24px;
  line-height: 1.5;
  /* #endif */
  font-size: var(--mobile-type-body, 16px);
  color: var(--mobile-workspace-muted);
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
/* #ifdef APP-HARMONY || APP-ANDROID */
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
/* #ifdef APP-HARMONY || APP-ANDROID */
.mobile-action.mobile-select__option--short { min-height: 44px; }
.mobile-action.mobile-select__option--dense { min-height: 40px; }
/* #endif */
.mobile-select__option-copy { margin-right: 8px; }
.mobile-select__option-copy--stacked { padding-top: 8px; padding-bottom: 8px; }
.mobile-select__option-title { font-size: var(--mobile-type-action, 15px); font-weight: 500; }
.mobile-select__option-label, .mobile-select__option-title { color: var(--mobile-workspace-ink, #172033); }
.mobile-select__option-label--selected { color: var(--mobile-workspace-accent, #0f6b5b); font-weight: 650; }
.mobile-select__option-label--glass { color: var(--mobile-workspace-ink, #172033); font-weight: 600; }
/* #endif */
.mobile-select__rule {
  height: 1px;
  margin-bottom: 6px;
  background-color: var(--mobile-workspace-ink, #171717);
  opacity: .1;
}
.mobile-select__group--search {
  padding: 8px 14px 4px;
  color: var(--mobile-workspace-ink, #171717);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  opacity: .55;
}
.mobile-select__muted { opacity: .6; }
.mobile-select__empty--search {
  padding: 24px 16px;
  font-size: 14px;
  line-height: 20px;
  text-align: center;
  color: var(--mobile-workspace-ink, #171717);
  opacity: .6;
}
/* #ifdef APP-ANDROID || APP-HARMONY */
.mobile-select__option-list--search { padding-top: 0; }
.mobile-select__option--dense { padding-left: 14px; padding-right: 14px; }
/* #endif */
</style>
