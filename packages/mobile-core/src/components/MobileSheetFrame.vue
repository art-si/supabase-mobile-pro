<script setup lang="ts">
import { popupPositionStyle, popupScrimStyle } from '../popup-presentation'
import { nextTick, ref, watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { onBackPress } from '@dcloudio/uni-app'
import { useNativeOverlayPresentation } from '../overlay-identity'
// #endif
// #ifdef H5
import WdRootPortal from '@wot-ui/ui/components/wd-root-portal/wd-root-portal.vue'
import { useOverlayScrollLock } from '../overlay-scroll'
import { elementOf, type ElementTarget } from '../form-focus'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = defineProps<{
  open: boolean
  rootPortal?: boolean
  zIndex: number
  panelStyle: string
  lockScroll: boolean
  dismissible: boolean
  glass?: boolean
}>()
const emit = defineEmits<{ dismiss: []; 'after-enter': []; 'after-leave': [] }>()
const enterDuration = 300
const leaveDuration = 200
// #ifdef APP && VUE3-VAPOR
const { host: nativeOverlayHost, presented: nativePresented, zIndex: nativeZIndex, isTop: nativeIsTop } = useNativeOverlayPresentation(() => props.open, () => props.zIndex)
watch(nativePresented, async (open, previous) => {
  if (!open && previous === undefined) return
  await nextTick()
  if (open !== nativePresented.value) return
  if (open) emit('after-enter')
  else emit('after-leave')
}, { immediate: true })
onBackPress(() => {
  if (!props.open || !nativeIsTop()) return false
  dismiss()
  return true
})
// #endif

function dismiss() {
  if (props.open && props.dismissible) emit('dismiss')
}

function popupPortal(requested?: boolean) {
  // #ifdef APP && VUE3-VAPOR
  // Native rendering uses the workspace root Teleport target above.
  return false
  // #endif
  return requested
}

// #ifdef H5
const mounted = ref(false)
const presented = ref(false)
const raised = ref(false)
const surface = ref<ElementTarget>()
useOverlayScrollLock(() => (props.open || presented.value) && props.lockScroll)

watch(() => props.open, async (open, _, onCleanup) => {
  if (typeof window === 'undefined' || (!open && !presented.value)) return
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => {
    cancelled = true
    clearTimeout(timer)
  })

  if (open && !presented.value) {
    mounted.value = true
    presented.value = true
    await nextTick()
    if (cancelled) return
    // Establish the offscreen starting position only for a newly shown sheet.
    elementOf(surface.value)?.getBoundingClientRect()
  }
  raised.value = open

  const finish = () => {
    if (cancelled || open !== props.open) return
    if (open) emit('after-enter')
    else {
      presented.value = false
      emit('after-leave')
    }
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await nextTick()
    finish()
  } else {
    timer = setTimeout(finish, open ? enterDuration : leaveDuration)
  }
}, { immediate: true })
// #endif
</script>

<template>
  <!-- #ifdef H5 -->
  <component :is="rootPortal ? WdRootPortal : 'div'" v-if="mounted">
    <view v-show="presented" class="mobile-sheet-frame" :class="{ 'mobile-sheet-frame--raised': raised }"
      :style="{ zIndex, '--mobile-sheet-motion-duration': (raised ? enterDuration : leaveDuration) + 'ms' }"
      :inert="!open || undefined">
      <view class="mobile-sheet-frame__scrim" aria-hidden="true" @click="dismiss" />
      <view ref="surface" class="wd-popup wd-popup--bottom mobile-sheet-frame__surface"
        :class="{ 'mobile-sheet-frame__surface--glass': glass }" :style="panelStyle">
        <slot />
      </view>
    </view>
  </component>
  <!-- #endif -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  <Teleport v-if="nativePresented" :to="nativeOverlayHost?.selector || ''" :disabled="!nativeOverlayHost">
  <view class="mobile-native-sheet-frame" :style="{ zIndex: nativeZIndex }">
    <view class="mobile-native-sheet-frame__scrim" aria-hidden="true" @click="dismiss" @touchmove.stop.prevent />
    <view class="mobile-native-sheet-frame__surface" :style="panelStyle"><slot /></view>
  </view>
  </Teleport>
  <!-- #endif -->
  <!-- #ifndef H5 || APP && VUE3-VAPOR -->
  <wd-popup :model-value="open" position="bottom" :root-portal="popupPortal(rootPortal)" :z-index="zIndex"
    :duration="open ? enterDuration : leaveDuration" :lock-scroll="lockScroll"
    :close-on-click-modal="dismissible" :custom-style="popupPositionStyle('bottom') + panelStyle"
    :modal-style="popupScrimStyle()"
    @update:model-value="dismiss" @after-enter="emit('after-enter')" @after-leave="emit('after-leave')">
    <slot />
  </wd-popup>
  <!-- #endif -->
</template>

<style scoped>
/* #ifdef APP && VUE3-VAPOR */
.mobile-native-sheet-frame { display: flex; flex-direction: column; position: fixed; left: 0; top: 0; right: 0; bottom: 0; justify-content: flex-end; align-items: center; }
.mobile-native-sheet-frame__scrim { position: absolute; left: 0; top: 0; right: 0; bottom: 0; background-color: rgba(0,0,0,.55); }
.mobile-native-sheet-frame__surface { position: relative; width: 100%; }
/* #endif */
/* #ifdef H5 */
.mobile-sheet-frame {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.mobile-sheet-frame__scrim {
  position: absolute;
  inset: 0;
  background: var(--wot-overlay-bg, rgb(0 0 0 / 55%));
  opacity: 0;
  transition: opacity var(--mobile-sheet-motion-duration) ease;
}
.mobile-sheet-frame__surface {
  position: absolute;
  inset-inline: 0;
  bottom: 0;
  max-height: 100%;
  transform: translateY(100%);
  transition: transform var(--mobile-sheet-motion-duration) cubic-bezier(.4, 0, 1, 1);
}
/* Body portals do not match workbench ancestor selectors. Scope the material
   to the frame itself and use the opener's shared theme roles. */
.mobile-sheet-frame__surface--glass :deep(.mobile-sheet__close.mobile-action) {
  border-radius: 50%;
  background-color: var(--mobile-workspace-canvas, var(--mobile-workspace-surface));
}
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .mobile-sheet-frame__surface--glass {
    --mobile-sheet-frame-fill: var(--mobile-glass-rail, var(--mobile-workspace-surface, #fff));
    --mobile-sheet-content-fill: transparent;
    box-shadow: inset 0 0 0 1px var(--mobile-glass-line, var(--mobile-workspace-line)),
      var(--mobile-glass-shadow, 0 8px 24px rgb(0 0 0 / 16%));
    -webkit-backdrop-filter: blur(16px) saturate(1.2);
    backdrop-filter: blur(16px) saturate(1.2);
  }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
  .mobile-sheet-frame__surface--glass {
    --mobile-sheet-frame-fill: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface, #fff)));
    --mobile-sheet-content-fill: var(--mobile-sheet-surface);
    box-shadow: none;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
.mobile-sheet-frame--raised .mobile-sheet-frame__scrim {
  opacity: 1;
  pointer-events: auto;
}
.mobile-sheet-frame--raised .mobile-sheet-frame__surface {
  transform: translateY(0);
  transition-timing-function: cubic-bezier(.32, .72, 0, 1);
  pointer-events: auto;
}
@media (prefers-reduced-motion: reduce) {
  .mobile-sheet-frame__scrim,
  .mobile-sheet-frame__surface {
    transition: none;
  }
}
/* #endif */
</style>
