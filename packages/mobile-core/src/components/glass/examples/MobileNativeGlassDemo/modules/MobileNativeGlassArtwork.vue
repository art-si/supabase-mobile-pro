<script setup lang="ts">
import { createGlassPreview, reactExampleContentKey } from '../../../../../utils/glass/models/glass-preview'
import { computed, getCurrentInstance, inject, nextTick, onMounted, ref, watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { systemInsetsKey } from '../../../../../composables/layout/system-insets'
import { useControlGlass } from '../../../../../stores/appearance/display-settings'
import { bindGlass } from '../../../../../utils/glass/render/glass-binding'
import { pills, badges, apps, dockIcons } from '../../../../../composables/glass/examples/glass-example-state'
import { artworkLayout, cornerBackdrop, ticketBackdrop, ticketBands } from '../../../../../utils/glass/models/glass-artwork-layout'
import { activityImage, coverImage, wallpaperImage, weatherImages } from '../../../../../utils/glass/native/native-glass-artwork'
import MobileAction from '../../../../actions/MobileAction/index.vue'
import MobileGlassBadge from '../../../controls/MobileGlassBadge/index.vue'
import MobileGlassCard from '../../../surfaces/MobileGlassCard/index.vue'
import MobileGlassIcon from '../../../actions/MobileGlassIcon/index.vue'

const props = defineProps<{ example:string; month:string }>()
const glass = useControlGlass()
const theme = inject(systemInsetsKey, null)
const dark = computed(()=>theme?.value['--mobile-glass-track']==='#34353b')
const ink = computed(()=>dark.value ? '#ffffff' : '#171717')
const note = computed(()=>dark.value ? '#a1a1a1' : '#525252')
const muted = computed(()=>dark.value ? '#a1a1a1' : '#737373')
const paper = computed(()=>dark.value ? '#262626' : '#ffffff')
const scene = computed(()=>dark.value ? '#121315' : '#f1f1f3')
const track = computed(()=>dark.value ? 'rgba(255,255,255,.15)' : 'rgba(23,23,23,.15)')
const stageId = 'glass-artwork-' + getCurrentInstance()!.uid
const viewport = computed(()=>parseFloat(theme?.value['--mobile-window-width'] || '') || 375)
const measured = ref(0)
function measure() {
  const host = uni as unknown as { getElementById?:(id:string)=>{getBoundingClientRect:()=>{width:number}}|null }
  try { measured.value = host.getElementById?.(stageId)?.getBoundingClientRect().width || 0 }
  catch { measured.value = 0 }
}
const layout = computed(()=>artworkLayout(measured.value || viewport.value-40,viewport.value))
watch(viewport,()=>nextTick(measure),{flush:'post'})
const today = new Date()
const { card, ring: arc, bar, gauges, legend, badges: labels, rows } = inject(reactExampleContentKey, undefined) ?? createGlassPreview(today)
const weekday = today.toLocaleDateString(undefined,{weekday:'long'})

const weather = computed(()=>weatherImages(ink.value))
const wallpaper = computed(()=>wallpaperImage(layout.value.wallpaper,layout.value.wallpaperHeight))
const ring = computed(()=>activityImage(layout.value.ring))
const square = computed(()=>({
  width:layout.value.square+'px',height:layout.value.square+'px',padding:layout.value.padding+'px',
}))
const paperBackdrop = computed(()=>({color:paper.value}))
const stageBackdrop = computed(()=>({color:scene.value}))
// A solid tile supplies the badge's entire base colour, including the part
// outside its rounded corner. The product cover below is a separate sibling.
const tiles = apps.map(app=>({color:app[1]}))
const productBackdrop = computed(()=>cornerBackdrop(scene.value,'#ffd60a',layout.value.product,layout.value.product*.75,28,10,10))
const bands = computed(()=>ticketBackdrop(layout.value.ticket))
const appRows = computed(()=>{
  const rows:number[][] = []
  apps.forEach((_,i)=>{
    if(i%layout.value.columns===0) rows.push([])
    rows[rows.length-1].push(i)
  })
  return rows
})
const paletteRows = [badges.slice(0,3),badges.slice(3)]
const visible = ref(false)
const playing = computed(()=>visible.value && glass.value && props.example==='glass-card-basic' && bindGlass('', '', false) !== 0)
onMounted(()=>{ visible.value = true; nextTick(measure) })
onPageHide(()=>{ visible.value = false })
onPageShow(()=>{ visible.value = true })
// One palette repeats every 648px, half the official 40s / 48s strip.
const offsets = ref([0,0])
function stripStyle(i:number) {
  const x = offsets.value[i]
  return { transform:'translateX(' + (i ? x - 648 : -x) + 'px)',
    transitionProperty:'transform', transitionDuration:x < 4 ? '0ms' : '100ms', transitionTimingFunction:'linear' }
}
watch(playing,(active,_,cleanup)=>{
  if (!active) return
  const timer = setInterval(()=>{
    offsets.value = [(offsets.value[0]+3.24)%648,(offsets.value[1]+2.7)%648]
  },100)
  cleanup(()=>clearInterval(timer))
})
</script>

<template>
  <view :id="stageId" class="art">
    <view v-if="example==='glass-card-basic'" class="artwork row">
      <view class="palette" aria-hidden="true">
        <view v-for="(row,i) in [0,3]" :key="row" class="strip" :style="stripStyle(i)">
          <view v-for="n in 18" :key="n" class="pill" :style="{backgroundColor:pills[(n-1+row)%6]}" />
        </view>
        <view class="fade fade-left" :style="{backgroundImage:'linear-gradient(to right,'+scene+',transparent)'}" />
        <view class="fade fade-right" :style="{backgroundImage:'linear-gradient(to left,'+scene+',transparent)'}" />
      </view>
      <MobileGlassCard class="weather" live>
        <view>
          <view class="row">
            <text class="city" :style="{color:ink}">{{ card.title }}</text>
            <image :src="weather.navigation" aria-hidden="true" class="plane" />
          </view>
          <text class="temp" :style="{color:ink}">{{ card.value }}</text>
        </view>
        <view>
          <image :src="weather.cloud" aria-hidden="true" class="sky" />
          <text class="forecast" :style="{color:ink}">{{ card.label }}</text>
          <text class="forecast" :style="{color:ink,opacity:.8}">{{ card.note }}</text>
        </view>
      </MobileGlassCard>
      <MobileGlassCard v-if="layout.calendar" live class="agenda" style="padding:20px">
        <view class="between">
          <text class="weekday" :style="{color:ink}">{{weekday}}</text>
          <text class="day" :style="{color:ink}">{{today.getDate()}}</text>
        </view>
        <view>
          <view v-for="(event,i) in legend" :key="event.title" class="event" :style="{marginTop:i?'8px':'0px'}">
            <view class="event-line" :style="{backgroundColor:event.colour}" />
            <view>
              <text class="event-title" :style="{color:ink}">{{event.title}}</text>
              <text class="event-note" :style="{color:ink}">{{event.note}}</text>
            </view>
          </view>
        </view>
      </MobileGlassCard>
    </view>
    <view v-else-if="example==='glass-card-widgets'" class="widgets"
      :style="{width:layout.wallpaper+'px',height:layout.wallpaperHeight+'px'}">
      <image class="wall" aria-hidden="true" :src="wallpaper" mode="scaleToFill"/>
      <view :style="{width:layout.grid+'px'}">
        <view class="between">
          <MobileGlassCard backdrop class="widget" :style="square">
            <image :src="ring" aria-label="70%" :style="{width:layout.ring+'px',height:layout.ring+'px'}"/>
            <view>
              <view class="row">
                <text class="figure" :style="{color:ink,fontSize:layout.large?'26px':'20px',lineHeight:layout.large?'26px':'20px'}">{{ arc.value }}</text>
                <text class="figure" :style="{color:ink,fontSize:layout.large?'26px':'20px',lineHeight:layout.large?'26px':'20px',opacity:.5}">/{{ arc.max }}</text>
              </view>
              <text class="move" :style="{fontSize:layout.large?'11px':'10px'}">{{ arc.label }}</text>
            </view>
          </MobileGlassCard>
          <MobileGlassCard backdrop class="widget" :style="square">
            <view v-for="device in gauges" :key="device[0]">
              <view class="row">
                <MobileGlassIcon :glyph="device[2]" name="phone" size="14px" :color="ink"/>
                <text class="device grow" :style="{color:ink,fontSize:layout.large?'12px':'11px',marginLeft:layout.large?'6px':'4px'}">{{device[0]}}</text>
                <text class="device" :style="{color:ink,fontSize:layout.large?'12px':'11px',opacity:.6}">{{device[1]}}%</text>
              </view>
              <view class="progress" :style="{backgroundColor:track}">
                <view class="bar" :style="{width:device[1]+'%',backgroundColor:device[1]>20?'#30d158':'#ff375f'}"/>
              </view>
            </view>
          </MobileGlassCard>
        </view>
        <MobileGlassCard backdrop class="record" style="flex-direction:row"
          :style="{marginTop:layout.gap+'px',padding:layout.recordPadding+'px',height:layout.recordHeight+'px'}">
          <image :src="coverImage" aria-hidden="true" class="album" :style="{borderRadius:'14px',width:layout.cover+'px',height:layout.cover+'px',marginRight:layout.recordPadding+'px'}"/>
          <view class="grow">
            <text class="playing" :style="{color:ink}">{{ bar.title }}</text>
            <text class="track-name" :style="{color:ink}">{{ bar.label }}</text>
            <text class="artist" :style="{color:ink}">{{ bar.note }}</text>
            <view class="progress" :style="{backgroundColor:track,marginTop:'12px'}">
              <view class="bar" :style="{backgroundColor:ink,width:'38%'}"/>
            </view>
            <view class="between" style="margin-top:6px">
              <text class="time" :style="{color:ink}">{{ bar.value }}</text>
              <text class="time" :style="{color:ink}">{{ bar.max }}</text>
            </view>
          </view>
        </MobileGlassCard>
      </view>
    </view>
    <view v-else-if="example==='glass-badge-palette'" :style="{width:layout.palette+'px'}">
      <view v-for="(row,r) in paletteRows" :key="r" class="palette-row" :style="{marginTop:r?'8px':'0px'}">
        <view v-for="(swatch,i) in row" :key="swatch[0]" class="swatch" :style="{backgroundColor:paper,marginLeft:i?'8px':'0px'}">
          <view class="row">
            <MobileGlassBadge flow :label="swatch[0]" :dot-color="swatch[3]" :paint="r===1 && i===2?ink:swatch[2]"
              :ink="i===2 && (r===0 || dark)?'#171717':'#ffffff'" :backdrop="paperBackdrop" />
          </view>
          <text class="swatch-name" :style="{color:note}">{{swatch[1]}}</text>
        </view>
      </view>
    </view>
    <view v-else-if="example==='glass-badge-inline'" :style="{width:layout.palette+'px'}">
      <view v-for="(row,i) in rows" :key="row[0]" class="plan row" :style="{backgroundColor:paper,marginTop:i?'8px':'0px'}">
        <view class="grow">
          <view class="row">
            <text class="title" :style="{color:ink}">{{row[0]}}</text>
            <view v-if="i===1" style="margin-left:10px">
              <MobileGlassBadge flow :label="labels.highlight" :width="72" paint="#7f22fe" ink="#ffffff" dot-color="#c4b5fd"
                :backdrop="paperBackdrop" />
            </view>
          </view>
          <text class="note" :style="{color:muted}">{{row[2]}}</text>
        </view>
        <text class="price" :style="{color:ink}">{{row[1]}}</text>
      </view>
    </view>
    <view v-else-if="example==='glass-badge-colors'" class="badge-apps">
      <view v-for="(row,r) in appRows" :key="r" class="apps row" :style="{marginTop:r?'40px':'0px'}">
        <view v-for="(i,k) in row" :key="i" class="app" :style="{marginLeft:k?'40px':'0px'}">
          <view class="tile">
            <view class="tile-color" :style="{backgroundColor:apps[i][1]}" />
            <view class="app-tag">
              <MobileGlassBadge flow :label="apps[i][2]" :dot-color="apps[i][4]" :paint="apps[i][3]" :ink="i?'#171717':'#ffffff'"
                :backdrop="tiles[i]" />
            </view>
          </view>
          <text class="app-name" :style="{color:ink}">{{apps[i][0]}}</text>
        </view>
      </view>
    </view>
    <view v-else-if="example==='glass-badge-dock'" class="dock row" :style="{backgroundColor:paper}" aria-label="Dock">
      <view v-for="(name,i) in ['Home','Search','Library','Store']" :key="name" class="dock-slot" :style="{marginLeft:i?'6px':'0px'}">
        <MobileAction :aria-label="name" class="dock-item" :style="{backgroundColor:i?'transparent':ink}">
          <MobileGlassIcon name="home" :color="i?muted:dark?'#171717':'#ffffff'" :glyph="dockIcons[i]" size="24px" />
        </MobileAction>
        <view v-if="i===3" class="store-tag" :style="{left:layout.storeLeft+'px'}">
          <MobileGlassBadge flow label="New" paint="#ff6900" ink="#ffffff" dot-color="#fff7ed"
            :backdrop="paperBackdrop" />
        </view>
      </view>
    </view>
    <view v-else-if="example==='glass-badge-product'" class="product" :style="{width:layout.product+'px'}">
      <view class="cover" :style="{height:layout.product*.75+'px'}">
        <view class="disc"><view class="pink"><view class="centre"/></view></view>
      </view>
      <view class="between product-info">
        <text class="title" :style="{color:ink}">{{ labels.title }}</text>
        <view class="row">
          <text class="old" :style="{color:note}">{{ labels.before }}</text>
          <text class="sale-price" :style="{color:ink}">{{ labels.after }}</text>
        </view>
      </view>
      <view class="tag">
        <MobileGlassBadge flow :label="labels.label" dot-color="#ffd60a" paint="#ec003f" ink="#ffffff"
          :backdrop="productBackdrop" />
      </view>
    </view>
    <view v-else-if="example==='glass-badge-tint'" class="ticket" :style="{width:layout.ticket+'px'}">
      <view class="bands" aria-hidden="true">
        <view v-for="bg in ticketBands" :key="bg" :style="{backgroundColor:bg,flex:1}"/>
      </view>
      <text class="ticket-title">Colour Fields</text>
      <text class="ticket-info">{{ labels.note }}</text>
      <view class="sold">
        <MobileGlassBadge flow :label="labels.tint" dot-color="#ffd60a" :speed=".25" :tint=".35" :width="96"
          paint="#000000" ink="#ffffff" :backdrop="bands" />
      </view>
    </view>
    <view v-else-if="example==='glass-badge-basic'" class="month"
      :style="{width:layout.product+'px',borderColor:dark?'rgba(255,255,255,.2)':'rgba(10,10,10,.15)'}">
      <text class="month-name" :style="{color:dark?'#ffffff':'#0a0a0a'}">{{month}}</text>
      <text class="description" :style="{color:note}">Sliders, switches and checkboxes, now in liquid glass.</text>
      <view class="tag">
        <MobileGlassBadge flow label="New" paint="#f54900" ink="#ffffff" :backdrop="stageBackdrop" />
      </view>
    </view>
  </view>
</template>

<style scoped>
.art { width:100%; align-items:center; overflow:visible; }
.row,.between { flex-direction:row; align-items:center; }
.between { justify-content:space-between; }
.grow { flex:1; min-width:0; }
.artwork { position:relative; width:100%; height:288px; justify-content:center; }
.palette { position:absolute; left:0; right:0; top:90px; height:108px; overflow:hidden; pointer-events:none; justify-content:space-between; }
.strip { width:1944px; flex-direction:row; height:48px; }
.pill { flex-shrink:0; width:96px; height:48px; margin-right:12px; border-radius:24px; }
.fade { position:absolute; top:0; bottom:0; width:10%; }
.fade-left { left:0; }
.fade-right { right:0; }
.weather,.agenda,.widget { box-sizing:border-box; justify-content:space-between; flex-shrink:0; }
.weather { width:176px; height:176px; }
.city { font-size:13px; line-height:19.5px; font-weight:600; margin-right:4px; }
.plane { width:10px; height:10px; }
.temp { font-size:44px; line-height:44px; letter-spacing:-1.76px; font-weight:300; margin-top:2px; }
.sky { width:16px; height:16px; margin-bottom:4px; }
.forecast { font-size:12px; line-height:16.5px; font-weight:600; }
.agenda { width:256px; height:176px; margin-left:20px; }
.weekday { margin-top:12px; font-size:14px; line-height:21px; font-weight:600; }
.day { font-size:34px; line-height:34px; font-weight:600; letter-spacing:-1.7px; }
.event { flex-direction:row; }
.event-line { width:4px; border-radius:2px; margin-right:10px; }
.event-title { font-size:13px; line-height:16.25px; font-weight:600; }
.event-note { font-size:11px; line-height:16.5px; font-weight:500; opacity:.8; }
.widgets { position:relative; justify-content:center; align-items:center; border-radius:24px; overflow:hidden; background-color:#5e5ce6; }
.wall { position:absolute; left:0; top:0; width:100%; height:100%; }
.figure { font-weight:600; letter-spacing:-.6px; }
.move { margin-top:4px; font-weight:600; color:#ff375f; letter-spacing:.25px; }
.device { font-weight:600; line-height:14px; }
.progress { height:4px; margin-top:6px; border-radius:2px; }
.bar { height:4px; border-radius:2px; }
.record { width:100%; align-items:center; box-sizing:border-box; }
.album { flex-shrink:0; border-radius:16px; }
.playing,.time { font-size:11px; line-height:16.5px; opacity:.6; }
.playing { font-weight:600; letter-spacing:.275px; }
.time { font-weight:500; }
.track-name { margin-top:4px; font-size:17px; font-weight:600; line-height:21.25px; letter-spacing:-.17px; }
.artist { font-size:13px; line-height:19.5px; font-weight:500; opacity:.6; }
.palette-row { flex-direction:row; align-items:stretch; }
.swatch { min-width:0; flex:1; border-radius:24px; padding:28px 12px; align-items:center; }
.swatch-name { width:100%; max-width:88px; align-self:center; font-family:monospace; font-size:12px; line-height:16px; margin-top:16px; }
.plan { border-radius:16px; padding:16px 20px; }
.title { font-size:17px; line-height:25.5px; font-weight:600; letter-spacing:-.425px; }
.note { margin-top:2px; font-size:14px; line-height:20px; }
.price { font-size:20px; line-height:28px; letter-spacing:-.5px; font-weight:600; margin-left:16px; }
.badge-apps { overflow:visible; padding:8px 12px; }
.apps { justify-content:center; overflow:visible; }
.app { align-items:center; overflow:visible; }
.tile { position:relative; width:112px; height:112px; margin-bottom:12px; overflow:visible; }
.tile-color { width:112px; height:112px; border-radius:30px; }
.app-tag { position:absolute; right:-12px; top:-8px; pointer-events:none; }
.app-name { font-size:14px; line-height:20px; font-weight:500; }
.dock { border-radius:36px; padding:8px; overflow:visible; }
.dock-slot { position:relative; overflow:visible; }
.dock-item.mobile-action { width:56px; height:56px; padding:0; align-items:center; justify-content:center; border-radius:28px; }
.store-tag { position:absolute; top:-12px; pointer-events:none; }
.product { position:relative; overflow:visible; }
.cover { width:100%; align-items:center; justify-content:center; border-radius:28px; background-color:#ffd60a; }
.disc { width:160px; height:160px; border-radius:80px; background-color:#171717; align-items:center; justify-content:center; }
.pink { width:56px; height:56px; border-radius:28px; background-color:#ff375f; align-items:center; justify-content:center; }
.centre { width:8px; height:8px; border-radius:4px; background-color:#ffd60a; }
.product-info { padding:0 4px; margin-top:16px; }
.old,.sale-price { font-size:15px; line-height:22.5px; }
.old { text-decoration-line:line-through; margin-right:4px; }
.sale-price { font-weight:600; }
.tag { position:absolute; right:-10px; top:-10px; pointer-events:none; }
.ticket { position:relative; padding:144px 28px 28px; border-radius:32px; overflow:hidden; box-sizing:border-box; }
.bands { position:absolute; top:0; bottom:0; left:0; right:0; flex-direction:row; }
.ticket-title { color:#fff; font-size:24px; line-height:32px; font-weight:600; letter-spacing:-.6px; }
.ticket-info { color:#fff; font-size:15px; opacity:.8; line-height:22.5px; margin-top:4px; }
.sold { position:absolute; top:20px; left:20px; pointer-events:none; }
.month { position:relative; padding:24px; border-radius:28px; border:1px solid transparent; overflow:visible; box-sizing:border-box; }
.month-name { font-size:24px; line-height:32px; margin-bottom:8px; }
.description { font-size:14px; line-height:22.75px; }
</style>
