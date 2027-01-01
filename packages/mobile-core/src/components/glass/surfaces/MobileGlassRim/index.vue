<script setup lang="ts">
import { computed, inject, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
// #ifdef APP-ANDROID && VUE3-VAPOR
import { updateGlassCard } from '../../../../utils/glass/render/glass-bridge'
import { cardLightFrame } from '../../../../utils/glass/render/glass-surface'
import { useNativeGlassReturn } from '../../../../composables/glass/controls/native-glass-return'
// #endif
// #ifdef APP-HARMONY
import { sheetVisibilityKey } from '../../../../composables/overlays/overlay-identity'
// #endif
// #ifdef APP && VUE3-VAPOR
import { tabPanelMoving } from '../../../../composables/layout/native-motion'
import { observeCardCanvas } from '../../../../utils/glass/native/native-glass-surface'
// #endif
import { openTrackCanvas } from '../../../../utils/glass/native/native-glass-tracks'
import { actionPaper, actionTint, paintNativeSurface, type GlassParent } from '../../../../utils/glass/native/native-glass-surface'
import { paintRoundIcon } from '../../../../utils/glass/native/native-glass-icon'
import type { CardLightConcentration } from '../../../../utils/glass/render/glass-surface'
import type { PressLight } from '../../../../utils/glass/motion/glass-button-motion'
const props = defineProps<{
  panel?: boolean; menu?: boolean; rail?: boolean; area?: boolean; sheet?: boolean; tinted?: boolean; traveling?: boolean
  field?: boolean; action?: boolean; search?: boolean; card?: boolean; cardLight?: CardLightConcentration
  roundIcon?: boolean; gleam?: PressLight; frost?: boolean; radius?: number
}>()
const palette = inject(systemInsetsKey, null)
// #ifdef APP-HARMONY
const enclosingSheet = inject(sheetVisibilityKey, null)
// #endif
// #ifdef APP && VUE3-VAPOR
const panelMoving = inject(tabPanelMoving, null)
// #endif
const dark = computed(() => palette?.value['--mobile-glass-track'] === '#34353b')
const owner = getCurrentInstance()!
const id = 'glass-rim-' + owner.uid
const painted = ref(false)
const cardCanvas = ref(false)
const cardLayer = computed(() => {
  // #ifdef APP-ANDROID && VUE3-VAPOR
  if (props.card && !cardCanvas.value && typeof updateGlassCard === 'function') return id + '-card'
  // #endif
  return ''
})
const optical = computed(() => props.card || props.field || props.search || props.tinted)
const actionFace = computed(() => props.action && !dark.value && (props.frost || props.tinted))
const hybrid = computed(() => {
  // H5's clear round action uses the same light face as a clear capsule.
  // The bevel-only painter leaves a dark centre and a bright lower ring.
  return !!(props.action && !dark.value && !props.tinted && (props.frost || props.roundIcon))
})
const corner = computed(() => props.radius == null ? undefined : {borderRadius:props.radius+'px'})
const accent = computed(() => palette?.value['--mobile-workspace-accent'] || '')
const canvasColor = computed(() => palette?.value['--mobile-workspace-canvas'] || '#f2f3f6')
let revision = 0
let retry: ReturnType<typeof setTimeout> | undefined
let resume: (() => void) | undefined
let stopCardObserver: (() => void) | undefined
let draw: (() => boolean) | undefined
function redraw() {
  const current = ++revision
  resume?.()
  if (!props.card) {
    stopCardObserver?.()
    stopCardObserver = undefined
  }
  draw = undefined
  clearTimeout(retry)
  // Leave a moving card's last frame visible until the next draw.
  if (!props.card) painted.value = false
  if (!optical.value) return
  // Vapor can replace the canvas backing store during the first page
  // layout. Repaint once after navigation even if the first draw succeeded.
  function paint(attempt: number) {
    if (current !== revision) return
    // #ifdef APP && VUE3-VAPOR
    // Only postpone pending work. Existing canvas pixels stay visible on exit.
    if (panelMoving?.value) {
      resume = watch(panelMoving, () => paint(attempt), { once: true, flush: 'post' })
      return
    }
    // #endif
    const host = uni as unknown as { getElementById?: (id: string) => (GlassParent & { getBoundingClientRect: () => { width: number; height: number } }) | null }
    // #ifdef APP && VUE3-VAPOR
    // Collapsed cards may expose an element before they have a 2D context.
    if (props.card && !stopCardObserver) {
      try {
        const element = host.getElementById?.(cardLayer.value || id)
        if (element) stopCardObserver = observeCardCanvas(element, element.getBoundingClientRect(), redraw)
      } catch {
        // Navigation may detach the element before the deferred paint.
      }
    }
    // #endif
    // #ifdef APP-ANDROID && VUE3-VAPOR
    if (cardLayer.value) {
      let status = 0
      try {
        const bounds = host.getElementById?.(cardLayer.value)?.getBoundingClientRect()
        if (bounds && bounds.width > 4 && bounds.height > 4 && /^#[0-9a-f]{6}$/i.test(accent.value)) {
          const f = cardLightFrame(bounds.width, bounds.height, dark.value, .10, props.cardLight)
          status = updateGlassCard(cardLayer.value, parseInt(accent.value.slice(1), 16),
            f.x, f.y, f.radius, f.squash, f.stop, f.alpha, f.edgeX, f.edgeY, f.edgeRadius, f.edgeStop, f.edgeAlpha)
        }
      } catch { status = -1 }
      if (current !== revision) return
      if (status > 0) painted.value = true
      else if (status === 0 && attempt < 4) retry = setTimeout(() => paint(attempt + 1), 60 * (1 << attempt))
      else if (status < 0 || !stopCardObserver) {
        // Keep the vector path for consumers without the optional native bridge.
        stopCardObserver?.()
        stopCardObserver = undefined
        cardCanvas.value = true
      }
      return
    }
    // #endif
    openTrackCanvas(id, owner.proxy, ctx => {
      if (current !== revision) return
      const canvas = host.getElementById?.(id)
      const bounds = canvas?.getBoundingClientRect()
      if (current !== revision || !bounds?.width || !bounds.height) return
      const { width, height } = bounds
      // The transparent heading of a Harmony sheet can expose the dimmed
      // backdrop to the segmented control. Keep its rail on the page palette.
      const useCanvas = props.card
        // #ifdef APP-HARMONY
        || (props.rail && props.frost && !!enclosingSheet)
        // #endif
      const paper = useCanvas ? canvasColor.value : props.frost ? actionPaper(canvas) : hybrid.value ? canvasColor.value : undefined
      const pigment = props.action && props.tinted ? actionTint(canvas) : undefined
      const smoothCaps = props.action && palette?.value['--mobile-auth-workspace-material'] === '1'
      // Keep layout and bridge lookups out of the animation loop.
      draw = () => props.roundIcon && !hybrid.value
        ? paintRoundIcon(ctx, width, height, props.gleam, canvasColor.value)
        : paintNativeSurface(ctx, width, height, props, dark.value, pigment || accent.value, props.gleam, paper, hybrid.value, smoothCaps)
      painted.value = draw()
    })
    if (attempt === 0) retry = setTimeout(() => paint(1), 640)
    else if (attempt === 1 && !painted.value) retry = setTimeout(() => { if (!painted.value) paint(2) }, 720)
  }
  paint(0)
}
onMounted(redraw)
// #ifdef APP-ANDROID && VUE3-VAPOR
useNativeGlassReturn(() => { if (optical.value) redraw() })
// #endif
watch(() => props.gleam, () => {
  if (!draw) return
  try { painted.value = draw() } catch { painted.value = false; draw = undefined }
})
watch([dark, accent, canvasColor, optical, cardLayer, () => props.roundIcon, () => props.frost, () => props.tinted, () => props.card, () => props.cardLight, () => props.radius, () => palette?.value['--mobile-window-width'], () => palette?.value['--mobile-text-scale']], redraw, { flush: 'post' })
onBeforeUnmount(() => { revision++; resume?.(); stopCardObserver?.(); draw = undefined; clearTimeout(retry) })
</script>

<template>
  <view class="glass-rim" :style="corner" :class="{ 'glass-rim--sheet': sheet, 'glass-rim--area': area, 'glass-rim--panel': panel, 'glass-rim--menu': menu, 'glass-rim--menu-dark': menu && dark, 'glass-rim--card': card, 'glass-rim--dark': dark, 'glass-rim--rail': rail, 'glass-rim--tinted': tinted, 'glass-rim--action-face': actionFace, 'glass-rim--round': roundIcon, 'glass-rim--hybrid': hybrid && !painted, 'glass-rim--painted': painted, 'glass-rim--traveling': traveling, 'glass-rim--night-lens': traveling && dark }" aria-hidden="true">
    <!-- #ifdef APP-ANDROID && VUE3-VAPOR -->
    <view v-if="cardLayer" :id="cardLayer" :flatten="false" class="glass-rim__light" aria-hidden="true" />
    <!-- #endif -->
    <canvas v-if="optical && !cardLayer" :id="id" type="2d" class="glass-rim__light" :style="{ opacity: actionFace || painted ? 1 : 0 }" aria-hidden="true" />
    <view v-if="!dark && (search || action) && !roundIcon && !hybrid && !(actionFace && painted)" class="glass-rim__edge" :style="corner" :class="{ 'glass-rim__edge--tinted': tinted }" />
    <view v-if="!rail && !optical" class="glass-rim__inner" :class="{ 'glass-rim__inner--sheet': sheet, 'glass-rim__inner--panel': panel }" />
  </view>
</template>

<style scoped>
.glass-rim, .glass-rim__inner {
  position: absolute;
  pointer-events: none;
  border-radius: 999px;
}
.glass-rim {
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  border: 1px solid rgba(255,255,255,.62);
  border-right-color: rgba(255,255,255,.22);
  border-bottom-color: rgba(255,255,255,.4);
  background-image:linear-gradient(to bottom right, rgba(255,255,255,.22), rgba(255,255,255,.02), rgba(60,70,100,.04), rgba(255,255,255,.14));
}
.glass-rim__inner {
  top: 1px;
  bottom: 1px;
  left: 1px;
  right: 1px;
  border: 2px solid rgba(255,255,255,.12);
  border-top-color: rgba(255,255,255,.38);
  border-bottom-color: rgba(255,255,255,.26);
  box-shadow: 0 1px 5px rgba(22,32,50,.19);
}
/* #ifdef APP && VUE3-VAPOR */
/* Vapor supports one outer shadow per view. Clipping the offset inner
   shadow at the rim gives a soft inset without covering the label. */
.glass-rim {
  overflow: hidden;
  border-top-color: rgba(75,80,104,.10);
  border-left-color: rgba(83,87,111,.08);
  border-right-color: rgba(255,255,255,.65);
  border-bottom-color: rgba(255,255,255,.72);
  background-image: linear-gradient(to bottom, rgba(42,41,68,.12), rgba(56,55,85,.03), rgba(65,68,92,.014), rgba(255,255,255,.16), rgba(255,255,255,.63));
}
.glass-rim--tinted {
  background-image: linear-gradient(to bottom, rgba(0,0,0,.12), rgba(0,0,0,.02), rgba(255,255,255,.07));
  border-top-color: rgba(255,255,255,.42);
  border-bottom-color: rgba(255,255,255,.28);
}
/* A moving lens must remain transparent to the track. Keep this lighting
   on a separate layer so the thumb can settle to a solid selection. */
.glass-rim--traveling {
  border-top-color: rgba(55,55,78,.20);
  border-left-color: rgba(72,72,94,.16);
  border-right-color: rgba(255,255,255,.42);
  border-bottom-color: rgba(255,255,255,.62);
  background-image: linear-gradient(to bottom, rgba(60,60,86,.22), rgba(88,88,112,.12), rgba(113,113,138,.07), rgba(255,255,255,.1), rgba(255,255,255,.4));
}
.glass-rim--night-lens {
  border-color:rgba(255,255,255,.06);
  background-image:linear-gradient(to bottom, rgba(255,255,255,.11), rgba(255,255,255,.055), rgba(255,255,255,.08), rgba(255,255,255,.04));
}
.glass-rim__inner {
  top: 4px;
  bottom: 3px;
  left: 4px;
  right: 3px;
  border-width: 0;
  box-shadow: -2px -2px 8px rgba(38,38,70,.19);
}
.glass-rim--sheet {
  border-radius: 32px 32px 0 0;
  bottom: -18px;
  border-color: rgba(255,255,255,.62);
  background-image: none;
}
.glass-rim__inner--sheet {
  top: 7px;
  right: 7px;
  left: 7px;
  border-radius: 25px 25px 0 0;
  box-shadow: 0 0 9px rgba(45,49,69,.15);
}
.glass-rim--area { border-radius: 20px; }
/* #endif */
.glass-rim--panel {
  border-radius: 28px;
  border-color:var(--mobile-glass-panel-edge,rgba(255,255,255,.46));
  background-image:none;
}
.glass-rim__inner--panel { border-radius: 26px; opacity:.42; }
.glass-rim--dark { opacity:.2; }
.glass-rim--menu { border-radius:24px; border-color:rgba(255,255,255,.56); }
.glass-rim--menu-dark { opacity:1; border-color:rgba(255,255,255,.21); }
.glass-rim--rail { opacity:.28; }
.glass-rim__edge {
  position:absolute; pointer-events:none; top:0; right:0; bottom:0; left:0;
  border-radius:999px;
  border:2px solid rgba(255,255,255,.84);
  border-top-color:rgba(255,255,255,.42);
  /* Android paints the shadow through the transparent centre. */
  /* #ifdef APP-HARMONY */
  box-shadow:0 2px 4px rgba(35,36,60,.12);
  /* #endif */
}
.glass-rim__edge--tinted { opacity:.25; }
.glass-rim--action-face { border-width:0; }
.glass-rim--round {
  border-width:0;
  background-image:linear-gradient(to bottom, rgba(42,41,68,.26), rgba(60,61,110,.13), rgba(60,61,110,.12), rgba(255,255,255,.48));
}
/* Keep the first frame pale while the native canvas is being attached. */
.glass-rim--hybrid {
  background-image: linear-gradient(to bottom, rgba(0,0,0,.019), rgba(0,0,0,0), rgba(255,255,255,.12));
}
/* No need to allocate pixels behind a long feed or a full-size photo. */
.glass-rim--card { max-height:220px; border-width:0; background-image:none; }
.glass-rim--painted { background-image:none; border-color:transparent; opacity:1; }
.glass-rim__light { position:absolute; left:0; top:0; width:100%; height:100%; pointer-events:none; }
</style>
