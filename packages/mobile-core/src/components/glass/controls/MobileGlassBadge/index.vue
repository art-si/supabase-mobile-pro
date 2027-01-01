<script setup lang="ts">
import { computed } from 'vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
// #ifdef APP && VUE3-VAPOR
import type { BadgeBackdrop } from '../../../../utils/glass/models/glass-badge-model'
import { inject } from 'vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import { useNativeBadge } from '../../../../composables/glass/controls/native-glass-badge'
// #endif

const props = defineProps<{
  label:string; flow?:boolean; speed?:number; tint?:number; dotColor?:string
  paint?:string; ink?:string; width?:number; compact?:boolean; warm?:boolean; counter?:boolean
  // #ifdef APP && VUE3-VAPOR
  backdrop?:BadgeBackdrop; accelerated?:boolean
  // #endif
}>()
const glass = useControlGlass()
const flowing = computed(() => !!props.flow && glass.value)
// #ifdef APP && VUE3-VAPOR
// Vapor needs the resolved palette here. A CSS alias on a component host
// does not reliably reach its nested native text.
const palette = inject(systemInsetsKey, null)
const compactFill = computed(() => props.compact
  ? props.paint ?? palette?.value?.[props.warm ? '--tms-orange-soft' : '--mobile-workspace-accent-surface']
  : undefined)
const compactInk = computed(() => props.compact
  ? props.ink ?? palette?.value?.[props.warm ? '--tms-orange-strong' : '--mobile-workspace-accent']
  : undefined)
const compactGlass = computed(() => {
  if (!glass.value || !props.compact || flowing.value || props.counter) return undefined
  // Vapor supports one outer shadow. Keep the inset light on an absolute
  // overlay so that the label and its row retain their measured size.
  const dark = palette?.value?.['--mobile-glass-track'] === '#34353b'
  return {
    shadow: '0 3px 8px ' + (palette?.value?.['--glass-shade'] || 'rgba(20,20,42,.071)'),
    rim: {
      borderTopColor: dark ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.55)',
      borderBottomColor: dark ? 'rgba(0,0,0,.24)' : 'rgba(22,23,58,.08)'
    }
  }
})
const widthPx = computed(() => Math.max(22,props.width ?? 64))
const { id, canvasId, painted, nativeStrip } = useNativeBadge(props, () => flowing.value, () => widthPx.value)
// #endif
</script>
<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view :id="id" class="glass-badge" :class="{ 'glass-badge--flow':flowing, 'glass-badge--compact':compact && !flowing, 'glass-badge--warm':warm && !flowing, 'glass-badge--counter':counter }" :aria-label="label"
    :style="flowing ? { width:widthPx+'px', backgroundColor:painted ? 'transparent' : paint } : compact ? { backgroundColor:compactFill, boxShadow:compactGlass?.shadow } : undefined">
    <view v-if="compactGlass" class="glass-badge__rim" aria-hidden="true" :style="compactGlass.rim" />
    <text class="glass-badge__label" :class="{ 'glass-badge__label--flow':flowing, 'glass-badge__label--compact':compact && !flowing, 'glass-badge__label--warm':warm && !flowing, 'glass-badge__label--counter':counter }"
      :style="{opacity:painted && flowing ? 0 : 1, color:flowing ? ink : compactInk}">{{ label }}</text>
    <view v-if="flowing && nativeStrip" :id="id+'-strip'" aria-hidden="true" class="glass-badge__canvas"
      :style="{width:(widthPx+12)+'px'}" />
    <canvas v-if="flowing && !nativeStrip" :id="canvasId" type="2d" aria-hidden="true" class="glass-badge__canvas"
      :style="{width:(widthPx+12)+'px',opacity:painted ? 1 : 0}" />
  </view>
  <!-- #endif -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <view class="glass-badge" :data-speed="speed" :data-tint="tint" :data-dot="dotColor"
    :style="flowing ? { '--badge-paint':paint, '--badge-ink':ink, width:width ? width+'px' : undefined } : undefined"
    :class="{ 'glass-badge--flow':flowing, 'glass-badge--compact':compact && !flowing, 'glass-badge--warm':warm && !flowing, 'glass-badge--counter':counter }" :aria-label="label">
    <text class="glass-badge__label" :class="{ 'glass-badge__label--flow':flowing, 'glass-badge__label--compact':compact && !flowing, 'glass-badge__label--warm':warm && !flowing, 'glass-badge__label--counter':counter }">{{ label }}</text>
    <!-- #ifdef H5 -->
    <view v-if="flowing" aria-hidden="true" class="glass-badge__fallback">
      <!-- GlassLayer uses one five-second loop for the CSS fallback.
           The painted lens reads the badge's own speed from data-speed. -->
      <view class="glass-badge__loop">
        <view v-for="n in 4" :key="n" class="glass-badge__repeat">
          <text class="glass-badge__word">{{ label }}</text><view class="glass-badge__dot" :style="{backgroundColor:dotColor}" />
        </view>
      </view>
    </view>
    <!-- #endif -->
  </view>
  <!-- #endif -->
</template>
<style scoped lang="scss">
.glass-badge { display:flex; align-self:flex-start; border-radius:18px; padding:6px 14px; background-color:var(--mobile-workspace-surface); }
.glass-badge__label { color:var(--mobile-workspace-ink); font-size:14px; font-weight:650; }
.glass-badge--compact {
  flex-shrink:1; align-self:auto; align-items:center; justify-content:center;
  padding:4px 8px; border-radius:12px;
  background-color:var(--mobile-badge-fill,var(--mobile-workspace-surface));
}
.glass-badge__label--compact {
  font-size:var(--mobile-type-caption,12px); line-height:1.4; font-weight:500;
  color:var(--mobile-badge-ink,var(--mobile-workspace-accent));
}
.glass-badge--warm { background-color:var(--mobile-badge-warm-fill,var(--mobile-workspace-surface)); }
.glass-badge__label--warm { color:var(--mobile-badge-warm-ink,var(--mobile-workspace-ink)); }
.glass-badge--counter {
  box-sizing:border-box; min-width:17px; min-height:17px; border-radius:12px; padding:0 4px;
  align-items:center; justify-content:center; background-color:var(--mobile-workspace-accent,#4f46e5);
}
.glass-badge__label--counter {
  color:var(--mobile-workspace-on-accent,#fff); font-size:11px; font-weight:700; line-height:15px;
}
/* #ifdef APP && VUE3-VAPOR */
.glass-badge--compact { position:relative; overflow:visible; }
.glass-badge__rim {
  position:absolute; left:0; right:0; top:0; bottom:0; pointer-events:none;
  border:1px solid transparent; border-radius:12px;
}
.glass-badge--flow {
  position:relative; height:22px; padding:0; align-items:center; justify-content:center;
  background-color:var(--mobile-workspace-accent); overflow:visible; pointer-events:none;
}
.glass-badge__label--flow { color:var(--mobile-workspace-on-accent,#fff); font-size:12px; font-weight:600; }
.glass-badge__canvas { position:absolute; left:-6px; top:-8px; height:56px; pointer-events:none; }
/* #endif */
/* #ifdef H5 */
.glass-badge--flow {
  pointer-events:none; font-weight:600; font-size:12px; letter-spacing:-.01em;
  width:64px; height:22px; padding:0; align-items:center; justify-content:center;
  background:var(--badge-paint,var(--mobile-workspace-accent)); color:var(--badge-ink,var(--mobile-workspace-on-accent,#fff));
}
.glass-badge--flow .glass-badge__label {
  color:inherit; font-size:12px; font-weight:600; line-height:1; white-space:nowrap;
  transition-property:none !important;
}
.glass-badge { position:relative; box-shadow:var(--lens-rim),0 3px 8px var(--glass-shade,#14142a12); }
.glass-badge[data-glass-moving] { box-shadow:none; background:transparent; }
.glass-badge[data-glass-moving] .glass-badge__label { opacity:0; }
.glass-badge__fallback { display:none; }
@media (prefers-reduced-motion:no-preference) and (forced-colors:none) and (prefers-contrast:no-preference) {
  @supports (mask-image:linear-gradient(black,transparent)) {
    .glass-badge--flow:not([data-glass-moving]):not([data-speed="0"]) {
      .glass-badge__fallback {
        display:flex; position:absolute; inset:0; overflow:hidden; border-radius:inherit;
        mask-image:linear-gradient(to right,transparent,#000 18%,#000 82%,transparent);
      }
      .glass-badge__label { opacity:0; }
      .glass-badge__loop { display:flex; flex:none; width:max-content; align-items:center; animation:badge-loop 5s linear infinite; }
      .glass-badge__repeat { display:flex; align-items:center; white-space:nowrap; }
      .glass-badge__word { padding:0 4px; }
      .glass-badge__dot { width:4px; height:4px; background:currentColor; }
    }
  }
}
@media (prefers-reduced-transparency:reduce) {
  .glass-badge--flow:not([data-glass-moving]):not([data-speed="0"]) .glass-badge__fallback { display:none; }
  .glass-badge--flow:not([data-glass-moving]):not([data-speed="0"]) .glass-badge__label { opacity:1; }
}
@keyframes badge-loop { to { transform:translateX(-50%); } }
/* #endif */
</style>
