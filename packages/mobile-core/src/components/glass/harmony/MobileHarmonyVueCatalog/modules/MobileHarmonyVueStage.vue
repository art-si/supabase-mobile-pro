<script setup lang="ts">
import { computed, inject, onMounted, ref, watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { useControlGlass } from '../../../../../stores/appearance/display-settings'
import { bindGlass } from '../../../../../utils/glass/render/glass-binding'
import { systemInsetsKey } from '../../../../../composables/layout/system-insets'

const props = defineProps<{ title: string; demo: string }>()
const theme = inject(systemInsetsKey, null)
const dark = computed(() => theme?.value['--mobile-glass-track'] === '#34353b')
const glass = useControlGlass()

// Two independently drifting strips behind the live weather card, matching
// the Vue example in styles/vue-glass.css. Only the strips need to move.
const colors = [
  ['#438de5','#e79a62','#6fbeaf','#9d83dd'],
  ['#9d83dd','#75baef','#e68698','#eac275'],
]
const widths = [['26%','21%','23%','30%'],['22%','26%','20%','32%']]
const visible = ref(false)
const drift = ref(false)
const animated = ref(false)
const weather = computed(() => props.demo === 'GlassCard')
if (weather.value) {
  onMounted(() => { visible.value = true })
  onPageHide(() => { visible.value = false })
  onPageShow(() => { visible.value = true })
  watch(() => visible.value && glass.value, (active, _, cleanup) => {
    if (!active || bindGlass('', '', false) === 0) return
    animated.value = true
    const flip = () => { drift.value = !drift.value }
    const start = setTimeout(flip, 60)
    const timer = setInterval(flip, 9000)
    cleanup(() => { clearTimeout(start); clearInterval(timer); animated.value = false; drift.value = false })
  })
}
</script>

<template>
  <view class="example" :style="{ borderColor: dark ? '#494b53' : '#c7c9d1' }">
    <view class="heading">
      <text class="title">{{ title }}</text>
      <text class="demo">{{ demo }}</text>
    </view>
    <view class="stage" :class="{ 'stage--dark': dark }">
      <view v-if="weather" class="background" aria-hidden="true" :style="{ opacity: dark ? .7 : 1 }">
        <view v-for="(strip,i) in colors" :key="i" class="strip"
          :style="{ top:i ? '63%' : '39%', marginTop:i ? '-15.75px' : '-9.75px',
            left:animated ? '-27.5%' : '0%', width:animated ? '155%' : '100%',
            transform:'translateX(' + (animated ? (drift === (i === 0) ? -14.193548 : 14.193548) : 0) + '%)',
            transitionDuration:animated ? '9000ms' : '0ms' }">
          <view v-for="(color,j) in strip" :key="color" class="block" :style="{ backgroundColor:j ? strip[j-1] : color, width:widths[i][j] }">
            <view class="solid" :style="{ backgroundColor:color }" />
            <view v-if="j" class="edge" :style="{ backgroundColor:color }" />
          </view>
        </view>
      </view>
      <view v-else class="background" aria-hidden="true">
        <view v-for="n in 15" :key="n" class="vertical" :style="{ left:n*30+'px', opacity:Math.min(1,n/5) }" />
        <view v-for="n in 9" :key="n" class="horizontal" :style="{ top:n*30+'px', opacity:Math.min(1,n/3) }" />
      </view>
      <slot />
    </view>
  </view>
</template>

<style scoped>
.example { min-width:0; margin-top:16px; border-radius:22px; border:1px solid #c7c9d1; padding:8px; background-color:var(--mobile-workspace-surface); }
.heading { padding:8px 12px 14px; }
.title { font-size:17px; line-height:25px; font-weight:700; color:var(--mobile-workspace-ink); }
.demo { margin-top:4px; font-size:13px; line-height:18px; font-family:monospace; color:var(--mobile-workspace-muted); }
.stage { min-width:0; min-height:196px; position:relative; justify-content:center; align-items:center; padding:12px 16px; border:1px solid rgba(20,20,22,.07); border-radius:15px; background-color:#f6f6f7; }
.stage--dark { background-color:#1c1e23; border-color:rgba(255,255,255,.09); }
.background { position:absolute; top:0; right:0; bottom:0; left:0; overflow:hidden; border-radius:15px; pointer-events:none; }
.vertical,.horizontal { position:absolute; }
.vertical { top:0; width:1px; height:100%; background-image:linear-gradient(to bottom,transparent,rgba(145,145,153,.14),transparent); }
.horizontal { left:0; width:100%; height:1px; background-image:linear-gradient(to right,transparent,rgba(145,145,153,.14),transparent); }
.strip { position:absolute; height:25px; flex-direction:row; overflow:hidden; transition-property:transform; transition-timing-function:ease-in-out; }
.block { position:relative; height:25px; }
.solid { position:absolute; top:0; bottom:0; left:6px; right:0; }
/* A clipped, rotated edge reproduces the 115 degree hard stops on Vapor. */
.edge { position:absolute; left:1px; top:-8px; height:41px; width:20px; transform:rotate(25deg); }
</style>
