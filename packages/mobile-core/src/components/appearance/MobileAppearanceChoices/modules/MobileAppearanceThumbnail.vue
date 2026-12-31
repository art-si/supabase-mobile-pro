<script setup lang="ts">
import { computed, inject } from 'vue'
import { useDisplaySettings } from '../../../../stores/appearance/display-settings'
import { asciiBase64 } from '../../../../utils/glass/native/native-glass-glyph'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'

const props = defineProps<{
  kind: 'mode' | 'black' | 'dock' | 'motion' | 'glass' | 'icons'
  value: string
}>()
const palette = inject(systemInsetsKey, null)
const settings = useDisplaySettings()?.settings

function rect(x: number, y: number, w: number, h: number, radius: number, fill: string, opacity = 1) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" fill-opacity="${opacity}"/>`
}

function screen(dark: boolean, accent: string) {
  const { kind, value } = props
  const black = (kind === 'black' ? value : settings?.black) === '纯黑'
  const fixed = kind !== 'glass' && (kind === 'dock' ? value : settings?.dock) === '固定'
  const glass = kind === 'glass' ? value : settings?.glass
  const page = dark ? (black ? '#000' : '#25262b') : '#efedf0'
  const card = dark ? (black ? '#1b1b1e' : '#393a40') : '#fff'
  const ink = dark ? '#fafaff' : '#42434b'
  const canvas = rect(0, 0, 44, 30, 0, page)

  function list() {
    const icons = kind === 'icons'
    const rows = kind === 'glass' ? [0, 1, 2, 3] : [0, 1, 2]
    return rows.map(i => {
      const y = icons ? i * 9 + 2 : i * 7 + 1
      const filled = icons && value === '填充'
      const badge = icons
        ? `<rect x="5" y="${y + 1}" width="5" height="5" rx="1.5" stroke="${accent}" fill="${filled ? accent : 'none'}"/>`
        : rect(5, y + 1.5, 3, 3, 1.5, ink, .16)
      return rect(3, y, 38, icons ? 8 : 6, 3, card) + badge
        + rect(12, y + 2, i === 3 ? 20 : 10 - i * 2, 1.5, 1, ink, .46)
        + rect(12, y + 4.5, 15 - i, 1, .5, ink, .16)
        + rect(35, y + 2, 3, 2, 1, ink, .2)
    }).join('')
  }
  if (kind === 'icons') return canvas + list()

  function dashboard() {
    // Keep both charts in the split clip's coordinates. A translated group lost the right chart on Harmony.
    const charts = [4, 23].map(x => {
      const curve = `M${x + 1} 6Q${x + 4} 6 ${x + 6} 4T${x + 11} 5T${x + 16} 4`
      return rect(x, -2, 17, 11, 3, card) + rect(x + 1.5, 1, 7, 1.5, 1, ink, .27)
        + `<path d="${curve}V8H${x + 1}Z" fill="${accent}" fill-opacity=".21"/>`
        + `<path d="${curve}" fill="none" stroke="${accent}" stroke-width=".55"/>`
    }).join('')
    return charts + rect(3, 10, 38, 10, 3, card) + rect(5, 11.5, 13, 1.5, 1, ink, .37)
      + rect(5, 14.5, 34, 4, 2, ink, .12) + rect(5, 14.5, 11, 4, 2, accent)
      + rect(10, 15.5, 1.5, 1.5, 1, card)
  }

  const active = kind === 'motion' || kind === 'glass' ? 1 : 0
  let body = kind === 'glass' ? list() : dashboard()
  if (kind === 'motion') {
    body = value === '滑动'
      ? `<g transform="translate(-24 0)">${body}</g><g transform="translate(20 0)">${list()}</g>`
      : `<g opacity=".45">${body}</g><g opacity=".55">${list()}</g>`
  }

  const opacity = glass === '无' ? 1 : glass === '极致' ? .55 : .8
  const dock = fixed ? rect(0, 22, 44, 8, 0, card)
    : rect(3, 20, 38, 8, 4, '#000', .13) + rect(3, 19, 38, 8, 4, card, opacity)
      + `<rect x="3" y="19" width="38" height="8" rx="4" fill="none" stroke="#fff" stroke-opacity="${1 - opacity}"/>`
  const tabs = [0, 1, 2, 3].map(i => {
    const x = fixed ? 5.5 + i * 11 : 8.5 + i * 9
    const y = fixed ? 25 : 22
    const tint = i === active ? accent : ink
    return (i === active ? rect(x - 4, y - 2, 8, fixed ? 4 : 6, 3, accent, .17) : '')
      + rect(x - 1, y - 1, 2, 2, 1, tint) + rect(x - 2, y + 1.8, 4, 1, .5, tint, .7)
  }).join('')
  return canvas + body + dock + tabs
}

const source = computed(() => {
  const { kind, value } = props
  const dark = kind === 'mode' ? value === 'dark' : kind === 'black' || palette?.value['--mobile-glass-track'] === '#34353b'
  const token = palette?.value['--mobile-workspace-accent'] || ''
  const accent = /^#[a-f0-9]{6}$/i.test(token) ? token : '#40678a'
  let content = screen(dark, accent)
  if (kind === 'mode' && value === 'auto') {
    content += '<clipPath id="split"><path d="M30 0H44V30H14Z"/></clipPath>'
      + `<g clip-path="url(#split)">${screen(true, accent)}</g>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="176" height="120" viewBox="0 0 44 30">${content}</svg>`
  return 'data:image/svg+xml;base64,' + asciiBase64(svg)
})
</script>

<template>
  <image class="appearance-thumbnail" :src="source" aria-hidden="true" mode="aspectFit" />
</template>

<style scoped>
.appearance-thumbnail { width: 44px; height: 30px; flex-shrink: 0; border-radius: 8px; }
</style>
