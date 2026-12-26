<script setup lang="ts">
import { computed, inject, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { systemInsetsKey } from '../system-insets'
import { openTrackCanvas } from '../native-glass-tracks'
import { actionPaper, paintNativeSurface, type GlassParent } from '../native-glass-surface'
import { paintRoundIcon } from '../native-glass-icon'
import type { CardLightConcentration } from '../glass-surface'
import type { PressLight } from '../glass-button-motion'
const props = defineProps<{
  panel?: boolean; menu?: boolean; rail?: boolean; area?: boolean; sheet?: boolean; tinted?: boolean; traveling?: boolean
  field?: boolean; action?: boolean; search?: boolean; card?: boolean; cardLight?: CardLightConcentration
  roundIcon?: boolean; gleam?: PressLight; frost?: boolean
}>()
const palette = inject(systemInsetsKey, null)
const dark = computed(() => palette?.value['--mobile-glass-track'] === '#34353b')
const owner = getCurrentInstance()!
const id = 'glass-rim-' + owner.uid
const painted = ref(false)
const optical = computed(() => props.card || props.field || props.search || props.tinted)
const actionFace = computed(() => props.action && !dark.value && (props.frost || props.tinted))
const accent = computed(() => palette?.value['--mobile-workspace-accent'] || '')
const canvasColor = computed(() => palette?.value['--mobile-workspace-canvas'] || '#f2f3f6')
let revision = 0
let retry: ReturnType<typeof setTimeout> | undefined
let draw: (() => boolean) | undefined
function redraw() {
  const current = ++revision
  draw = undefined
  clearTimeout(retry)
  painted.value = false
  if (!optical.value) return
  // Vapor can replace the canvas backing store during the first page
  // layout. Repaint once after navigation even if the first draw succeeded.
  function paint(attempt: number) {
    if (current !== revision) return
    openTrackCanvas(id, owner.proxy, ctx => {
      if (current !== revision) return
      const host = uni as unknown as { getElementById?: (id: string) => (GlassParent & { getBoundingClientRect: () => { width: number; height: number } }) | null }
      const canvas = host.getElementById?.(id)
      const bounds = canvas?.getBoundingClientRect()
      if (!bounds?.width || !bounds.height) return
      const { width, height } = bounds
      const paper = props.frost ? actionPaper(canvas) : undefined
      // Keep layout and bridge lookups out of the animation loop.
      draw = () => props.roundIcon
        ? paintRoundIcon(ctx, width, height, props.gleam, canvasColor.value)
        : paintNativeSurface(ctx, width, height, props, dark.value, accent.value, props.gleam, paper)
      painted.value = draw()
    })
    if (attempt === 0) retry = setTimeout(() => paint(1), 640)
    else if (attempt === 1 && !painted.value) retry = setTimeout(() => { if (!painted.value) paint(2) }, 720)
  }
  paint(0)
}
onMounted(redraw)
watch(() => props.gleam, () => {
  if (!draw) return
  try { painted.value = draw() } catch { painted.value = false; draw = undefined }
})
watch([dark, accent, canvasColor, optical, () => props.roundIcon, () => props.frost, () => props.tinted, () => props.cardLight, () => palette?.value['--mobile-window-width'], () => palette?.value['--mobile-text-scale']], redraw, { flush: 'post' })
onBeforeUnmount(() => { revision++; draw = undefined; clearTimeout(retry) })
</script>

<template>
  <view class="glass-rim" :class="{ 'glass-rim--sheet': sheet, 'glass-rim--area': area, 'glass-rim--panel': panel, 'glass-rim--menu': menu, 'glass-rim--menu-dark': menu && dark, 'glass-rim--card': card, 'glass-rim--dark': dark, 'glass-rim--rail': rail, 'glass-rim--tinted': tinted, 'glass-rim--action-face': actionFace, 'glass-rim--round': roundIcon, 'glass-rim--painted': painted, 'glass-rim--traveling': traveling, 'glass-rim--night-lens': traveling && dark }" aria-hidden="true">
    <canvas v-if="optical" :id="id" type="2d" class="glass-rim__light" :style="{ opacity: painted ? 1 : 0 }" aria-hidden="true" />
    <view v-if="!dark && (search || action) && !roundIcon && !(actionFace && painted)" class="glass-rim__edge" :class="{ 'glass-rim__edge--tinted': tinted }" />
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
/* No need to allocate pixels behind a long feed or a full-size photo. */
.glass-rim--card { max-height:220px; border-width:0; background-image:none; }
.glass-rim--painted { background-image:none; border-color:transparent; opacity:1; }
.glass-rim__light { position:absolute; left:0; top:0; width:100%; height:100%; pointer-events:none; }
</style>
