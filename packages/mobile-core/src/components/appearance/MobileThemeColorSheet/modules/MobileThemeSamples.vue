<script setup lang="ts">
import { computed } from 'vue'
import { defaults, displayPalette, useDisplaySettings } from '../../../../stores/appearance/display-settings'
import { asciiBase64 } from '../../../../utils/glass/native/native-glass-glyph'

const props = defineProps<{ color: string }>()
const settings = useDisplaySettings()?.settings

function sample(dark: boolean) {
  const color = /^#[a-f0-9]{6}$/i.test(props.color) ? props.color : '#40678a'
  const theme = displayPalette({ ...(settings || defaults), color }, color, dark, false)
  const page = theme['--mobile-workspace-canvas']
  const surface = theme['--mobile-workspace-surface']
  const accent = theme['--mobile-workspace-accent']
  const contrast = theme['--mobile-workspace-on-accent']
  const ink = theme['--mobile-workspace-ink']
  const inset = theme['--mobile-workspace-line']

  function pill(x: number, y: number, w: number, h: number, fill: string, opacity = 1, r = h / 2) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" fill-opacity="${opacity}"/>`
  }

  const heading = pill(5, 7, 25, 4, ink, .72) + pill(59, 5, 8, 8, surface) + pill(62, 8, 2, 2, ink, .4)
  const summary = pill(5, 15, 62, 23, surface, 1, 6) + pill(39, 15, 28, 23, accent, .1, 7)
    + pill(49, 20, 13, 13, accent) + pill(53, 24, 1.5, 5, contrast) + pill(56.5, 24, 1.5, 5, contrast)
    + pill(9, 18, 11, 2.5, ink, .38) + pill(9, 23, 6, 6, inset) + pill(18, 23, 18, 3, ink, .72)
    + pill(18, 28, 9, 2, inset) + pill(9, 33, 9, 2.5, ink, .35) + pill(22, 33, 13, 2.5, ink, .35)
  const charts = pill(5, 40, 62, 21, surface, 1, 6) + pill(9, 43, 16, 2.5, ink, .38)
    + [9, 37].map((x, i) => `<g transform="translate(${x} 47)">`
      + pill(0, 0, 26, 11, inset, 1, 3) + pill(2, 2, 8, 2, ink, .32)
      + `<path d="M1 7Q4 10 7 7T13 7T19 7T25 7V10H1Z" fill="${accent}" fill-opacity=".14"/>`
      + `<path d="M1 7Q4 10 7 7T13 7T19 7T25 7" fill="none" stroke="${accent}" stroke-width=".7" opacity="${i ? 1 : .55}"/></g>`
    ).join('')
  const controls = pill(5, 63, 62, 16, surface, 1, 6) + pill(9, 66, 14, 2.5, ink, .38)
    + [9, 27.5, 46].map((x, i) => pill(x, 71, 17, 6, i ? inset : accent)
      + pill(x + 7.5, 73, 2, 2, i ? ink : contrast, i ? .3 : 1)).join('')
  const fixed = settings?.dock === '固定'
  const dock = fixed ? pill(0, 83, 72, 13, surface, 1, 0)
    : pill(5, 80, 62, 12, '#000', .12) + pill(5, 79, 62, 12, surface, settings?.glass === '无' ? 1 : .8)
  const tabs = [0, 1, 2, 3].map(i => {
    const x = fixed ? 9 + i * 18 : 13.5 + i * 15
    const y = fixed ? 88 : 83.5
    const tint = i ? ink : accent
    return pill(x - 1.7, y - 1.7, 3.4, 3.4, tint, i ? .72 : 1) + pill(x - 3, y + 3, 6, 1.3, tint, .65)
  }).join('')
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="216" height="288" viewBox="0 0 72 96">'
    + pill(0, 0, 72, 96, page, 1, 0) + heading + summary + charts + controls + dock + tabs + '</svg>'
  return 'data:image/svg+xml;base64,' + asciiBase64(svg)
}

const light = computed(() => sample(false))
const dark = computed(() => sample(true))
</script>

<template>
  <view class="theme-samples" aria-hidden="true">
    <image class="theme-sample theme-sample--first" :src="light" mode="widthFix" />
    <image class="theme-sample" :src="dark" mode="widthFix" />
  </view>
</template>

<style scoped>
.theme-samples { display: flex; flex-direction: row; align-items: center; width: 100%; max-width: 156px; }
.theme-sample { width: 72px; min-width: 48px; flex-shrink: 1; min-height: 64px; max-height: 96px; border-radius: 14px; }
.theme-sample--first { margin-right: 12px; }
/* #ifdef H5 */
.theme-sample { height: auto; aspect-ratio: 3 / 4; }
/* #endif */
</style>
