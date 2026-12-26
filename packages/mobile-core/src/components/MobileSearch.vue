<script setup lang="ts">
// #ifdef APP-HARMONY
import { useNativeSearchReveal } from '../native-search-reveal'
// #endif
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from './MobileGlassRim.vue'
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
// #ifdef H5
import { elementOf } from "../form-focus";
// #endif
import type { GlassGlyph } from "../glass-glyphs";
import MobileGlassIcon from "./MobileGlassIcon.vue";
// #ifdef H5
import { advanceClearedSearchList, searchCompletion, type ClearedSearchList } from "../glass-search-model";
// #endif
import MobileIcon from "./MobileIcon.vue";
// #ifdef MP-WEIXIN || APP && VUE3-VAPOR
import { getCurrentInstance } from "vue"
// #endif
// #ifdef MP-WEIXIN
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
import { openTrackCanvas, trackTokens } from "../native-glass-tracks";
import { paintTrackLens } from "../glass-track-raster";
import { insetSearchLens, searchShadowRoom } from "../native-glass-surface";
// #ifdef APP-ANDROID || APP-HARMONY
import { searchPaintTarget } from "../native-glass-surface";
// #endif
import { asciiBase64 } from "../native-glass-glyph";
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
    suggestions?: { id: string; label: string; description?: string; prefix?: string; glyph?: GlassGlyph }[];
    /** A deliberately selected search scope can return results without typed text. */
    allowEmptySuggestions?: boolean;
    inlineCompletion?: boolean;
    suggestionStatus?: string;
    autoSelectFirst?: boolean;
    suggestionIcon?: MobileIconName;
    floatingSuggestions?: boolean;
    /** Scoped React-style Search supplies its own shared shell and reveal. */
    layered?: boolean;
    compactSuggestions?: boolean;
    restoreSelection?: boolean;
    suggestionRoom?: number;
    liquid?: boolean;
    /** Harmony-only resolved surface color for busy backgrounds such as a map. */
    harmonySurfaceColor?: string;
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
  const minimum =
    // #ifdef APP-HARMONY
    props.floatingSuggestions && !props.layered ? 44 :
    // #endif
    props.liquid && controlGlass.value ? 48 : 44;
  const control = { minHeight: Math.max(minimum, 42 * inputSize / 16) + "px" };
  // #ifdef APP-HARMONY
  // The web lens adds a cool translucent wash over a white paper token.
  // Keep custom and dark surfaces intact on native maps.
  const frost = props.floatingSuggestions && props.liquid && controlGlass.value &&
    props.harmonySurfaceColor?.toLowerCase() === "#ffffff" ? "#F7F8FC" : undefined;
  // #endif
  const surface =
    // #ifdef APP-HARMONY
    props.harmonySurfaceColor ? { ...control, backgroundColor: props.harmonySurfaceColor } :
    // #endif
    control;
  return {
    control,
    surface:
      // #ifdef APP-HARMONY
      frost ? { ...surface, backgroundColor: frost } :
      // #endif
      surface,
    input: {
      ...control,
      // A native input positions its placeholder within the explicit height.
      // minHeight alone enlarges the frame but leaves the hint at the top.
      height: control.minHeight,
      // #ifdef APP-HARMONY
      color: insets["--mobile-workspace-ink"] || "#172033",
      fontFamily: "sans-serif",
      fontSize: inputSize + "px",
      // Vapor centres its placeholder and zero-padding ArkUI editor inside
      // this input. A 0.2em top inset lowers their baseline by 0.1em while
      // the input keeps the entire control's height and keyboard hit area.
      paddingTop: inputSize / 5 + "px",
      paddingBottom: "0px",
      // #endif
    },
    suggestions: { maxHeight: (props.suggestionRoom ?? Math.min(320, height * 0.38)) + "px",
      // #ifdef APP-HARMONY
      ...(frost ? { backgroundColor: frost } : props.harmonySurfaceColor ? { backgroundColor: props.harmonySurfaceColor } : {})
      // #endif
    },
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
const listId = computed(() => `${props.name}-suggestions`);
// #ifdef H5
const clearedList = shallowRef<ClearedSearchList<typeof props.suggestions>>();
const exitHeight = ref(0);
let exitTimer: ReturnType<typeof setTimeout> | undefined;
function stopSuggestionExit() {
  clearTimeout(exitTimer);
  exitTimer = undefined;
  exitHeight.value = 0;
}
function startSuggestionExit() {
  stopSuggestionExit();
  if (props.layered ? (!props.liquid || !controlGlass.value) : !props.suggestions || !controlGlass.value) return;
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const list = document.getElementById(listId.value);
  const height = list?.getBoundingClientRect().height ?? 0;
  if (height <= 0) return;
  exitHeight.value = height;
  // The outgoing surface owns no results or focus, even during animation.
  exitTimer = setTimeout(stopSuggestionExit, 220);
}
watch(() => [props.modelValue, props.allowEmptySuggestions, props.suggestions] as const,
  ([query, scope, list]) => {
    clearedList.value = advanceClearedSearchList(clearedList.value, list, !!scope || !!query.trim());
    if (query.trim() || scope) stopSuggestionExit();
  });
watch(() => props.liquid && controlGlass.value, enabled => { if (!enabled) stopSuggestionExit(); });
onScopeDispose(stopSuggestionExit);
// #endif
const hasSuggestions = computed(() => {
  // #ifdef H5
  if (clearedList.value) return false;
  // #endif
  return !!props.suggestions?.length;
});
const expanded = computed(() => open.value && hasSuggestions.value);
// #ifdef APP-HARMONY
const floatingGlass = computed(() => props.liquid && props.floatingSuggestions && !props.layered)
const { clip, leaving } = useNativeSearchReveal(
  () => !!floatingGlass.value && controlGlass.value,
  () => {
    if (!expanded.value) return 0
    const room = Number.parseFloat(nativeLayout.value?.suggestions.maxHeight || '320')
    const rows = props.suggestions ?? []
    return Math.min(room, rows.reduce((h, item) => h + (item.description ? 69 : 48), 0))
  },
  () => listId.value
)
// #endif
const suggestionSurface = computed(() => {
  const base = props.floatingSuggestions || props.compactSuggestions ? nativeLayout.value?.suggestions : undefined
  // #ifdef APP-HARMONY
  if (floatingGlass.value) return {
    ...base, ...clip.value, borderTopLeftRadius:'0px', borderTopRightRadius:'0px',
    borderBottomLeftRadius:'24px', borderBottomRightRadius:'24px', boxShadow:'none'
  }
  // #endif
  return base
})
const joinedResults = computed(() => !props.layered && (
  // #ifdef H5
  exitHeight.value > 0 ||
  // #endif
  // #ifdef APP-HARMONY
  leaving.value ||
  // #endif
  expanded.value
));
// #ifdef APP && VUE3-VAPOR
const lensOwner = getCurrentInstance()!
const lensId = "search-lens-" + lensOwner.uid
const insetPainted = ref(false)
const insetSearch = computed(() => {
  if (!props.live || !props.liquid || !controlGlass.value || props.layered || props.floatingSuggestions ||
      props.harmonySurfaceColor || props.suggestions !== undefined) return
  const palette = systemInsets.value
  const page = palette["--mobile-workspace-canvas"] || ""
  const dark = palette["--mobile-glass-track"] === "#34353b"
  const paper = dark ? palette["--mobile-workspace-surface"] || "" : "#ffffff"
  if (![page, paper].every(value => /^#[0-9a-f]{6}$/i.test(value))) return
  const control = parseFloat(nativeLayout.value?.control.minHeight || "48")
  return { page, paper, dark, control, height: control + searchShadowRoom(control) }
})
const iconFailed = ref(false)
const magnifier = computed(() => {
  if (!insetSearch.value || iconFailed.value) return ""
  const ink = systemInsets.value["--mobile-workspace-ink"] || ""
  if (!/^#[0-9a-f]{6}$/i.test(ink)) return ""
  // The same 18px mask and stroke as the H5 search, in the native image layer.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="' +
    ink + '" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'
  return "data:image/svg+xml;base64," + asciiBase64(svg)
})

// This local canvas only ever contains the field's material. The native
// editor, placeholder, caret, loading state and clear action stay above it.
watch(() => [insetSearch.value?.page, insetSearch.value?.paper, insetSearch.value?.control,
  systemInsets.value["--mobile-window-width"]].join("/"), (_, __, cleanup) => {
  const material = insetSearch.value
  insetPainted.value = false
  if (!material) return
  let stale = false
  function draw() {
    if (stale || !material) return
    openTrackCanvas(lensId, lensOwner.proxy, ctx => {
      if (stale) return
      if (!(ctx.canvas.width > 4 && ctx.canvas.height > 4)) return
      try {
        let target = ctx
        // #ifdef APP-ANDROID || APP-HARMONY
        const spans = searchPaintTarget(ctx, material.control)
        if (!spans) return
        target = spans
        // #endif
        const { width, height } = target.canvas
        const { scale, lens } = insetSearchLens(width, height, material.control, material.paper)
        if (lens.hx <= 0) return
        target.clearRect(0, 0, width, height)
        paintTrackLens(target, lens, scale, trackTokens(material.dark), material.page,
          { x: 0, y: 0, span: 36, strength: 0, aim: -Math.PI / 2, mix: 0 }, true)
        insetPainted.value = target !== ctx || ctx.getImageData(Math.floor(width / 2), Math.floor(height / 2), 1, 1).data[3] === 255
      } catch {
        insetPainted.value = false
      }
    })
  }
  void nextTick(draw)
  // A page transition can replace the canvas even after a successful draw.
  const retry = setTimeout(draw, 640)
  cleanup(() => { stale = true; clearTimeout(retry) })
}, { immediate: true, flush: "post" })
// #endif
const loadingClass = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (magnifier.value) return "mobile-search__leading--inset"
  // #endif
  return props.liquid && controlGlass.value ? "mobile-search__leading--frost" : ""
})
const joinedSearchFrame = ref<ElementTarget>();
const joinedSearchEnabled = computed(() => {
  // #ifdef H5
  return !props.layered && props.suggestions !== undefined;
  // #endif
  // #ifndef H5
  return false;
  // #endif
});
// #ifdef H5
watchPostEffect((cleanup) => {
  const frame = elementOf(joinedSearchFrame.value);
  if (!frame || !joinedSearchEnabled.value) return;
  const row = frame.querySelector<HTMLElement>(":scope > .mobile-search");
  if (!row) return;
  // The results may float outside the layout; observe their own height as
  // well as the frame, and keep the decorative surface out of the hit layer.
  const joined = expanded.value || exitHeight.value > 0;
  const results = joined ? frame.querySelector<HTMLElement>(":scope > .mobile-search__suggestions") : null;
  const write = () => {
    const before = frame.style.getPropertyValue("--mobile-search-body-height");
    const oldTop = frame.style.getPropertyValue("--mobile-search-list-offset");
    if (results) {
      const frameBox = frame.getBoundingClientRect(), resultBox = results.getBoundingClientRect();
      const ratio = frameBox.width / Math.max(1, frame.offsetWidth) || 1;
      const start = Math.max(0, (resultBox.top - frameBox.top) / ratio);
      const height = Math.ceil((resultBox.bottom - frameBox.top) / ratio);
      frame.style.setProperty("--mobile-search-body-height", height + "px");
      frame.style.setProperty("--mobile-search-list-offset", Math.max(0, Math.round(start - row.offsetHeight)) + "px");
    } else {
      frame.style.removeProperty("--mobile-search-body-height");
      frame.style.removeProperty("--mobile-search-list-offset");
    }
    if (before !== frame.style.getPropertyValue("--mobile-search-body-height") ||
        oldTop !== frame.style.getPropertyValue("--mobile-search-list-offset"))
      row.dispatchEvent(new Event("glass-search-measure"));
  };
  write();
  if (results && typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(write);
    observer.observe(results);
    observer.observe(frame);
    cleanup(() => observer.disconnect());
  }
});
// #endif
const controlSurface = computed(() => joinedResults.value
  ? { ...nativeLayout.value?.surface,
      // #ifdef APP-HARMONY
      borderTopLeftRadius: "24px", borderTopRightRadius: "24px",
      // #endif
      borderBottomLeftRadius: "0px", borderBottomRightRadius: "0px", borderBottomWidth: "0px", boxShadow: "none" }
  // #ifdef APP && VUE3-VAPOR
  : insetPainted.value ? { ...nativeLayout.value?.surface, backgroundColor: "transparent", boxShadow: "none" }
  // #endif
  : nativeLayout.value?.surface);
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
  "aria-autocomplete": props.suggestions ? (props.inlineCompletion ? "both" : "list") : undefined,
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
const composing = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
let lastSearch: string | undefined;
function cancelSearch() {
  clearTimeout(timer);
  timer = undefined;
}
function searchNow(value: string) {
  cancelSearch();
  if (!props.live || props.disabled || composing.value) return;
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
  if (!props.live || props.disabled || composing.value) return;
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
  () => {
    active.value = props.autoSelectFirst && hasSuggestions.value ? 0 : -1;
    if (hasSuggestions.value) open.value = true;
  },
);
watch(active, (index) => {
  const item = props.suggestions?.[index];
  if (item && expanded.value) emit("preview", item.id);
});
onScopeDispose(cancelSearch);
function select(id: string) {
  if (props.disabled) return;
  // #ifdef APP && VUE3-VAPOR
  if (props.restoreSelection) chosenId = id;
  // #endif
  // #ifdef H5
  if (!props.layered) startSuggestionExit();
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
  // #ifdef H5
  startSuggestionExit();
  clearedList.value = { previous: props.suggestions };
  active.value = -1;
  // #endif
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
  if (props.disabled || composing.value) return;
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

const editing = ref(false)
const completion = computed(() => {
  // #ifdef H5
  if (props.inlineCompletion && !composing.value && editing.value && expanded.value && active.value <= 0) {
    return searchCompletion(text.value, props.suggestions?.[0]?.label ?? "")
  }
  // #endif
  return ""
})

// #ifdef H5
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
    composing.value || event.isComposing || event.keyCode === 229;
  const onDown = (event: Event) => {
    if (!(event instanceof KeyboardEvent) || isComposing(event)) return;
    if (props.inlineCompletion && !props.disabled && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const end = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
      const accept = !event.shiftKey && (event.key === "Tab" || (event.key === "ArrowRight" && end));
      const first = props.suggestions?.[0];
      if (accept && completion.value && first && input.value === text.value && first.label.length <= props.maxlength) {
        event.preventDefault();
        text.value = first.label;
        void nextTick(() => input.setSelectionRange(first.label.length, first.label.length));
        return;
      }
      if (event.key === "Escape" && text.value) {
        event.preventDefault();
        event.stopPropagation();
        void clear();
        return;
      }
    }
    if (event.key === "Escape" && props.suggestions) {
      if (!props.layered) startSuggestionExit();
      cancelSearch();
      open.value = false;
      active.value = -1;
      emit("dismiss");
      return;
    }
    if (
      hasSuggestions.value && props.suggestions?.length &&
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
    composing.value = true;
    started = false;
    cancelSearch();
  };
  const onCompositionEnd = () => {
    composing.value = false;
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
    ref="joinedSearchFrame"
    :class="{ 'mobile-search-group--floating': floatingSuggestions, 'mobile-search-group--compact-suggestions': compactSuggestions, 'mobile-search-group--joined': joinedResults, 'mobile-search-group--joined-inline': joinedResults && !floatingSuggestions, 'mobile-search-group--go': controlGlass }"
  >
    <!-- #ifdef APP && VUE3-VAPOR -->
    <canvas v-if="insetSearch" :id="lensId" type="2d" aria-hidden="true" class="mobile-search__lens"
      :style="{ height: insetSearch.height + 'px', opacity: insetPainted ? 1 : 0 }" />
    <!-- #endif -->
    <view
      class="mobile-search mobile-search--caret-focus"
      :class="{ 'mobile-search--with-action': visibleAction, 'mobile-search--liquid': liquid, 'mobile-search--frost': liquid && controlGlass, 'mobile-search--joined': joinedResults }"
      :style="controlSurface"
      :data-mobile-search-results="joinedSearchEnabled || undefined"
      role="search"
    >
      <!-- #ifdef APP && VUE3-VAPOR -->
      <MobileGlassRim v-if="liquid && controlGlass && !joinedResults && !insetPainted" search />
      <!-- #endif -->
      <view ref="entry" class="mobile-search__entry" :style="nativeLayout?.control">
        <view v-if="loading" class="mobile-search__loading" :class="loadingClass">
          <MobileLoadingStatus :label="loadingLabel" indicator-only />
        </view>
        <!-- #ifdef APP && VUE3-VAPOR -->
        <image v-else-if="magnifier" class="mobile-search__magnifier" :src="magnifier" mode="aspectFit"
          aria-hidden="true" @error="iconFailed = true" />
        <!-- #endif -->
        <MobileIcon
          v-else
          class="mobile-search__icon"
          :class="{ 'mobile-search__leading--frost': liquid && controlGlass }"
          name="search"
          tone="muted"
          :size="15.5"
          aria-hidden="true"
        />
        <!-- #ifdef H5 -->
        <slot name="leading" />
        <!-- #endif -->
        <input
          :key="'search-input-' + inputVersion"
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
        <!-- #ifdef H5 -->
        <view v-if="completion" class="mobile-search__completion" aria-hidden="true">
          <text class="mobile-search__typed">{{ text }}</text>
          <text class="mobile-search__rest">{{ completion }}</text>
          <text v-if="suggestions?.[0]?.prefix" class="mobile-search__scope"> — {{ suggestions[0].prefix }}</text>
          <slot v-else name="completionScope" />
        </view>
        <!-- #endif -->
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction
          v-if="!!text"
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
          <MobileGlassIcon v-if="completion && suggestions?.[0]?.glyph" :glyph="suggestions[0].glyph" name="search" size="20px" />
          <MobileIcon v-else name="close" tone="muted" size="30rpx" aria-hidden="true" />
        </button>
<!-- #endif -->
        <slot name="trailing" />
      </view>
      <!-- #ifdef H5 -->
      <slot name="scopes" />
      <!-- #endif -->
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
    <view v-if="!layered && $slots.filters" class="mobile-search__filters" :class="{ 'mobile-search__filters--joined': joinedResults }"><slot name="filters" /></view>
    <slot v-else name="filters" />
    <!-- #ifdef APP && VUE3-VAPOR -->
    <scroll-view
      v-if="expanded"
      :id="listId"
      class="mobile-search__suggestions"
      :class="{ 'mobile-search__suggestions--floating': floatingSuggestions, 'mobile-search__suggestions--joined': joinedResults }"
      :style="suggestionSurface"
      :show-scrollbar="!floatingSuggestions"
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
        :class="{ 'mobile-search__suggestion--floating-glass': floatingSuggestions && liquid && !layered, 'mobile-search__suggestion--floating-first': floatingSuggestions && liquid && !layered && index === 0, 'mobile-search__suggestion--floating-last': floatingSuggestions && liquid && !layered && index === (suggestions?.length || 0) - 1, 'mobile-search__suggestion--active': active === index, 'mobile-search__suggestion--separated': index > 0, 'mobile-search__suggestion--joined': joinedResults, 'mobile-search__suggestion--joined-active': joinedResults && active === index }"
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
          :tone="active === index && !floatingSuggestions ? 'accent' : 'muted'"
          size="20px"
          aria-hidden="true"
        />
        <view class="mobile-search__suggestion-body" :class="{ 'mobile-search__suggestion-body--spaced': item.prefix || suggestionIcon }">
          <!-- #ifdef APP-HARMONY -->
          <text class="mobile-search__suggestion-label">{{ item.label }}</text>
          <text v-if="item.description" class="mobile-search__suggestion-description">{{ item.description }}</text>
          <!-- #endif -->
          <!-- #ifndef APP-HARMONY -->
          <text class="mobile-search__suggestion-label" :class="{ 'mobile-search__line-clamp': compactSuggestions }" :max-lines="compactSuggestions ? 2 : undefined">{{ item.label }}</text>
          <text
            v-if="item.description"
            class="mobile-search__suggestion-description"
            :class="{ 'mobile-search__line-clamp': compactSuggestions }"
            :max-lines="compactSuggestions ? 2 : undefined"
            >{{ item.description }}</text
          >
          <!-- #endif -->
        </view>
      </MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
        v-for="(item, index) in suggestions"
        :id="`${listId}-${index}`"
        :key="`${listId}-${index}-${item.id}`"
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
        <view v-if="item.glyph" class="mobile-search__result-glyph" aria-hidden="true">
          <MobileGlassIcon :name="suggestionIcon || 'search'" :glyph="item.glyph" size="20px" />
        </view>
        <MobileIcon v-else-if="suggestionIcon" class="mobile-search__suggestion-icon"
          :class="{ 'mobile-search__suggestion-icon--spaced': item.prefix }"
          :name="suggestionIcon" :tone="active === index ? 'accent' : 'muted'" size="20px" aria-hidden="true" />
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
    <!-- #ifdef APP-HARMONY -->
    <view v-if="leaving && !expanded" class="mobile-search__suggestions mobile-search__suggestions--floating mobile-search__suggestions--joined"
      :style="suggestionSurface" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef H5 -->
    <view
      v-if="exitHeight && !expanded"
      class="mobile-search__suggestions mobile-search__suggestions--leaving"
      :style="{ '--mobile-search-exit-height': exitHeight + 'px' }"
      aria-hidden="true"
    />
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

/* #ifdef H5 */
// Keep the upstream 18px magnifier centered regardless of the icon font's baseline.
@supports (mask-image: url("")) {
  .mobile-search--frost .mobile-search__icon,
  .mobile-search--frost .mobile-search__loading {
    margin-inline-start:16px;
    width:18px !important;
    height:18px !important;
    margin-inline-end:2px;
  }
  .mobile-search--frost .mobile-search__icon {
    color:var(--mobile-search-ink);
    background:currentColor;
    opacity:.6;
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E") center/contain no-repeat;
    :deep(.mobile-icon__glyph) { visibility:hidden; }
  }
}
/* #endif */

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

// Search v3.0.18: no surrounding text-focus halo. The caret and the
// independent controls' keyboard focus stay visible.

// Keep the caret fixed while the leading icon changes to a progress ring.
.mobile-search__icon,
.mobile-search__loading {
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
  width: 15.5px;
  height: 15.5px;
  --mobile-loading-size: 16px;
  /* #ifdef H5 */
  --tms-primary-soft: color-mix(in srgb, var(--mobile-search-accent) 22%, transparent);
  /* #endif */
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
.mobile-search__lens { position: absolute; top: 0; left: 0; width: 100%; pointer-events: none; }
.mobile-search__magnifier {
  width: 18px; height: 18px; flex-shrink: 0;
  margin-left: 17px; margin-right: 2px;
  opacity: .6; pointer-events: none;
}
.mobile-search--frost {
  /* The inner field already owns the full target height. Paint the edge
     inside the surface with MobileGlassRim, without adding two layout pixels. */
  border-width: 0;
  border-color: var(--mobile-glass-panel-edge, rgba(160,164,180,.36));
  box-shadow: var(--mobile-glass-card-elevation, 0 3px 9px rgba(20,24,36,.09));
  background-color: var(--mobile-glass-panel-fill, var(--mobile-workspace-surface, #fff));
}
.mobile-search__entry { flex-direction: row; min-height: 44px; }
.mobile-search__field { min-height: 44px; padding-left: 8px; padding-right: 8px; }
.mobile-search__icon, .mobile-search__loading { margin-left: 12px; }
.mobile-search__leading--frost { margin-left: 16px; margin-right: 4px; }
.mobile-search__leading--inset { width: 18px; margin-left: 17px; margin-right: 2px; }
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
/* #ifdef APP-HARMONY */
/* Match the joined web list without inflating the frame with scroll padding. */
.mobile-search__suggestion--floating-glass {
  padding-left: 18px;
  padding-right: 18px;
  background-color: transparent;
}
.mobile-search__suggestion--floating-first { padding-top: 10px; }
.mobile-search__suggestion--floating-last { padding-bottom: 14px; }
/* The map's floating scroll view can measure both text nodes at zero height. */
.mobile-search__suggestion-label {
  font-size: var(--mobile-type-body, 14px);
  line-height: 21px;
  min-height: 21px;
  color: var(--mobile-workspace-ink, #172033);
}
.mobile-search__suggestion-description {
  font-size: var(--mobile-type-label, 13px);
  line-height: 20px;
  min-height: 20px;
  color: var(--mobile-workspace-muted, #566174);
}
/* #endif */
/* #endif */
/* #ifdef H5 */
.mobile-search__entry { position:relative; }
.mobile-search__completion {
  position:absolute; inset:0 48px 0 44px; display:flex; align-items:center;
  font-size:max(16px,var(--mobile-type-input,16px)); line-height:1.5; font-weight:500;
  pointer-events:none; white-space:pre; overflow:hidden; color:var(--mobile-search-ink);
}
.mobile-search__typed { flex:none; visibility:hidden; }
.mobile-search__rest { flex:none; border-radius:5px; background:color-mix(in srgb,currentColor 15%,transparent); }
.mobile-search__scope { min-width:0; overflow:hidden; text-overflow:ellipsis; font-weight:400; opacity:.5; }
.mobile-search__result-glyph { width:28px; flex:none; display:flex; justify-content:center; color:var(--mobile-search-ink); }
.mobile-search__suggestions.mobile-search__suggestions--leaving {
  box-sizing: border-box;
  position: relative;
  pointer-events: none;
  overflow: hidden;
  border: 0;
  box-shadow: none;
  background: transparent;
  animation: mobile-search-contract 200ms cubic-bezier(.22,1,.36,1) both;
}
.mobile-search-group--floating .mobile-search__suggestions.mobile-search__suggestions--leaving {
  position: absolute;
}
.mobile-search__suggestions--leaving::before {
  content: '';
  position: absolute;
  inset: 0;
  border: 1px solid var(--mobile-workspace-line, var(--tms-line-subtle, var(--smis-line-subtle)));
  border-radius: inherit;
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface)));
  animation: mobile-search-line-fade 200ms ease-out both;
}
@keyframes mobile-search-contract {
  from { height: var(--mobile-search-exit-height); margin-top: 8px; }
  to { height: 0; margin-top: 0; }
}
@keyframes mobile-search-line-fade { from { opacity: 1; } to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .mobile-search__suggestions.mobile-search__suggestions--leaving { display: none; }
}
/* #endif */

/* Business suggestions share one silhouette with the field. Scope Search
   (which owns a single measured glass renderer) retains its own shell. */
/* #ifndef H5 */
.mobile-search-group--joined-inline {
  border-radius:20px;
  background:var(--mobile-workspace-surface,var(--tms-surface,var(--smis-surface)));
}
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.mobile-search-group.mobile-search-group--joined > .mobile-search.mobile-search {
  border-bottom-left-radius:0 !important;
  border-bottom-right-radius:0 !important;
  border-bottom-width:0;
  box-shadow:none;
}
.mobile-search-group--joined .mobile-search__filters {
  background:var(--mobile-workspace-surface,var(--tms-surface,var(--smis-surface)));
}
.mobile-search-group--joined .mobile-search__filters { padding-inline:6px; }
.mobile-search-group--joined .mobile-search__suggestions.mobile-search__suggestions {
  margin-top:0;
  border:0;
  box-shadow:none;
  border-top-left-radius:0;
  border-top-right-radius:0;
  border-bottom-left-radius:20px;
  border-bottom-right-radius:20px;
  background:var(--mobile-workspace-surface,var(--tms-surface,var(--smis-surface)));
}
.mobile-search-group--joined .mobile-search__suggestion.mobile-search__suggestion {
  border:0;
  box-shadow:none;
}
.mobile-search-group--joined .mobile-search__suggestion--active.mobile-search__suggestion {
  background:var(--mobile-glass-selection,var(--mobile-workspace-accent-surface,var(--tms-primary-soft,var(--smis-primary-soft))));
}
.mobile-search-group--joined .mobile-search__suggestions.mobile-search__suggestions { padding:4px 6px 6px; }
.mobile-search-group--joined .mobile-search__suggestion.mobile-search__suggestion { border-radius:14px; }
.mobile-search-group--joined .mobile-search__suggestion--active.mobile-search__suggestion {
  background:color-mix(in srgb,var(--mobile-workspace-ink,currentColor) 10%,transparent);
}
.mobile-search-group--joined .mobile-search:focus-within { outline:none; }
.mobile-search-group--joined > .mobile-search.mobile-search { border-color:transparent; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-search--joined {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border-bottom-width: 0;
  box-shadow: none;
}
.mobile-search__filters--joined, .mobile-search__suggestions--joined {
  background: var(--mobile-workspace-surface,var(--tms-surface,var(--smis-surface)));
}
.mobile-search__suggestions--joined {
  margin-top: 0;
  border-width: 0;
  box-shadow: none;
  border-radius: 0 0 20px 20px;
}
.mobile-search__suggestion--joined {
  border-width: 0;
  box-shadow: none;
  border-radius: 12px;
}
.mobile-search__suggestion--joined-active {
  background: var(--mobile-glass-selection,var(--mobile-workspace-accent-surface,var(--tms-primary-soft,var(--smis-primary-soft))));
}
/* #endif */
/* #ifdef H5 */
.mobile-search-group--joined .mobile-search__suggestions.mobile-search__suggestions--leaving::before {
  border:0;
  background:inherit;
}
@media (prefers-reduced-motion:no-preference) {
  .mobile-search-group--joined.mobile-search-group--go .mobile-search__suggestions:not(.mobile-search__suggestions--leaving) {
    animation:mobile-search-grow 220ms cubic-bezier(.22,1,.36,1) both;
  }
  .mobile-search-group--joined .mobile-search__suggestions.mobile-search__suggestions--leaving {
    animation-name:mobile-search-contract-joined;
  }
}
@media (prefers-reduced-motion:reduce) {
  /* A global short transition still holds the old rounded shape until a paint.
     Reduced-motion search needs a single immediate joined state instead. */
  .mobile-search-group.mobile-search-group,
  .mobile-search-group.mobile-search-group > .mobile-search.mobile-search,
  .mobile-search-group .mobile-search__suggestions.mobile-search__suggestions { transition:none !important; animation:none !important; }
}
@keyframes mobile-search-grow {
  from { clip-path:inset(0 0 100%); opacity:.65; }
  to { clip-path:inset(0); opacity:1; }
}
@keyframes mobile-search-contract-joined {
  from { height:var(--mobile-search-exit-height); opacity:1; }
  to { height:0; opacity:.55; }
}
/* #endif */

/* #ifdef H5 */
/* One real shell: the measured Search glass canvas in capable browsers, or
   one translucent CSS boundary at exactly the same extent. Neither the
   input nor the suggestions retain their own backgrounds or drop shadows. */
.mobile-search-group--joined {
  isolation:isolate;
  --mobile-search-body-radius:24px;
  --mobile-search-body-surface:var(--mobile-workspace-surface,var(--tms-surface,var(--smis-surface)));
}
.mobile-search-group--joined::before {
  content:"";
  position:absolute;
  z-index:-1;
  pointer-events:none;
  inset:0 0 auto;
  height:var(--mobile-search-body-height,100%);
  box-sizing:border-box;
  border:1px solid color-mix(in srgb,var(--mobile-workspace-ink,currentColor) 14%,transparent);
  border-radius:var(--mobile-search-body-radius);
  background-color:var(--mobile-search-body-surface);
  box-shadow:0 10px 26px rgba(0,0,0,.13);
}
.mobile-search-group--joined.mobile-search-group--go::before {
  background-color:color-mix(in srgb,var(--mobile-search-body-surface) 94%,transparent);
  backdrop-filter:blur(10px) saturate(145%);
}
/* The fallback and the optical canvas swap ownership on the first valid
   paint. A warming or resetting canvas must not add a rectangular shade. */
.mobile-search-group--joined > .mobile-search[data-mobile-search-results]:not([data-glass-paint]) :deep(> [data-glass-lens]) {
  opacity:0 !important;
}
.mobile-search-group--joined:has(> .mobile-search[data-glass-paint])::before { display:none; }
.mobile-search-group.mobile-search-group--joined > .mobile-search.mobile-search,
.mobile-search-group.mobile-search-group--joined .mobile-search__filters,
.mobile-search-group.mobile-search-group--joined .mobile-search__suggestions.mobile-search__suggestions {
  background:transparent !important;
  border:0 !important;
  box-shadow:none !important;
  backdrop-filter:none !important;
}
.mobile-search-group.mobile-search-group--joined > .mobile-search.mobile-search {
  overflow:visible !important;
  border-start-start-radius:var(--mobile-search-body-radius);
  border-start-end-radius:var(--mobile-search-body-radius);
}
.mobile-search-group--joined .mobile-search__clear.mobile-action {
  background:transparent !important;
  border-color:transparent !important;
  box-shadow:none !important;
  animation:none !important;
}
.mobile-search-group--joined .mobile-search__clear.mobile-action:focus-visible { outline-offset:-4px; }
.mobile-search-group--joined:has(> .mobile-search[data-glass-paint]) .mobile-search__suggestions:not(.mobile-search__suggestions--leaving) {
  animation:none;
  clip-path:inset(0 0 max(0px,100% - var(--search-reveal,100%) + var(--mobile-search-list-offset,0px)) 0);
}
.mobile-search-group--joined .mobile-search__suggestions.mobile-search__suggestions--leaving::before {
  display:none;
}
@media (forced-colors:active) {
  /* A keyboard user tabbing to Clear needs the whole ring inside the clipped capsule. */
  .mobile-search:has(.mobile-search__clear:focus-visible) {
    outline:2px solid Highlight;
    outline-offset:-2px;
  }
  .mobile-search .mobile-search__clear.mobile-action:focus-visible {
    outline-offset:-5px;
    border-radius:50%;
  }
  .mobile-search-group--joined::before {
    background:Canvas !important;
    border-color:CanvasText;
    backdrop-filter:none;
    box-shadow:none;
  }
}
/* #endif */

</style>
