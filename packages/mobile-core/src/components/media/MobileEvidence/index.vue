<script setup lang="ts">
import { computed, inject, nextTick, reactive, ref, watch } from "vue";
import { activateActionKey, preventActionKey } from "../../../utils/forms/action-keyboard";
import { elementOf, type ElementTarget } from "../../../composables/forms/form-focus";
// #ifdef H5
import { mediaRemovalMotion } from "../../../utils/media/media-removal-motion";
// #endif
import { useControlGlass } from "../../../stores/appearance/display-settings";
import MobileAction from "../../actions/MobileAction/index.vue";
import MobileIcon from "../../base/MobileIcon/index.vue";
import MobileInlineLabel from "../../forms/MobileInlineLabel/index.vue";
import MobileMediaTray from "./modules/MobileMediaTray.vue";
import MobileImagePreview from "../MobileImagePreview/index.vue";
import { useMediaReorder } from "../../../composables/media/media-reorder";
import type { MobileIconName } from '../../../assets/icons/icons'
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from "../../glass/surfaces/MobileGlassRim/index.vue";
import { useNativeGlassPress } from "../../../composables/glass/controls/native-glass-press";
import { useNativeWidth } from "../../../composables/layout/native-width";
import { systemInsetsKey, useSystemInsets } from "../../../composables/layout/system-insets";
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true);
const { nativeWidth, measureNativeWidth } = useNativeWidth('.mobile-evidence');
// #endif

defineOptions({ options: { styleIsolation: "shared" } });

const controlGlass = useControlGlass();
// Preserve currentTarget for preview focus restoration and the removal key handlers.
// These two buttons use the same H5 lens attributes as MobileAction.
let webActionMaterial: "clear" | undefined;
// #ifdef H5
webActionMaterial = "clear";
// #endif
const props = withDefaults(
  defineProps<{
    images: readonly string[];
    label: string;
    uploadLabel?: string;
    uploadIcon?: MobileIconName;
    addButtonVariant?: "solid";
    hideAddButton?: boolean;
    compact?: boolean;
    limit?: number;
    uploading?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    customPreview?: boolean;
    mediaKinds?: readonly ("image" | "video")[];
    removeLabel?: string;
    allowUploadWhileBusy?: boolean;
    allowRemoveWhileBusy?: boolean;
    overlayRemove?: boolean;
    statusOverlay?: boolean;
    statusVisible?: readonly boolean[];
    statusInteractive?: boolean;
    reorderable?: boolean;
  }>(),
  { uploadLabel: "拍照上传", uploadIcon: "camera", limit: 5, removeLabel: "删除" },
);

const emit = defineEmits<{
  remove: [index: number];
  upload: [];
  "image-error": [index: number];
  swap: [from: number, to: number];
  preview: [index: number, event?: Event];
}>();
const inlineActions = inject('mobile-inline-actions', false)
const showUpload = computed(() => !props.readonly && !props.hideAddButton && props.images.length < props.limit)
const inlineUpload = computed(() => inlineActions && props.addButtonVariant !== 'solid')
const unavailable = computed(() => props.disabled || props.uploading);
const uploadUnavailable = computed(
  () => props.disabled || (props.uploading && !props.allowUploadWhileBusy),
);
// #ifdef APP && VUE3-VAPOR
const uploadLens = computed(() => controlGlass.value && !inlineUpload.value && props.addButtonVariant !== 'solid')
const { pressStyle, gleam, startPress, movePress, endPress, cancelPress } = useNativeGlassPress(
  () => uploadLens.value && !uploadUnavailable.value, () => true)
// #endif
const removeUnavailable = computed(
  () => props.disabled || (props.uploading && !props.allowRemoveWhileBusy),
);
const root = ref<ElementTarget>();
const viewer = ref<InstanceType<typeof MobileImagePreview>>();

const reorder = useMediaReorder({ root: () => root.value, enabled: () => Boolean(props.reorderable && !props.disabled), count: () => props.images.length, swap: (from,to) => emit('swap',from,to) });
interface Thumbnail {
  url: string;
  key: string;
  failed: boolean;
  onError: () => void;
}

const thumbnails = ref<Thumbnail[]>([]);
// An original-image action needs its own row instead of being clipped by the compact tray.
const horizontalTray = computed(() => props.compact && props.overlayRemove &&
  (props.customPreview || !thumbnails.value.some((item) => item.failed)));
const trayStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (!horizontalTray.value) {
    const edge = props.overlayRemove ? 6 : 4;
    return { margin: `-${edge}px` };
  }
  // #endif
  return horizontalTray.value
  ? { width: `${thumbnails.value.length * 112 + Math.max(0, thumbnails.value.length - 1) * 12}px` }
  : {};
});
// #ifdef APP && VUE3-VAPOR
watch([nativeInsets, horizontalTray, () => props.overlayRemove, () => thumbnails.value.length], () => {
  void nextTick(measureNativeWidth);
});
// #endif
function tileStyle(index: number) {
  const dragged = reorder.style(index);
  // #ifdef APP && VUE3-VAPOR
  const size = props.overlayRemove ? '112px' : nativeWidth.value > 0
    ? `${Math.max(0, (nativeWidth.value - 16) / 3)}px` : '31%';
  const spacing = props.overlayRemove ? '6px' : '4px';
  return { ...dragged, width: size, flexShrink: 0,
    margin: horizontalTray.value ? '0px' : spacing,
    marginRight: horizontalTray.value ? (index < thumbnails.value.length - 1 ? '12px' : '0px') : spacing,
    ...(props.overlayRemove && !(thumbnails.value[index]?.failed && !props.customPreview) ? { height: '112px' } : {}) };
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return dragged;
  // #endif
}
const nativePreviewStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return { height: `${props.overlayRemove ? 110 : nativeWidth.value > 0 ? Math.max(0, (nativeWidth.value - 16) / 3 - 2) : 64}px` };
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return undefined;
  // #endif
});

function createThumbnail(url: string, index: number): Thumbnail {
  const item = reactive<Thumbnail>({
    url,
    key: `${url}-${index}`,
    failed: false,
    onError() {
      if (thumbnails.value[index] !== item || item.failed) return;
      item.failed = true;
      emit("image-error", index);
    },
  });
  return item;
}

watch(
  () => [...props.images],
  (images) => {
    thumbnails.value = images.map((url, index) => {
      const existing = thumbnails.value[index];
      return existing?.url === url ? existing : createThumbnail(url, index);
    });
  },
  { immediate: true },
);

function openThumbnail(index: number, event: Event) {
  if (!reorder.allowClick()) return;
  if (props.customPreview) {
    emit("preview", index, event);
    return;
  }
  const thumbnail = thumbnails.value[index];
  if (!thumbnail) return;
  if (thumbnail.failed)
    thumbnails.value[index] = createThumbnail(thumbnail.url, index);
  else preview(index, event);
}

function preview(index = 0, event?: Event) {
  viewer.value?.open(props.images, props.label, index, event);
}

function remove(index: number, fromKeyboard = false) {
  if (removeUnavailable.value) return;
  // #ifdef H5
  const animateRemoval = props.overlayRemove ? mediaRemovalMotion(elementOf(root.value), index) : undefined;
  const active = document.activeElement;
  const focusedRemove = active?.closest('.mobile-evidence__remove');
  const previous = elementOf(root.value)?.querySelectorAll('.mobile-evidence__remove')[index];
  const oldLength = props.images.length;
  // #endif
  emit("remove", index);
  // #ifdef H5
  if (animateRemoval) void nextTick(animateRemoval);
  if (previous && (fromKeyboard || previous === focusedRemove))
    void nextTick(() => {
      const container = elementOf(root.value);
      if (
        !container ||
        props.images.length >= oldLength ||
        (document.activeElement !== document.body &&
          document.activeElement !== active)
      )
        return;
      const controls = container.querySelectorAll<HTMLElement>(
        '.mobile-evidence__remove:not([aria-disabled="true"])',
      );
      const next =
        controls[Math.min(index, controls.length - 1)] ??
        container.querySelector<HTMLElement>(
          '.mobile-evidence__add-link:not([aria-disabled="true"]),.mobile-evidence__add:not([aria-disabled="true"])',
        ) ??
        // Compact composers put the attachment picker in their own toolbar.
        // Never move focus outside the enclosing composer or to a disabled picker.
        (props.hideAddButton ? container.closest('[data-media-focus-group]')?.querySelector<HTMLElement>(
          '[data-media-add-focus]:not([disabled]):not([aria-disabled="true"])',
        ) : null);
      next?.focus();
    });
  // #endif
}

// The H5 Vapor uni-button already owns Space/Enter. Do not also run remove
// on keyup: the next upload may now occupy exactly the same array index.
let uniRemoveKeys = false;
// #ifdef H5 && VUE3-VAPOR
uniRemoveKeys = true;
// #endif
const removeKeyDown = uniRemoveKeys ? undefined : preventActionKey;
function removeKeyUp(event: KeyboardEvent, index: number) {
  if (!uniRemoveKeys) activateActionKey(event, () => remove(index, true));
}
function previewKey(index: number, event: KeyboardEvent) { reorder.key(index,event); preventActionKey(event) }
function upload() {
  if (!uploadUnavailable.value) emit("upload");
}
defineExpose({ preview });
</script>

<template>
  <view
    ref="root"
    class="mobile-evidence"
    :class="{ 'mobile-evidence--glass': controlGlass, 'mobile-evidence--overlay-remove': overlayRemove, 'mobile-evidence--reorderable': reorderable && !disabled, 'mobile-evidence--compact': compact, 'mobile-evidence--horizontal': horizontalTray }"
  >
    <MobileMediaTray v-if="thumbnails.length" :horizontal="horizontalTray" :scrolling="!reorder.dragging.value">
    <view class="mobile-evidence__grid" :class="{ 'mobile-evidence__grid--horizontal': horizontalTray }" :style="trayStyle">
      <view
        v-for="(thumbnail, index) in thumbnails"
        :key="thumbnail.key"
        class="mobile-evidence__item"
        :class="{ 'mobile-evidence__item--dragging': reorder.from.value === index, 'mobile-evidence__item--target': reorder.dragging.value && reorder.target.value === index && reorder.from.value !== index, 'mobile-evidence__item--original': thumbnail.failed && !customPreview }"
        :style="tileStyle(index)"
      >
        <!-- #ifdef APP && VUE3-VAPOR -->
<view
          class="mobile-action mobile-evidence__preview tms-evidence-preview"
          :style="nativePreviewStyle"
          :data-reorder-index="index" :aria-description="reorderable ? '长按或拖动可交换位置，键盘按 Alt 加方向键调整' : undefined"
          @touchstart="reorder.touchStart(index, $event)" @touchmove="reorder.touchMove" @touchend="reorder.end" @touchcancel="reorder.cancel"
          @contextmenu="reorder.context" @dragstart.prevent
          role="button"
          tabindex="0"
          :aria-label="
            props.mediaKinds?.[index] === 'video'
              ? `预览视频 ${index + 1}`
              : thumbnail.failed
                ? `缩略图加载失败，重新加载第 ${index + 1} 张${label}`
                : `预览第 ${index + 1} 张${label}`
          "
          hover-class="mobile-action--pressed"
          @click="openThumbnail(index, $event)"
          @keydown="previewKey(index, $event)"
          @keyup="activateActionKey($event, () => openThumbnail(index, $event))"
        >
          <slot
            name="preview"
            :index="index"
            :url="thumbnail.url"
            :on-error="thumbnail.onError"
          >
            <view
              v-if="thumbnail.failed"
              class="mobile-evidence__fallback"
              aria-hidden="true"
            >
              <MobileIcon name="photo" tone="muted" size="16px" />
              <text class="mobile-evidence__fallback-label">加载失败</text>
              <text class="mobile-evidence__retry-copy">重试加载</text>
            </view>
            <image
              v-else
              class="mobile-evidence__image"
              :src="thumbnail.url"
              mode="aspectFill"
              lazy-load
              aria-hidden="true"
              @error="thumbnail.onError"
            />
          </slot>
        </view>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          class="mobile-action mobile-evidence__preview tms-evidence-preview"
          :style="nativePreviewStyle"
          :data-reorder-index="index" :aria-description="reorderable ? '长按或拖动可交换位置，键盘按 Alt 加方向键调整' : undefined"
          @touchstart="reorder.touchStart(index, $event)" @touchmove="reorder.touchMove" @touchend="reorder.end" @touchcancel="reorder.cancel"
          @contextmenu="reorder.context" @dragstart.prevent
          role="button"
          tabindex="0"
          :aria-label="
            props.mediaKinds?.[index] === 'video'
              ? `预览视频 ${index + 1}`
              : thumbnail.failed
                ? `缩略图加载失败，重新加载第 ${index + 1} 张${label}`
                : `预览第 ${index + 1} 张${label}`
          "
          hover-class="mobile-action--pressed"
          @click="openThumbnail(index, $event)"
          @keydown="previewKey(index, $event)"
          @keyup="activateActionKey($event, () => openThumbnail(index, $event))"
        >
          <slot
            name="preview"
            :index="index"
            :url="thumbnail.url"
            :on-error="thumbnail.onError"
          >
            <view
              v-if="thumbnail.failed"
              class="mobile-evidence__fallback"
              aria-hidden="true"
            >
              <MobileIcon name="photo" tone="muted" size="16px" />
              <text class="mobile-evidence__fallback-label">加载失败</text>
              <text class="mobile-evidence__retry-copy">重试加载</text>
            </view>
            <image
              v-else
              class="mobile-evidence__image"
              :src="thumbnail.url"
              mode="aspectFill"
              lazy-load
              aria-hidden="true"
              @error="thumbnail.onError"
            />
          </slot>
        </button>
<!-- #endif -->
        <!-- A failed thumbnail has its own retry action. Keep the upload
             status in the flow above the original-image action in that case. -->
        <view
          v-if="!!$slots.status && (statusVisible?.[index] ?? true)"
          class="mobile-evidence__status"
          :class="{ 'mobile-evidence__status--overlay': statusOverlay && (!thumbnail.failed || customPreview), 'mobile-evidence__status--interactive': statusInteractive }"
        >
          <slot name="status" :index="index" />
        </view>
        <!-- #ifdef APP && VUE3-VAPOR -->
<view
          v-if="thumbnail.failed && !customPreview"
          class="mobile-action mobile-action--link mobile-evidence__original"
          role="button"
          tabindex="0"
          :aria-label="`预览第 ${index + 1} 张${label}原图`"
          hover-class="mobile-action--pressed"
          @click="preview(index, $event)"
          @keydown="preventActionKey"
          @keyup="activateActionKey($event, () => preview(index, $event))"
        >
          <text class="mobile-evidence__original-label">预览原图</text>
        </view>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          v-if="thumbnail.failed && !customPreview"
          class="mobile-action mobile-action--link mobile-evidence__original"
          role="button"
          tabindex="0"
          :aria-label="`预览第 ${index + 1} 张${label}原图`"
          hover-class="mobile-action--pressed"
          @click="preview(index, $event)"
          @keydown="preventActionKey"
          @keyup="activateActionKey($event, () => preview(index, $event))"
        >
          <text class="mobile-evidence__original-label">预览原图</text>
        </button>
<!-- #endif -->
        <!-- #ifdef APP && VUE3-VAPOR -->
<view
          v-if="!readonly"
          class="mobile-action mobile-action--icon mobile-evidence__remove tms-evidence-remove"
          :class="{ 'mobile-evidence__remove--overlay': overlayRemove, 'mobile-action--disabled': removeUnavailable }"
          role="button"
          :tabindex="removeUnavailable ? -1 : 0"
          :aria-label="
            props.mediaKinds?.[index] === 'video'
              ? `${removeLabel}视频 ${index + 1}`
              : `${removeLabel}第 ${index + 1} 张${label}`
          "
          :aria-disabled="removeUnavailable || undefined"
          hover-class="mobile-action--pressed"
          @click.stop="remove(index)"
          @keydown="removeKeyDown"
          @keyup="removeKeyUp($event, index)"
        >
          <view v-if="overlayRemove" class="mobile-evidence__remove-mark"
            ><MobileIcon name="close" size="16px" tone="danger"
          /></view>
          <MobileIcon v-else name="close" size="16px" />
        </view>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
          v-if="!readonly"
          class="mobile-action mobile-action--icon mobile-evidence__remove tms-evidence-remove"
          :class="{ 'mobile-evidence__remove--overlay': overlayRemove }"
          :data-material="overlayRemove || inlineActions ? undefined : webActionMaterial"
          :data-pull="webActionMaterial && !overlayRemove && !inlineActions ? 'off' : undefined"
          role="button"
          :tabindex="removeUnavailable ? -1 : 0"
          :aria-label="
            props.mediaKinds?.[index] === 'video'
              ? `${removeLabel}视频 ${index + 1}`
              : `${removeLabel}第 ${index + 1} 张${label}`
          "
          :disabled="removeUnavailable"
          :aria-disabled="removeUnavailable || undefined"
          hover-class="mobile-action--pressed"
          @click.stop="remove(index)"
          @keydown="removeKeyDown"
          @keyup="removeKeyUp($event, index)"
        >
          <view v-if="overlayRemove" class="mobile-evidence__remove-mark"
            ><MobileIcon name="close" size="16px" color="var(--mobile-workspace-danger, var(--danger, #b42318))"
          /></view>
          <MobileIcon v-else name="close" size="16px" />
        </button>
<!-- #endif -->
      </view>
    </view>
    </MobileMediaTray>
    <MobileAction
      v-if="showUpload && inlineUpload"
      class="mobile-evidence__add-link"
      :class="{ 'mobile-evidence__add--separated': thumbnails.length > 0 }"
      variant="link" block native-button-keys
      :leading-icon="uploadIcon" icon-size="18px"
      :label="uploading && !allowUploadWhileBusy ? '正在处理…' : uploadLabel"
      :disabled="uploadUnavailable" :aria-busy="uploading"
      @click="upload"
    />
    <!-- #ifdef APP && VUE3-VAPOR -->
<view
      v-else-if="showUpload"
      class="mobile-action mobile-evidence__add evidence-grid__add"
      :class="{ 'mobile-evidence__add--separated': thumbnails.length > 0, 'mobile-evidence__add--solid': addButtonVariant === 'solid', 'mobile-evidence__add--glass': uploadLens, 'mobile-action--disabled': uploadUnavailable }"
      role="button"
      :tabindex="uploadUnavailable ? -1 : 0"
      :aria-disabled="uploadUnavailable || undefined"
      :aria-busy="uploading"
      :hover-class="uploadLens || uploadUnavailable ? 'none' : 'mobile-action--pressed'"
      :style="pressStyle"
      @touchstart="startPress" @touchmove="movePress" @touchend="endPress" @touchcancel="cancelPress"
      @click="upload"
      @keydown="preventActionKey"
      @keyup="activateActionKey($event, upload)"
    >
      <MobileGlassRim v-if="uploadLens" :gleam="gleam" field />
      <MobileIcon
        :name="uploadIcon"
        size="18px"
        color="var(--mobile-workspace-ink, #172033)"
        align-to-label
      />
      <text class="mobile-evidence__add-label">{{ uploading && !allowUploadWhileBusy ? '正在处理…' : uploadLabel }}</text>
    </view>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button
      v-else-if="showUpload"
      class="mobile-action mobile-evidence__add evidence-grid__add"
      :class="{ 'mobile-evidence__add--separated': thumbnails.length > 0, 'mobile-evidence__add--solid': addButtonVariant === 'solid' }"
      role="button"
      :tabindex="uploadUnavailable ? -1 : 0"
      :disabled="uploadUnavailable"
      :aria-disabled="uploadUnavailable || undefined"
      :aria-busy="uploading"
      hover-class="mobile-action--pressed"
      @click="upload"
      @keydown="preventActionKey"
      @keyup="activateActionKey($event, upload)"
    >
      <MobileInlineLabel
        :icon="uploadIcon"
        icon-size="18px"
        :label="uploading && !allowUploadWhileBusy ? '正在处理…' : uploadLabel"
      />
    </button>
<!-- #endif -->
    <MobileImagePreview ref="viewer" />
    <text class="mobile-evidence__announcement" role="status" aria-live="polite">{{ reorder.announcement.value }}</text>
  </view>
</template>

<style scoped lang="scss">
@use "../../../styles/controls/form";
.mobile-evidence {
  display: flex;
  flex-direction: column;
  min-width: 0;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 12px;
  /* #endif */
}
.mobile-evidence__grid {
  /* #ifndef APP */
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  /* #endif */
  /* #ifdef APP */
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  /* #endif */
  align-items: flex-start;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 8px;
  /* #endif */
}
.mobile-evidence__status {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  width: 100%;
}
.mobile-evidence__status--overlay {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 2;
  pointer-events: none;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-evidence__status--overlay :deep(.mobile-action) {
  pointer-events: auto;
}
.mobile-evidence--overlay-remove .mobile-evidence__grid {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 12px;
}
.mobile-evidence--overlay-remove .mobile-evidence__item {
  position: relative;
  /* #ifndef APP */
  display: block;
  /* #endif */
  box-sizing: border-box;
  flex: 0 0 112px;
  width: 112px;
  height: 112px;
}
.mobile-evidence--overlay-remove .mobile-evidence__item--original { height: auto; }
.mobile-evidence--overlay-remove .mobile-action.mobile-evidence__preview {
  width: 100%;
  height: 100%;
  min-height: 0;
  aspect-ratio: auto;
}
.mobile-evidence--overlay-remove .mobile-evidence__item--original .mobile-action.mobile-evidence__preview {
  height: auto;
  aspect-ratio: 1;
}
.mobile-evidence--overlay-remove .mobile-action.mobile-evidence__remove {
  position: absolute;
  right: 0;
  top: 0;
  z-index: 3;
  width: 48px;
  height: 48px;
  min-height: 48px;
  padding: 0;
  border: 0;
  background: transparent;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.mobile-evidence--horizontal .mobile-evidence__grid {
  flex-wrap: nowrap;
  /* #ifndef APP */
  min-width: 100%;
  /* #endif */
}
.mobile-evidence--overlay-remove .mobile-action:focus-visible { outline-offset: -2px; }
/* #endif */
/* The complete 48px target stays inside its own 112px tile. It cannot cover
   the preview centre, adjacent attachments, a field label or the next row. */
.mobile-evidence__remove-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  color: var(--mobile-workspace-danger, var(--danger, #b42318));
  background: var(--mobile-workspace-surface, #fff);
  border: 1px solid var(--mobile-workspace-line, #d0d5dd);
  border-radius: 50%;
}
/* #ifdef H5 */
.mobile-evidence { position: relative; }
.mobile-action.mobile-evidence__remove[data-glass-host="button"] {
  min-height: 44px;
  border-radius: 999px;
}
.mobile-action.mobile-evidence__remove[data-glass-paint] { border-top-color: transparent; }
@media not ((prefers-reduced-transparency: reduce) or (prefers-contrast: more) or (forced-colors: active)) {
  .mobile-evidence--glass .mobile-evidence__remove-mark {
    background:color-mix(in srgb,var(--mobile-workspace-surface,#fff) 94%,transparent);
    -webkit-backdrop-filter:blur(12px); backdrop-filter:blur(12px);
    box-shadow:0 1px 3px rgb(0 0 0 / 15%);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .mobile-evidence__remove-mark { transition:transform 120ms ease-out; }
  .mobile-evidence__remove:active .mobile-evidence__remove-mark {transform:scale(.92);}
}
/* #endif */
.mobile-evidence__item {
  min-width: 0;
  display: flex;
  flex-direction: column;
  /* #ifdef APP */
  width: 31%;
  /* #endif */
  border: 1px solid
    var(
      --mobile-workspace-line,
      var(--tms-line-subtle, var(--smis-line-subtle))
    );
  border-radius: 12px;
  background: var(--tms-surface-soft, var(--smis-surface-soft));
}
.mobile-action.mobile-evidence__preview {
  /* #ifndef APP */
  display: block;
  /* #endif */
  width: 100%;
  height: auto;
  /* #ifndef APP && VUE3-VAPOR */
  aspect-ratio: 1;
  /* #endif */
  min-height: 64px;
  overflow: hidden;
  border-radius: 11px;
  line-height: 0;
}
.mobile-evidence__image {
  /* #ifndef APP */
  display: block;
  /* #endif */
  width: 100%;
  height: 100%;
}
.mobile-evidence__fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  /* #ifndef APP && VUE3-VAPOR */
  gap: 2px;
  /* #endif */
  height: 100%;
  padding: 4px 2px;
  color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted)));
  font-size: var(--mobile-type-caption, 12px);
  line-height: 1.2;
}
.mobile-evidence__retry-copy,
.mobile-action.mobile-evidence__original {
  color: var(
    --mobile-workspace-accent,
    var(--tms-primary, var(--smis-primary))
  );
  font-weight: 650;
}
.mobile-action.mobile-evidence__original {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: auto;
  min-height: 44px;
  padding: 4px 2px;
  font-size: var(--mobile-type-caption, 12px);
  line-height: 1.2;
  text-align: center;
}
.mobile-action.mobile-evidence__remove {
  position: relative;
  width: 100%;
  height: auto;
  border-top: 1px solid
    var(
      --mobile-workspace-line,
      var(--tms-line-subtle, var(--smis-line-subtle))
    );
  border-radius: 0 0 11px 11px;
  background: transparent;
  color: var(--tms-text-secondary, var(--smis-text-secondary));
}
.mobile-action.mobile-evidence__add-link { min-height: 48px; --mobile-action-link-height: 48px; }
.mobile-action.mobile-evidence__add {
  --mobile-inline-pair-gap: 8px;
  --mobile-evidence-upload-ink: var(--mobile-workspace-ink, var(--tms-text-strong, var(--smis-text-strong, #172033)));
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 48px;
  padding: 8px 12px;
  border: 1px dashed
    var(--mobile-workspace-line, var(--tms-line, var(--smis-line)));
  border-radius: var(--tms-control-radius, 12px);
  background: var(--tms-surface-soft, var(--smis-surface-soft));
  color: var(--mobile-evidence-upload-ink);
  font-size: var(--mobile-type-body, max(25rpx, 13px));
  font-weight: 650;
}
.mobile-action.mobile-evidence__add--solid {
  border-style: solid;
}
/* #ifndef APP && VUE3-VAPOR */
.mobile-evidence--reorderable .mobile-evidence__preview { cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
/* #endif */
.mobile-evidence__item--dragging { position: relative; opacity: .9; box-shadow: 0 4px 16px #0004; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-evidence__item--dragging .mobile-evidence__preview { cursor: grabbing; }
.mobile-evidence__item--target { outline: 3px solid var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))); outline-offset: 2px; }
/* #endif */
.mobile-evidence__announcement { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; white-space: nowrap;
  /* #ifndef APP && VUE3-VAPOR */
  clip-path: inset(50%);
  /* #endif */
}
/* #ifdef APP && VUE3-VAPOR */
.mobile-action.mobile-evidence__add {
  box-sizing: border-box;
  padding-top: 0;
  padding-bottom: 0;
}
.mobile-action.mobile-evidence__add--glass {
  @include form.native-glass-frame(999px);
  position: relative;
  border-style: solid;
  /* #ifdef APP-HARMONY */
  /* The Vapor hit box includes both one-pixel edges of the glass frame. */
  min-height: var(--mobile-evidence-add-inner-height, 48px);
  /* #endif */
}
.mobile-evidence__add-label {
  margin-left: 8px;
  color: var(--mobile-workspace-ink, #172033);
  font-size: var(--mobile-type-body, 16px);
  /* #ifdef APP-HARMONY */
  font-size: var(--mobile-evidence-add-label-size, var(--mobile-type-body, 16px));
  /* #endif */
  font-weight: 650;
}
.mobile-evidence__grid--horizontal { flex-wrap: nowrap; }
.mobile-evidence__item { position: relative; }
.mobile-action.mobile-evidence__preview { min-height: 0; }
.mobile-evidence__remove.mobile-evidence__remove--overlay {
  position: absolute;
  right: 0;
  top: 0;
  z-index: 3;
  width: 48px;
  height: 48px;
  min-height: 48px;
  padding: 0;
  border: 0;
  background: transparent;
  border-radius: 50%;
  align-items: center;
  justify-content: center;
}
.mobile-evidence__add--separated { margin-top: 12px; }
.mobile-evidence__status--interactive { pointer-events: auto; }
.mobile-evidence__fallback-label, .mobile-evidence__retry-copy, .mobile-evidence__original-label {
  font-size: var(--mobile-type-caption, 12px);
  line-height: 1.2;
  text-align: center;
}
.mobile-evidence__fallback-label { margin-top: 2px; color: var(--mobile-workspace-muted, var(--tms-muted, var(--smis-muted))); }
.mobile-evidence__retry-copy { margin-top: 2px; }
.mobile-evidence__original-label { color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))); font-weight: 650; }
.mobile-evidence__item--target { border-color: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary))); }
/* #endif */
</style>
