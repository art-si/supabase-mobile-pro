<script setup lang="ts">
import { computed, getCurrentInstance, inject, onBeforeUnmount, onMounted, provide, watch } from 'vue'
import { onPageHide, onResize } from '@dcloudio/uni-app'
import { systemInsetsKey } from '../../../../../composables/layout/system-insets'
import { openNativeWebsite } from '../../../../../utils/navigation/external-links'
import { openTrackCanvas } from '../../../../../utils/glass/native/native-glass-tracks'
import { buttonMarks } from '../../../../../utils/glass/native/native-glass-artwork'
import { pullCohesion } from '../../../../../utils/glass/native/native-glass-cohesion'
import MobileAction from '../../../../actions/MobileAction/index.vue'
import MobileGlassIcon from '../../../actions/MobileGlassIcon/index.vue'

const props = defineProps<{ example:string }>()
const palette = inject(systemInsetsKey,null)
// The dark poster stays under both clear lenses in either page theme.
provide(systemInsetsKey, computed(() => props.example==='glass-button-scrim'
  ? { ...palette?.value, '--mobile-glass-track':'#34353b' }
  : palette?.value ?? {}))
const dark = computed(() => palette?.value['--mobile-glass-track']==='#34353b')
const ink = computed(() => dark.value ? '#ffffff' : '#171717')
const inverse = computed(() => dark.value ? '#171717' : '#ffffff')
const muted = computed(() => dark.value ? '#a1a1a1' : '#525252')
const windowWidth = computed(() => parseFloat(palette?.value['--mobile-window-width'] || '0'))
const wide = computed(() => windowWidth.value>=640)
const compactPoster = computed(() => windowWidth.value>0 && windowWidth.value<360)
const colors = computed(() => ['#155dfc',ink.value,'#ec003f','#ffffff'])
const sections = ['material','tint','size','icon','pull']
const sizes = [
  { name:'sm', label:'Small', height:32, pad:16, font:13 },
  { name:'md', label:'Medium', height:40, pad:20, font:14 },
  { name:'lg', label:'Large', height:48, pad:24, font:15 },
  { name:'xl', label:'Extra large', height:64, pad:32, font:18 },
].map(item=>({...item,style:{ height:item.height+'px', paddingLeft:item.pad+'px', paddingRight:item.pad+'px' }}))
function tint(value:number) {
  return { backgroundColor:'rgba('+(dark.value?'0,0,0':'255,255,255')+','+value+')' }
}
async function openDocs() {
  try { await openNativeWebsite('https://liquidglass.onemorethink.dev/docs') }
  catch { uni.showToast({ title:'暂时无法打开浏览器。', icon:'none' }) }
}

const marks = computed(()=>buttonMarks(props.example==='glass-button-corners',dark.value))
const owner = getCurrentInstance()!
const marksId = 'button-marks-'+owner.uid
let alive=true
const pull=props.example==='glass-button-pull' ? pullCohesion(marksId,()=>dark.value) : undefined
if (pull) {
  onPageHide(pull.reset)
  onResize(pull.reset)
  watch([dark,()=>palette?.value['--mobile-window-width'],()=>palette?.value['--mobile-window-height'],
    ()=>palette?.value['--mobile-text-scale']],pull.reset)
}
onMounted(()=>{
  if (pull) openTrackCanvas(pull.id,owner.proxy,ctx=>{ if (alive) pull.attach(ctx) })
})
onBeforeUnmount(()=>{ alive=false; pull?.dispose() })
</script>

<template>
  <view class="buttons">
    <view v-if="example==='glass-button-props'" class="props">
      <view v-for="(prop,index) in sections" :key="prop" class="prop" :class="{'prop--wide':wide}" :style="{marginTop:index?'40px':'0px'}">
        <text class="caption" :class="{'caption--wide':wide}" :style="{color:muted}">{{prop}}</text>
        <view class="samples" :class="{'samples--wide':wide}">
          <template v-if="prop==='material'">
            <MobileAction class="button clear" glass-material="clear"><text class="label" :style="{color:ink}">Clear</text></MobileAction>
            <MobileAction class="button blue" glass-material="tinted"><text class="label">Save</text></MobileAction>
            <MobileAction class="button red" glass-material="tinted"><text class="label">Delete</text></MobileAction>
            <MobileAction class="button neutral" glass-material="tinted"><text class="label black">Share</text></MobileAction>
          </template>
          <template v-else-if="prop==='tint'">
            <view v-for="value in [0,.25,.5,.75,1]" :key="value" class="sample">
              <view class="disc" aria-hidden="true" />
              <MobileAction class="button tint" glass-material="clear" :glass-tint="value" :style="tint(value)">
                <text class="label" :style="{color:ink}">{{value}}</text>
              </MobileAction>
            </view>
          </template>
          <template v-else-if="prop==='size'">
            <MobileAction v-for="item in sizes" :key="item.name" glass-material="tinted" class="button emerald" :style="item.style">
              <text class="label" :style="{fontSize:item.font+'px'}">{{item.name}}</text>
            </MobileAction>
          </template>
          <template v-else-if="prop==='icon'">
            <MobileAction class="button clear" glass-material="clear">
              <MobileGlassIcon :color="ink" name="back" glyph="ArrowLeft02" size="18px"/>
              <text class="label after" :style="{color:ink}">Back</text>
            </MobileAction>
            <MobileAction class="button violet" glass-material="tinted">
              <text class="label before">Next</text><MobileGlassIcon color="#fff" name="arrow-right" glyph="ArrowRight02" size="18px"/>
            </MobileAction>
            <MobileAction class="button square amber" glass-material="tinted" aria-label="Add">
              <MobileGlassIcon color="#0a0a0a" name="add" glyph="Plus" size="18px"/>
            </MobileAction>
          </template>
          <template v-else>
            <MobileAction class="button" glass-material="tinted" :style="{backgroundColor:ink}"><text class="label" :style="{color:inverse}">Hold and drag</text></MobileAction>
            <MobileAction class="button clear" glass-material="clear" :glass-pull="false"><text class="label" :style="{color:ink}">Stays put</text></MobileAction>
          </template>
        </view>
      </view>
    </view>
    <view v-else-if="example==='glass-button-link'" class="center">
      <text class="title" :style="{color:ink}">Start building</text>
      <text class="copy" :style="{color:muted}">Everything you need is in the docs.</text>
      <MobileAction glass-material="tinted" class="button violet single" aria-label="Read the docs" @click="openDocs">
        <text class="label before">Read the docs</text><MobileGlassIcon color="#fff" name="arrow-right" glyph="ArrowRight02" size="18px" />
      </MobileAction>
    </view>
    <view v-else-if="example==='glass-button-scrim'" class="poster" :class="{'poster--compact':compactPoster}">
      <view class="lights" aria-hidden="true">
        <view class="cyan"/><view class="purple"/><view class="pink"/><view class="indigo"/><view class="scrim"/>
      </view>
      <text class="season">TROMSØ · WINTER SEASON</text>
      <text class="aurora">Chase the northern lights</text>
      <view class="poster-buttons">
        <MobileAction glass-material="clear" :glass-tint=".35" class="button clear trip">
          <text class="label before">Plan the trip</text><MobileGlassIcon color="#fff" name="arrow-right" glyph="ArrowRight02" size="18px"/>
        </MobileAction>
        <MobileAction glass-material="clear" :glass-tint=".15" class="button clear film">
          <MobileGlassIcon color="#fff" name="play" glyph="Play" size="18px"/><text class="label after">Watch the film</text>
        </MobileAction>
      </view>
    </view>
    <view v-else-if="example==='glass-button-corners'" class="stage corners">
      <image :src="marks" mode="scaleToFill" aria-hidden="true" class="marks rules" />
      <view class="pair">
        <MobileAction class="button large corner clear-xl" :native-glass-radius="16" glass-material="clear">
          <MobileGlassIcon :color="ink" name="add" glyph="Plus" size="20px"/><text class="label big leading" :style="{color:ink}">New project</text>
        </MobileAction>
        <MobileAction class="button large corner" :native-glass-radius="16" glass-material="tinted" :style="{backgroundColor:ink}">
          <text class="label big" :style="{color:inverse}">Open</text>
        </MobileAction>
      </view>
    </view>
    <view v-else-if="example==='glass-button-clear'" class="stage">
      <MobileAction glass-material="clear" :glass-tint="0" class="button large single clear-xl" :class="{ 'grid-lens': !dark }" :style="tint(0)">
        <MobileGlassIcon :color="ink" name="play" glyph="Play" size="20px"/><text class="label big leading" :style="{color:ink}">Play</text>
      </MobileAction>
    </view>
    <view v-else-if="example==='glass-button-pull'" class="stage ruler">
      <image :src="marks" mode="scaleToFill" aria-hidden="true" class="marks ticks" />
      <template v-if="pull">
        <view class="anchor" :id="pull.ids[0]">
          <MobileAction :native-glass-frame="pull.follow[0]" class="button square single" glass-material="clear" aria-label="Add">
            <MobileGlassIcon :color="ink" name="add" glyph="Plus" size="18px"/>
          </MobileAction>
        </view>
        <view class="anchor drag" :id="pull.ids[1]">
          <MobileAction :native-glass-frame="pull.follow[1]" class="button clear single" glass-material="clear">
            <text class="label" :style="{color:ink}">Hold and drag</text>
          </MobileAction>
        </view>
        <view class="anchor" :id="pull.ids[2]">
          <MobileAction :native-glass-frame="pull.follow[2]" class="button square single" glass-material="tinted" :style="{backgroundColor:ink}" aria-label="Record">
            <MobileGlassIcon :color="inverse" name="phone" glyph="Mic01" size="18px"/>
          </MobileAction>
        </view>
        <canvas :id="pull.id" type="2d" aria-hidden="true" class="joins" />
      </template>
    </view>
    <view v-else-if="example==='glass-button-tinted'" class="colors">
      <view class="row">
        <MobileAction v-for="(label,i) in ['Continue','Publish','Delete','Cancel']" :key="label" glass-material="tinted"
          class="button choice" :class="{'neutral':i===3}" :style="{backgroundColor:colors[i]}">
          <text class="label" :style="{color:i===3?'#171717':i===1?inverse:'#fff'}">{{label}}</text>
        </MobileAction>
      </view>
      <view class="row spaced">
        <MobileAction v-for="item in sizes" :key="item.label" glass-material="tinted"
          class="button choice emerald" :style="item.style">
          <text class="label" :style="{fontSize:item.font+'px'}">{{item.label}}</text>
        </MobileAction>
      </view>
    </view>
  </view>
</template>

<style scoped>
.buttons, .props, .prop, .samples, .sample, .colors, .row, .pair, .center { overflow:visible; }
.buttons { width:100%; min-height:520px; align-items:center; justify-content:center; }
.props { width:100%; max-width:576px; }
.prop { flex-direction:column; }
.prop--wide { flex-direction:row; align-items:center; }
.caption { width:80px; flex-shrink:0; margin-bottom:12px; font-size:12px; line-height:16px; font-family:monospace; }
.caption--wide { margin-right:24px; margin-bottom:0; }
/* Vapor uses margins for wrapped gaps. Cancel just the outside halves. */
.samples { flex-direction:row; flex-wrap:wrap; align-items:center; margin:-5px; }
.samples--wide { flex:1; }
/* Give the full disc a layout box on Vapor, keeping the 48 + 10px row pitch. */
.sample { position:relative; flex-shrink:0; width:80px; height:64px; justify-content:center; margin:-3px 5px; }
.disc { width:64px; height:64px; border-radius:32px; position:absolute; top:0; left:8px; background-color:#ff6b35; pointer-events:none; }
.center { align-items:center; }
.title { font-size:30px; line-height:36px; font-weight:600; letter-spacing:-0.75px; text-align:center; }
.copy { font-size:16px; line-height:24px; margin:8px 0 24px; text-align:center; }
.poster { position:relative; width:100%; max-width:672px; height:384px; box-sizing:border-box; border-radius:24px; overflow:hidden; padding:32px; justify-content:flex-end; background-color:#0b1030; }
.poster--compact { padding-left:20px; padding-right:20px; }
.lights { position:absolute; left:0; top:0; bottom:0; right:0; pointer-events:none; }
.cyan { position:absolute; top:-96px; left:-64px; width:320px; height:320px; border-radius:160px; background-color:#22d3ee; }
.purple { position:absolute; top:-128px; right:16px; width:288px; height:288px; border-radius:144px; background-color:#a855f7; }
.pink { position:absolute; right:-80px; bottom:-112px; width:384px; height:384px; border-radius:192px; background-color:#ec4899; }
.indigo { position:absolute; bottom:-160px; left:96px; width:320px; height:320px; border-radius:160px; background-color:#1d4ed8; }
.scrim { position:absolute; left:0; top:0; bottom:0; right:0; background-color:rgba(0,0,0,.35); }
.season { font-size:12px; line-height:16px; letter-spacing:2.16px; color:rgba(255,255,255,.7); font-weight:600; }
/* Leave room for “northern lights” together without fitting “Chase the northern”. */
.aurora { margin-top:8px; max-width:264px; font-size:36px; line-height:37.8px; letter-spacing:-0.9px; color:#fff; font-weight:600; }
.poster-buttons { flex-direction:row; flex-wrap:wrap; margin:18px -6px -6px; }
.stage { position:relative; width:100%; max-width:576px; height:288px; align-items:center; justify-content:center; flex-direction:row; }
.corners { max-width:672px; border-radius:24px; overflow:hidden; }
.pair { flex:1; flex-direction:row; flex-wrap:wrap; align-content:stretch; justify-content:center; align-items:center; margin:-8px; align-self:stretch; }
.ruler { overflow:hidden; }
.marks { position:absolute; top:0; left:50%; height:288px; pointer-events:none; }
.rules { width:672px; margin-left:-336px; }
.ticks { width:481px; margin-left:-240.5px; }
.anchor { flex-shrink:0; overflow:visible; }
.joins { position:absolute; top:88px; left:50%; margin-left:-192px; width:384px; height:112px; pointer-events:none; }
.colors { width:100%; }
.row { flex-direction:row; flex-wrap:wrap; align-items:center; justify-content:center; margin:-6px; }
.spaced { margin-top:34px; }
.button { box-sizing:border-box; margin:5px; padding:0 24px; height:48px; border-radius:999px; flex-shrink:0; flex-direction:row; align-items:center; justify-content:center; }
/* Clear and outlined buttons retain the 1px inset of the reference border. */
.clear { padding:0 25px; }
.label { color:#fff; font-size:15px; font-weight:600; }
.after { margin-left:8px; }
.before { margin-right:8px; }
.leading { margin-left:10px; }
.black { color:#171717; }
.big { font-size:18px; }
.blue { background-color:#155dfc; }
.red { background-color:#ec003f; }
.neutral { background-color:#fff; border:1px solid rgba(0,0,0,.15); }
.violet { background-color:#7f22fe; }
.amber { background-color:#fe9a00; }
.emerald { background-color:#009966; }
.trip { margin:6px; background-color:rgba(0,0,0,.35); }
.film { margin:6px; background-color:rgba(0,0,0,.15); }
.square { width:48px; padding:0; }
.large { height:64px; padding:0 32px; }
.corner { margin:8px; border-radius:16px; }
.clear-xl { padding:0 33px; }
/* A transparent lens transmits the grid under its rim. Harmony needs the
   cool recess across the face, while Android already shades the lower half. */
/* #ifdef APP-HARMONY */
.grid-lens {
  background-image:linear-gradient(to bottom, rgba(42,42,90,.035), rgba(42,42,90,.115), rgba(42,42,90,.095),
    rgba(42,42,90,.09), rgba(42,42,90,.04), rgba(42,42,90,.035));
}
/* #endif */
/* #ifdef APP-ANDROID */
.grid-lens {
  background-image:linear-gradient(to bottom, rgba(48,48,180,.015), rgba(48,48,180,.035), rgba(72,72,232,.03),
    rgba(250,250,255,.03), rgba(250,250,255,.3), rgba(250,250,255,.45));
}
/* #endif */
.tint { margin:0; width:80px; padding:0; }
.choice { margin:6px; }
.single { margin:0; }
.drag { margin:0 16px; }
</style>
