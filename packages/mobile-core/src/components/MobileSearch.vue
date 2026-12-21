<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
// #endif
import { useControlGlass } from '../display-settings'

import {
  computed,
  nextTick,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  watchPostEffect,
} from "vue";
import { activateActionKey, preventActionKey, activateButtonKey } from "../action-keyboard"
import { useNativeFieldAttributes, type ElementTarget } from "../form-focus";
import MobileIcon from "./MobileIcon.vue";
// #ifdef MP-WEIXIN
import { getCurrentInstance } from "vue"
import { suggestionHeight } from "../keyboard-layout"
// #endif
// #ifdef H5
import { fitSuggestionList, useEditingViewport } from "../visible-viewport";
// #endif
import MobileLoadingStatus from "./MobileLoadingStatus.vue";
import type { MobileIconName } from "../icons";
// #ifdef APP && VUE3-VAPOR
import { inject } from "vue";
import { systemInsetsKey, useSystemInsets } from "../system-insets";
const systemInsets = inject(systemInsetsKey, useSystemInsets, true);
// #endif

defineOptions({ options: { styleIsolation: "shared" } });
const controlGlass = useControlGlass()

const props = withDefaults(
  defineProps<{
    modelValue: string;
    name: string;
    label: string;
    placeholder: string;
    maxlength?: number;
    actionLabel?: string;
    disabled?: boolean;
    loading?: boolean;
    loadingLabel?: string;
    compactAction?: boolean;
    fitKeyboard?: boolean;
    dismissOnSubmit?: boolean;
    live?: boolean;
    debounce?: number;
    suggestions?: { id: string; label: string; description?: string; prefix?: string }[];
    suggestionStatus?: string;
    autoSelectFirst?: boolean;
    suggestionIcon?: MobileIconName;
    floatingSuggestions?: boolean;
    compactSuggestions?: boolean;
    restoreSelection?: boolean;
    suggestionRoom?: number;
    liquid?: boolean;
  }>(),
  { maxlength: 64, loadingLabel: "正在加载", live: true },
);
const emit = defineEmits<{
  "update:modelValue": [value: string];
  submit: [];
  clear: [];
  keyboard: [height: number];
  search: [value: string];
  select: [id: string];
  dismiss: [];
  preview: [id: string];
}>();
const open = ref(true);
// Native WeChat inputs draw placeholders separately from the field's scoped CSS.
const placeholderStyle =
  // #ifdef MP-WEIXIN
  "font-size:var(--mobile-type-input, 16px)";
  // #endif
  // #ifndef MP-WEIXIN
  undefined;
  // #endif
const nativeLayout = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const insets = systemInsets.value;
  const height = Number.parseFloat(insets["--mobile-window-height"] || "") || 720;
  const inputSize = Number.parseFloat(insets["--mobile-type-input"] || "") || 16;
  // H5's 84rpx becomes 2.625rem: 44/63/84px at 100/150/200% text.
  const control = { minHeight: Math.max(44, 42 * inputSize / 16) + "px" };
  return {
    control,
    input: {
      ...control,
      // A native input positions its placeholder within the explicit height.
      // minHeight alone enlarges the frame but leaves the hint at the top.
      height: control.minHeight,
      // #ifdef APP-HARMONY
      color: insets["--mobile-workspace-ink"] || "#172033",
      fontFamily: "sans-serif",
      fontSize: inputSize + "px",
      // #endif
    },
    suggestions: { maxHeight: (props.suggestionRoom ?? Math.min(320, height * 0.38)) + "px" },
  };
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return undefined;
  // #endif
});
// Live search has no redundant submit affordance. Hosts can still request an explicit action.
const visibleAction = computed(
  () => props.live ? "" : (props.actionLabel ?? "搜索"),
);
const active = ref(-1);
const expanded = computed(() => open.value && !!props.suggestions?.length);
const listId = computed(() => `${props.name}-suggestions`);
// #ifdef APP && VUE3-VAPOR
// A detail view unmounts the native scroller. Restore the chosen row on
// return without changing keyboard selection or emitting another preview.
const returnTarget = ref("");
let chosenId = "";
watch(() => props.modelValue, () => { chosenId = ""; });
watch(expanded, async (visible) => {
  returnTarget.value = "";
  if (!visible || !chosenId) return;
  const index = props.suggestions?.findIndex(item => item.id === chosenId) ?? -1;
  chosenId = "";
  if (index < 0) return;
  await nextTick();
  if (expanded.value) returnTarget.value = `${listId.value}-${index}`;
});
// #endif
const entry = ref<ElementTarget>();
const editable = shallowRef<HTMLInputElement | HTMLTextAreaElement>();
const field = useNativeFieldAttributes(() => ({
  "aria-label": props.label,
  "aria-disabled": props.disabled ? "true" : undefined,
  name: props.name,
  role: props.suggestions ? "combobox" : undefined,
  "aria-autocomplete": props.suggestions ? "list" : undefined,
  "aria-expanded": props.suggestions ? String(expanded.value) : undefined,
  "aria-controls": expanded.value ? listId.value : undefined,
  "aria-activedescendant":
    expanded.value && active.value >= 0
      ? `${listId.value}-${active.value}`
      : undefined,
}), entry, editable);
const text = computed({
  get: () => props.modelValue,
  set: (value: string) => emit("update:modelValue", value),
});
const inputVersion = ref(0);
let composing = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastSearch: string | undefined;
function cancelSearch() {
  clearTimeout(timer);
  timer = undefined;
}
function searchNow(value: string) {
  cancelSearch();
  if (!props.live || props.disabled || composing) return;
  const keyword = value.trim();
  if (lastSearch === keyword) return;
  lastSearch = keyword;
  emit("search", keyword);
}
function schedule(value: string, previous?: string) {
  cancelSearch();
  // A value can return to the same normalized keyword after an intervening edit.
  // Hosts may already have invalidated the previous request; search it again.
  if (previous !== undefined && value.trim() !== previous.trim()) lastSearch = undefined;
  active.value = -1;
  open.value = true;
  if (!props.live || props.disabled || composing) return;
  if (!value.trim() || props.debounce === 0) searchNow(value);
  else timer = setTimeout(() => searchNow(value), props.debounce ?? 350);
}
watch(() => props.modelValue, schedule);
watch(
  () => props.disabled,
  (value) => {
    if (value) cancelSearch();
  },
);
watch(
  () => props.suggestions,
  (value) => {
    active.value = props.autoSelectFirst && value?.length ? 0 : -1;
    if (value?.length) open.value = true;
  },
);
watch(active, (index) => {
  const item = props.suggestions?.[index];
  if (item && open.value) emit("preview", item.id);
});
onScopeDispose(cancelSearch);
function select(id: string) {
  if (props.disabled) return;
  // #ifdef APP && VUE3-VAPOR
  if (props.restoreSelection) chosenId = id;
  // #endif
  cancelSearch();
  open.value = false;
  active.value = -1;
  // #ifdef H5
  if (props.fitKeyboard) editable.value?.blur();
  // #endif
  emit("select", id);
}

async function clear() {
  if (props.disabled) return;
  text.value = "";
  // #ifdef H5
  // Uni can replay its debounced previous value on focus. Start with a fresh input state.
  inputVersion.value++;
  // #endif
  emit("clear");
  // #ifdef H5
  await nextTick();
  editable.value?.focus({ preventScroll: true });
  // #endif
}

function submit(value = text.value) {
  if (props.disabled || composing) return;
  if (value !== text.value) {
    text.value = value;
    // Let v-model and its watcher catch up before flushing the pending query.
    void nextTick(() => { if (text.value === value) searchNow(value); });
  } else searchNow(value);
  if (props.dismissOnSubmit) {
    // #ifdef H5
    editable.value?.blur()
    // #endif
    // #ifndef H5
    uni.hideKeyboard()
    // #endif
  }
  emit("submit");
}

function submitAction() {
  // #ifdef H5
  submit(editable.value?.value);
  // #endif
  // #ifndef H5
  submit();
  // #endif
}

function confirm(event: { detail: { value: string } }) {
  // #ifndef H5
  submit(event.detail.value);
  // #endif
}

// #ifdef MP-WEIXIN
const searchOwner = getCurrentInstance()?.proxy
const measuredRoom = ref<number>()
watchPostEffect(cleanup => {
  const room = props.suggestionRoom
  measuredRoom.value = undefined
  if (!room || !props.fitKeyboard || !props.compactSuggestions || !expanded.value ||
      !props.suggestions?.length || !searchOwner) return
  let stale = false
  cleanup(() => { stale = true })
  // Read rendered rows, including wrapped addresses. Their relative positions
  // are independent of the sheet animation and current scroll offset.
  void nextTick(() => {
    if (stale) return
    uni.createSelectorQuery().in(searchOwner).selectAll('.mobile-search__suggestion').boundingClientRect(rows => {
      if (stale || !Array.isArray(rows) || !rows[0]?.height) return
      const start = Number(rows[0].top)
      const ends = rows.slice(0, 6).map(row => Number(row.bottom) - start + 2)
      if (ends.every(Number.isFinite)) measuredRoom.value = suggestionHeight(room, ends)
    }).exec()
  })
})
// #endif
const suggestionStyle = computed(() => {
  let room = props.suggestionRoom
  // #ifdef MP-WEIXIN
  if (room && measuredRoom.value) room = Math.min(room, measuredRoom.value)
  // #endif
  return room ? { maxHeight: room + 'px' } : undefined
})

// #ifdef H5
const editing = ref(false)
useEditingViewport(() => editing.value && !!props.fitKeyboard, height => emit('keyboard', height))
watchPostEffect(cleanup => {
  if (!expanded.value || !props.fitKeyboard || !props.compactSuggestions || !props.suggestions?.length) return
  const list = document.getElementById(listId.value)
  if (list) cleanup(fitSuggestionList(list))
})
watchPostEffect((cleanup) => {
  const input = editable.value;
  if (!input) return;
  let started = false;
  const isComposing = (event: KeyboardEvent) =>
    composing || event.isComposing || event.keyCode === 229;
  const onDown = (event: Event) => {
    if (!(event instanceof KeyboardEvent) || isComposing(event)) return;
    if (event.key === "Escape" && props.suggestions) {
      cancelSearch();
      open.value = false;
      active.value = -1;
      emit("dismiss");
      return;
    }
    if (
      props.suggestions?.length &&
      ["ArrowDown", "ArrowUp"].includes(event.key)
    ) {
      event.preventDefault();
      open.value = true;
      active.value =
        active.value < 0
          ? event.key === "ArrowDown"
            ? 0
            : props.suggestions.length - 1
          : (active.value +
              (event.key === "ArrowDown" ? 1 : -1) +
              props.suggestions.length) %
            props.suggestions.length;
      void nextTick(() => document.getElementById(`${listId.value}-${active.value}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
      return;
    }
    if (event.key !== "Enter") return;
    if (!event.repeat) started = !isComposing(event);
    // Leave the key's default action to the IME while choosing or finalizing a candidate.
    if (!isComposing(event)) event.preventDefault();
  };
  const onUp = (event: Event) => {
    if (!(event instanceof KeyboardEvent) || event.key !== "Enter") return;
    event.stopImmediatePropagation();
    const shouldSubmit = started && !isComposing(event);
    started = false;
    if (!shouldSubmit) return;
    event.preventDefault();
    const suggestion = expanded.value
      ? props.suggestions?.[active.value]
      : undefined;
    if (suggestion) select(suggestion.id);
    else submit(input.value);
  };
  const onBlur = () => {
    editing.value = false;
    started = false;
  };
  const onCompositionStart = () => {
    composing = true;
    started = false;
    cancelSearch();
  };
  const onCompositionEnd = () => {
    composing = false;
    text.value = input.value;
    schedule(input.value);
  };
  const onFocus = () => {
    editing.value = true;
    open.value = true;
  };
  input.addEventListener("keydown", onDown, true);
  input.addEventListener("keyup", onUp, true);
  input.addEventListener("blur", onBlur);
  input.addEventListener("compositionstart", onCompositionStart);
  input.addEventListener("compositionend", onCompositionEnd);
  input.addEventListener("focus", onFocus);
  cleanup(() => {
    input.removeEventListener("keydown", onDown, true);
    input.removeEventListener("keyup", onUp, true);
    input.removeEventListener("blur", onBlur);
    input.removeEventListener("compositionstart", onCompositionStart);
    input.removeEventListener("compositionend", onCompositionEnd);
    input.removeEventListener("focus", onFocus);
  });
});
// #endif

function reportKeyboard(event?: FocusEvent | { detail: { height?: number } }) {
  // #ifndef H5
  const detail = event?.detail;
  if (props.fitKeyboard)
    emit("keyboard", typeof detail === "object" ? Math.max(0, detail?.height || 0) : 0);
  // #endif
}
</script>

<template>
  <view
    class="mobile-search-group"
    :class="{ 'mobile-search-group--floating': floatingSuggestions, 'mobile-search-group--compact-suggestions': compactSuggestions }"
  >
    <view
      class="mobile-search"
      :class="{ 'mobile-search--with-action': visibleAction, 'mobile-search--liquid': liquid, 'mobile-search--frost': liquid && controlGlass }"
      :style="nativeLayout?.control"
      role="search"
    >
      <view ref="entry" class="mobile-search__entry" :style="nativeLayout?.control">
        <MobileIcon
          class="mobile-search__icon"
          name="search"
          tone="muted"
          :size="15.5"
          aria-hidden="true"
        />
        <input
          :key="inputVersion"
          ref="field"
          v-model="text"
          class="mobile-search__field"
          :style="nativeLayout?.input"
          :class="{ 'mobile-search__field--disabled': disabled }"
          :name="name"
          :aria-label="label"
          :placeholder="placeholder"
          :placeholder-style="placeholderStyle"
          placeholder-class="mobile-search__placeholder"
          :maxlength="maxlength"
          :disabled="disabled"
          autocomplete="off"
          confirm-type="search"
          :adjust-position="!fitKeyboard"
          @confirm="confirm"
          @focus="reportKeyboard"
          @blur="reportKeyboard()"
          @keyboardheightchange="reportKeyboard"
        />
        <view v-if="loading" class="mobile-search__loading" :style="nativeLayout?.control" role="status" :aria-label="loadingLabel">
          <MobileLoadingStatus label="" />
        </view>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
          v-if="text"
          class="mobile-action mobile-action--icon mobile-search__clear"
          :style="nativeLayout?.control"
          aria-label="清除搜索"
          :disabled="disabled"
          @click="clear"
         role="button" :tabindex="(disabled) ? -1 : 0" :aria-disabled="(disabled) || undefined" hover-class="mobile-action--pressed"  >
          <MobileIcon name="close" tone="muted" size="30rpx" aria-hidden="true" />
        </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          v-if="text"
          class="mobile-action mobile-action--icon mobile-search__clear"
          :style="nativeLayout?.control"
          aria-label="清除搜索"
          :disabled="disabled"
          @click="clear"
         role="button" :tabindex="(disabled) ? -1 : 0" :aria-disabled="(disabled) || undefined" hover-class="mobile-action--pressed" @keydown="preventActionKey" @keyup="activateButtonKey">
          <MobileIcon name="close" tone="muted" size="30rpx" aria-hidden="true" />
        </button>
<!-- #endif -->
        <slot name="trailing" />
      </view>
      <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
        v-if="visibleAction"
        class="mobile-action mobile-search__submit"
        :style="nativeLayout?.control"
        :class="{ 'mobile-search__submit--compact': compactAction }"
        :disabled="disabled"
        :aria-disabled="disabled || undefined"
        :tabindex="disabled ? -1 : 0"
        role="button"
        hover-class="mobile-action--pressed"
        @click="submitAction"


      >
        <text class="mobile-search__action-label" :class="{ 'mobile-search__action-label--compact': compactAction }">{{ visibleAction }}</text>
      </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
        v-if="visibleAction"
        class="mobile-action mobile-search__submit"
        :style="nativeLayout?.control"
        :class="{ 'mobile-search__submit--compact': compactAction }"
        :disabled="disabled"
        :aria-disabled="disabled || undefined"
        :tabindex="disabled ? -1 : 0"
        role="button"
        hover-class="mobile-action--pressed"
        @click="submitAction"
        @keydown="preventActionKey"
        @keyup="activateActionKey($event, submitAction)"
      >
        <text class="mobile-search__action-label" :class="{ 'mobile-search__action-label--compact': compactAction }">{{ visibleAction }}</text>
      </button>
<!-- #endif -->
    </view>
    <slot name="filters" />
    <!-- #ifdef APP && VUE3-VAPOR -->
    <scroll-view
      v-if="expanded"
      :id="listId"
      class="mobile-search__suggestions"
      :class="{ 'mobile-search__suggestions--floating': floatingSuggestions }"
      :style="floatingSuggestions || compactSuggestions ? nativeLayout?.suggestions : undefined"
      :scroll-into-view="active >= 0 ? `${listId}-${active}` : returnTarget"
      direction="vertical"
      role="listbox"
      :aria-label="`${label}建议`"
    >
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <view
      v-if="expanded"
      :id="listId"
      class="mobile-search__suggestions"
      :style="suggestionStyle"
      role="listbox"
      :aria-label="`${label}建议`"
    >
    <!-- #endif -->
      <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
        v-for="(item, index) in suggestions"
        :id="`${listId}-${index}`"
        :key="item.id"
        class="mobile-action mobile-search__suggestion"
        :class="{ 'mobile-search__suggestion--active': active === index, 'mobile-search__suggestion--separated': index > 0 }"
        role="option"
        :aria-selected="active === index"
        :tabindex="disabled ? -1 : 0"
        :disabled="disabled"
        hover-class="mobile-action--pressed"
        @click="select(item.id)"


      >
        <text v-if="item.prefix" class="mobile-search__suggestion-prefix">{{ item.prefix }}</text>
        <MobileIcon
          v-if="suggestionIcon"
          class="mobile-search__suggestion-icon"
          :class="{ 'mobile-search__suggestion-icon--spaced': item.prefix }"
          :name="suggestionIcon"
          :tone="active === index ? 'accent' : 'muted'"
          size="20px"
          aria-hidden="true"
        />
        <view class="mobile-search__suggestion-body" :class="{ 'mobile-search__suggestion-body--spaced': item.prefix || suggestionIcon }">
          <text class="mobile-search__suggestion-label" :class="{ 'mobile-search__line-clamp': compactSuggestions }" :max-lines="compactSuggestions ? 2 : undefined">{{ item.label }}</text>
          <text
            v-if="item.description"
            class="mobile-search__suggestion-description"
            :class="{ 'mobile-search__line-clamp': compactSuggestions }"
            :max-lines="compactSuggestions ? 2 : undefined"
            >{{ item.description }}</text
          >
        </view>
      </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
        v-for="(item, index) in suggestions"
        :id="`${listId}-${index}`"
        :key="item.id"
        class="mobile-action mobile-search__suggestion"
        :class="{ 'mobile-search__suggestion--active': active === index, 'mobile-search__suggestion--separated': index > 0 }"
        role="option"
        :aria-selected="active === index"
        :tabindex="disabled ? -1 : 0"
        :disabled="disabled"
        hover-class="mobile-action--pressed"
        @click="select(item.id)"
        @keydown="preventActionKey"
        @keyup="activateActionKey($event, () => select(item.id))"
      >
        <text v-if="item.prefix" class="mobile-search__suggestion-prefix">{{ item.prefix }}</text>
        <MobileIcon
          v-if="suggestionIcon"
          class="mobile-search__suggestion-icon"
          :class="{ 'mobile-search__suggestion-icon--spaced': item.prefix }"
          :name="suggestionIcon"
          :tone="active === index ? 'accent' : 'muted'"
          size="20px"
          aria-hidden="true"
        />
        <view class="mobile-search__suggestion-body" :class="{ 'mobile-search__suggestion-body--spaced': item.prefix || suggestionIcon }">
          <text class="mobile-search__suggestion-label">{{ item.label }}</text>
          <text
            v-if="item.description"
            class="mobile-search__suggestion-description"
            >{{ item.description }}</text
          >
        </view>
      </button>
<!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    </view>
    <!-- #endif -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    </scroll-view>
    <!-- #endif -->
    <text
      v-if="open && suggestionStatus && (!floatingSuggestions || !expanded)"
      class="mobile-search__status"
      :class="{ 'mobile-search__status--floating': floatingSuggestions }"
      role="status"
      aria-live="polite"
      >{{ suggestionStatus }}</text
    >
  </view>
</template>

<style scoped lang="scss">
@use '../styles/spacing';
@use '../styles/workbench-material' as material;
.mobile-search-group {
  min-width: 0;
  position: relative;
  overflow: visible;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-search-group--floating .mobile-search__suggestions {
  position: absolute;
  top: 100%;
  inset-inline: 0;
  z-index: 5;
  max-height: var(--mobile-search-suggestions-height, min(38dvh, 320px));
  overflow-y: auto;
  overscroll-behavior: contain;
  box-shadow: 0 4px 18px #0002;
}
.mobile-search-group--floating .mobile-search__status {
  position: absolute;
  top: 100%;
  inset-inline: 0;
  padding: 8px 12px;
  border-radius: 12px;
  background: var(
    --mobile-workspace-surface,
    var(--tms-surface, var(--smis-surface))
  );
}
.mobile-search-group--compact-suggestions .mobile-search__suggestions {
  box-sizing: border-box;
  max-height: var(--mobile-search-suggestions-height, min(38dvh, 320px));
  overflow-y: auto;
  overscroll-behavior: contain;
}
.mobile-search-group--compact-suggestions .mobile-search__suggestion-label,
.mobile-search-group--compact-suggestions .mobile-search__suggestion-description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
/* #endif */

.mobile-search__suggestions {
  margin-top: 8px;
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid
    var(
      --mobile-workspace-line,
      var(--tms-line-subtle, var(--smis-line-subtle))
    );
  background: var(
    --mobile-workspace-surface,
    var(--tms-surface, var(--smis-surface))
  );
}
.mobile-search__suggestion {
  display: flex;
  align-items: center;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 12px;
  /* #endif */
  width: 100%;
  min-height: 48px;
  white-space: normal;
  padding: 12px 16px;
  /* #ifndef APP */
  text-align: start;
  /* #endif */
  /* #ifdef APP */
  text-align: left;
  /* #endif */
  border-radius: 0;
  color: var(
    --mobile-workspace-ink,
    var(--tms-text-strong, var(--smis-text-strong))
  );
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-search__suggestion + .mobile-search__suggestion {
  border-top: 1px solid
    var(
      --mobile-workspace-line,
      var(--tms-line-subtle, var(--smis-line-subtle))
    );
}
/* #endif */
.mobile-search__suggestion--active {
  background: var(
    --mobile-search-selection,
    var(--tms-primary-soft, var(--smis-primary-soft))
  );
  /* #ifndef APP && VUE3-VAPOR */
  box-shadow: inset 3px 0
    var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  /* #endif */
}
.mobile-search__suggestion-icon {
  flex: none;
  color: var(
    --mobile-workspace-muted,
    var(--tms-text-secondary, var(--smis-text-secondary))
  );
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-search__suggestion--active .mobile-search__suggestion-icon {
  color: var(
    --mobile-workspace-accent,
    var(--tms-primary, var(--smis-primary))
  );
}
/* #endif */
.mobile-search__suggestion-body {
  display: flex;
  flex-direction: column;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 4px;
  /* #endif */
  flex: 1;
  min-width: 0;
}
.mobile-search__suggestion-label {
  font-size: var(--mobile-type-body, 1rem);
  font-weight: 600;
  line-height: 1.5;
  /* #ifndef APP && VUE3-VAPOR */
  overflow-wrap: anywhere;
  /* #endif */
}
.mobile-search__suggestion-description,
.mobile-search__status {
  font-size: var(--mobile-type-label, 0.8125rem);
  line-height: 1.5;
  /* #ifndef APP && VUE3-VAPOR */
  overflow-wrap: anywhere;
  /* #endif */
  color: var(
    --mobile-workspace-muted,
    var(--tms-text-secondary, var(--smis-text-secondary))
  );
}
.mobile-search__status {
  /* #ifndef APP */
  display: block;
  /* #endif */
  margin-top: 8px;
}
.mobile-search {
  --mobile-search-ink: var(
    --mobile-workspace-ink,
    var(--tms-text-strong, var(--smis-text-strong))
  );
  --mobile-search-muted: var(
    --mobile-workspace-muted,
    var(--tms-text-secondary, var(--smis-text-secondary))
  );
  --mobile-search-accent: var(
    --mobile-workspace-accent,
    var(--tms-primary, var(--smis-primary))
  );
  --mobile-search-height: var(
    --mobile-workspace-action-height,
    max(44px, 84rpx)
  );
  display: flex;
  flex-direction: row;
  align-items: center;
  min-width: 0;
  background: var(
    --mobile-workspace-surface,
    var(--tms-surface, var(--smis-surface))
  );
  border: 1px solid
    var(
      --mobile-workspace-line,
      var(--tms-line-subtle, var(--smis-line-subtle))
    );
  border-radius: 14px;
  /* #ifdef H5 */
  // Clip the input and autofill paint to this surface. Suggestions are siblings.
  overflow: hidden;
  /* #endif */
}

.mobile-search--with-action {
  // Size the input from the containing panel and font size; move the action to its own row when needed.
  display: flex;
  flex-wrap: wrap;
}
.mobile-search__entry {
  display: flex;
  align-items: center;
  min-width: 0;
  /* #ifndef APP */
  flex: 1 1 min(100%, 9rem);
  /* #endif */
  /* #ifdef APP */
  flex: 1 1 144px;
  /* #endif */
}

/* #ifndef APP && VUE3-VAPOR */
.mobile-search:focus-within {
  outline: 2px solid var(--mobile-workspace-focus, var(--mobile-search-accent));
  outline-offset: 2px;
}
/* #endif */

.mobile-search__icon {
  flex: none;
  /* #ifndef APP && VUE3-VAPOR */
  margin-inline-start: 12px;
  /* #endif */
  color: var(--mobile-search-muted);
}

.mobile-search__field {
  flex: 1;
  min-width: 0;
  min-height: var(--mobile-search-height);
  /* #ifndef APP && VUE3-VAPOR */
  padding-inline: 8px;
  /* #endif */
  color: var(--mobile-search-ink);
  font-size: var(--mobile-type-input, 16px);
  /* #ifdef H5 */
  // The H5 uni-input host has its own opaque, square background.
  background-color: transparent;
  font-size: var(--mobile-type-input, max(16px, 1rem));
  /* #endif */
}
.mobile-search__field--disabled {
  opacity: 0.65;
}

.mobile-search__placeholder {
  /* #ifdef APP && VUE3-VAPOR */
  color: var(--mobile-workspace-muted, #566174);
  /* #endif */
  /* #ifndef APP && VUE3-VAPOR */
  color: var(--mobile-search-muted);
  /* #endif */
}

/* #ifndef APP && VUE3-VAPOR */
.mobile-search .mobile-search__submit {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: var(--mobile-search-height);
  padding-inline: 8px;
  margin-inline-start: auto;
  color: var(--mobile-search-accent);
  font-size: var(--mobile-type-label, max(24rpx, 13px, 0.8125rem));
  font-weight: 650;
  white-space: nowrap;
}

.mobile-search .mobile-search__clear {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 44px;
  width: 44px;
  padding: 0;
  margin: 0;
  min-height: var(--mobile-search-height);
  color: var(--mobile-search-muted);
}
/* #endif */
.mobile-search__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 36px;
  min-height: var(--mobile-search-height);
  --mobile-loading-size: 18px;
  --mobile-loading-gap: 0;
  pointer-events: none;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-search .mobile-search__submit {
  padding-inline-end: 11px;
}

.mobile-search .mobile-search__submit--compact {
  padding-inline: 4px;
}
.mobile-search__submit--compact .mobile-search__action-label {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 54px;
  height: 32px;
  padding-inline: 8px;
  border-radius: 8px;
  color: #fff;
  background: var(--mobile-search-accent);
}
/* #endif */
.mobile-search__suggestion-prefix {
  align-self: center;
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted)));
  font-size: var(--mobile-type-label, .8125rem);
  /* #ifndef APP && VUE3-VAPOR */
  font-variant-numeric: tabular-nums;
  /* #endif */
  white-space: nowrap;
}
.mobile-search__suggestion-prefix {
  /* #ifndef APP */
  flex: 0 0 3.5rem;
  /* #endif */
  /* #ifdef APP */
  flex: 0 0 56px;
  /* #endif */
}
.mobile-search--liquid {
  min-height: spacing.$touch-min;
  border-radius: spacing.$pill;
  /* #ifdef MP-WEIXIN || APP */
  @include material.floating-surface(0 2px 6px rgba(0,0,0,.07), var(--mobile-directory-glass, var(--mobile-workspace-surface, #fff)));
  /* #endif */
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-search { min-height: spacing.$touch-min; }
.mobile-search--frost {
  border-color: rgba(160,164,180,.36);
  box-shadow: 0 3px 9px rgba(20,24,36,.09);
}
.mobile-search__entry { flex-direction: row; min-height: 44px; }
.mobile-search__field { min-height: 44px; padding-left: 8px; padding-right: 8px; }
.mobile-search__icon { margin-left: 12px; }
.mobile-search__submit {
  flex-direction: row;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  padding-left: 8px;
  padding-right: 11px;
  margin-left: auto;
}
.mobile-search__action-label {
  font-size: var(--mobile-type-label, 13px);
  font-weight: 650;
  line-height: 1.5;
  color: var(--mobile-search-accent);
  text-align: center;
}
.mobile-search__clear {
  flex: 0 0 44px;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  width: 44px;
  min-height: 44px;
  padding: 0;
  margin: 0;
}
.mobile-search__submit--compact { padding-left: 4px; padding-right: 4px; }
.mobile-search__action-label--compact {
  min-width: 54px;
  min-height: 32px;
  padding-left: 8px;
  padding-right: 8px;
  border-radius: 8px;
  color: #fff;
  background: var(--mobile-search-accent);
}
.mobile-search__suggestions--floating {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 5;
  box-shadow: 0 4px 18px #0002;
}
.mobile-search__status--floating {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  padding: 8px 12px;
  border-radius: 12px;
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface)));
}
.mobile-search__suggestion { flex-direction: row; border-left: 3px solid transparent; padding-left: 13px; }
.mobile-search__suggestion--separated { border-top: 1px solid var(--mobile-workspace-line, var(--tms-line-subtle, var(--smis-line-subtle))); }
.mobile-search__suggestion--active { border-left-color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))); }
.mobile-search__suggestion-icon--spaced, .mobile-search__suggestion-body--spaced { margin-left: 12px; }
.mobile-search__suggestion-label { color: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong))); }
.mobile-search__suggestion-description { margin-top: 4px; }
.mobile-search__line-clamp { text-overflow: ellipsis; }
/* #endif */
</style>
