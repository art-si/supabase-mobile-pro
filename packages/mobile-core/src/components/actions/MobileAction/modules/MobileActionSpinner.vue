<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { asciiBase64 } from '../../../../utils/glass/native/native-glass-glyph'

// The H5 uni-button indicator advances one of twelve spokes per frame.
const shades = ['e9e9e9', '989697', '9b999a', 'a3a1a2', 'aba9aa', 'b2b2b2',
  'bab8b9', 'c2c0c1', 'cbcbcb', 'd2d2d2', 'dadada', 'e2e2e2']
const spokes = shades.map((fill, i) =>
  `<rect x="46.5" y="10" width="7" height="20" rx="3.5" ry="5" fill="#${fill}" transform="rotate(${i * 30} 50 50)"/>`
).join('')
const icon = 'data:image/svg+xml;base64,' + asciiBase64(
  `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 100 100">${spokes}</svg>`
)
const frame = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const start = Date.now()
  timer = setInterval(() => {
    frame.value = Math.round((Date.now() - start) * 12 / 1000) % 12
  }, 1000 / 12)
})
onBeforeUnmount(() => { if (timer !== undefined) clearInterval(timer) })
</script>

<template>
  <image class="mobile-action-spinner" :src="icon" aria-hidden="true"
    :style="{ transform: 'rotate(' + frame * 30 + 'deg)' }" />
</template>

<style scoped>
.mobile-action-spinner { width: 18px; height: 18px; flex-shrink: 0; }
</style>
