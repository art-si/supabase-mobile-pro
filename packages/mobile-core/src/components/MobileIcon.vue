<script setup lang="ts">
import { computed } from 'vue'
import { iconGlyphs, type MobileIconName } from '../icons'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

// Bootstrap's asymmetric glyphs need small, size-relative adjustments to center their visible shapes.
const opticalAlignment: Partial<Record<MobileIconName, string>> = {
  check: 'translateX(-.033em)',
  flag: 'translateX(-.029em)',
  risk: 'translateX(-.029em)',
  refresh: 'translateY(.054em)',
  support: 'translateY(.033em)',
  message: 'translateY(.021em)'
}
// A label's visible strokes can sit below its line box's center.
const labelAlignment: Partial<Record<MobileIconName, string>> = {
  'arrow-right': 'translateY(.065em)',
  success: 'translateY(.08em)',
  expense: 'translateY(.04em)',
  nav: 'translateY(.04em)',
  box: 'translateY(.04em)',
  location: 'translateY(.045em)'
}

const props = withDefaults(defineProps<{
  name: string
  size?: string | number
  color?: string
  tone?: 'accent' | 'muted' | 'on-accent'
  containerClass?: string
  alignToLabel?: boolean
}>(), { size: 36, color: '' })

const iconName = computed(() => Object.prototype.hasOwnProperty.call(iconGlyphs, props.name)
  ? props.name as MobileIconName
  : 'info')
const iconSize = computed(() => typeof props.size === 'number' ? `${props.size}px` : props.size)
const glyphClass = computed(() => {
  if (props.tone) return 'mobile-icon__glyph--' + props.tone
  return props.alignToLabel ? 'mobile-icon__glyph--label' : ''
})
const iconStyle = computed(() => {
  const size = iconSize.value
  const dimensions = { width: size, height: size, fontSize: size }
  return props.color ? { ...dimensions, color: props.color } : dimensions
})
const glyphTransform = computed(() => [opticalAlignment[iconName.value], props.alignToLabel ? labelAlignment[iconName.value] : undefined]
  .filter(Boolean).join(' ') || undefined)
const glyphStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const fontSize = iconSize.value
  const font = props.color ? { fontSize, color: props.color } : { fontSize }
  const shift = glyphTransform.value
  // Vapor needs a length in pixels. Keep the glyph's em correction relative
  // to its own size and leave the surrounding touch target in place.
  if (!shift || !/^\d+(?:\.\d+)?px$/.test(fontSize)) return font
  const pixels = Number.parseFloat(fontSize)
  const transform = shift.replace(/(-?[\d.]+)em/g, (_, em) => Number((Number(em) * pixels).toFixed(3)) + 'px')
  return { ...font, transform }
  // #endif
  return glyphTransform.value ? { transform: glyphTransform.value } : {}
})
</script>

<template>
  <view
    class="mobile-icon"
    :class="props.containerClass || ''"
    :style="iconStyle"
    aria-hidden="true"
  >
    <text class="mobile-icon__glyph" :class="glyphClass" :style="glyphStyle">{{ iconGlyphs[iconName] }}</text>
  </view>
</template>

<style scoped lang="scss">
.mobile-icon {
  flex: 0 0 auto;
  /* #ifdef APP */
  display: flex;
  /* #endif */
  /* #ifndef APP */
  display: inline-flex;
  vertical-align: middle;
  /* #endif */
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.mobile-icon__glyph {
  /* #ifdef APP && VUE3-VAPOR */
  color: var(--mobile-workspace-ink, #172033);
  /* #endif */
  /* #ifndef APP */
  display: block;
  font-size: inherit;
  /* #endif */
  font-family: 'Mobile Pro Icons' !important;
  font-style: normal;
  font-weight: 400 !important;
  /* #ifndef APP */
  font-synthesis: none;
  -webkit-font-smoothing: antialiased;
  /* #endif */
  line-height: 1;
  /* #ifdef H5 */
  -webkit-text-size-adjust: none;
  /* #endif */
}
.mobile-icon__glyph--on-accent { color: var(--mobile-workspace-on-accent, #fff); }
/* #ifdef APP && VUE3-VAPOR */
.mobile-icon__glyph--label { color: var(--mobile-inline-label-color, #172033); }
.mobile-icon__glyph--accent { color: var(--mobile-workspace-accent, #0f766e); }
.mobile-icon__glyph--muted { color: var(--mobile-workspace-muted, #566174); }
/* #endif */
</style>
