<script setup lang="ts">
import { computed, inject, ref, watch, onMounted } from 'vue'
import { systemInsetsKey } from '../system-insets'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { glassCities, glassExamples } from '../web-glass-examples'
import { useControlGlass } from '../display-settings'
import MobileAction from './MobileAction.vue'
import MobileGlassCard from './MobileGlassCard.vue'
import MobileGlassSwitch from './MobileGlassSwitch.vue'
import MobileGlassSlider from './MobileGlassSlider.vue'
import MobileGlassCounter from './MobileGlassCounter.vue'
import MobileCheckbox from './MobileCheckbox.vue'
import MobileIcon from './MobileIcon.vue'
import MobileSelect from './MobileSelect.vue'
import MobileSegmented from './MobileSegmented.vue'

// Same fixtures and ordering as web-glass-react-demo, using the native controls.
const city = ref('İzmir')
const supported = ['glass-select-search','glass-card-basic','glass-tabs-basic','checkbox','checkbox-colors','switch','switch-colors','range-slider','range-slider-colors']
const examples = glassExamples.filter(item => supported.includes(item.id))
const selected = ref(examples[0].id)
const index = computed(() => examples.findIndex(item => item.id === selected.value))
function step(n:number) {
  selected.value = examples[(index.value + n + examples.length) % examples.length].id
}
const periods = ['Day','Week','Month','Year'].map((label,i)=>({label,value:label.toLowerCase(),km:['8.4','52.1','214','2,480'][i]}))
const period = ref('week')
const distance = computed(() => periods.find(item=>item.value === period.value)?.km ?? '52.1')
const palette = ['Blue','Green','Orange','Pink'].map((label,i)=>({label,color:['#3291ff','#34c759','#ff9500','#ff2d55'][i]}))
const checks = ref([{label:'Remember this device',circle:false,color:'#3291ff',on:true},{label:'Circle',circle:true,color:'#3291ff',on:false}])
const coloredChecks = ref(palette.map(item=>({...item,on:true,circle:false})))
const switches = ref(palette.map(item=>({...item,on:true})))
const notify = ref(true)
const sliders = ref(palette.map((item,i)=>({...item,value:30+15*i})))
const brightness = ref([{label:'Brightness',color:'#3291ff',value:40}])
const pills = ['#0a84ff','#ff6b3d','#30d158','#ff375f','#ffd60a','#bf5af2']
const glass = useControlGlass()
const theme = inject(systemInsetsKey, null)
const sceneColor = computed(()=>theme?.value['--mobile-glass-track']==='#34353b' ? '#202126' : '#efeff3')
const running = ref(false)
const visible = ref(true)
const playing = computed(()=>running.value && visible.value && glass.value && selected.value==='glass-card-basic')
onMounted(()=>{ running.value = true })
onPageHide(()=>{ visible.value = false })
onPageShow(()=>{ visible.value = true })
// Translate whole strips on the compositor. Recycle after one palette length.
const offsets = ref([0,0])
function stripStyle(i:number) {
  const x = offsets.value[i] % 648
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
  <view class="examples" :style="{'--example-surface':sceneColor}">
    <MobileSelect v-model="selected" field="glass-native-reference" label="React 文档示例" placeholder="选择示例" :options="examples" :clearable="false" pill />
    <view class="steps">
      <MobileAction variant="link" @click="step(-1)">上一个</MobileAction>
      <text class="caption">{{ index + 1 }} / {{ examples.length }}</text>
      <MobileAction variant="link" @click="step(1)">下一个</MobileAction>
    </view>
    <view v-if="selected==='glass-card-basic'" class="scene">
      <view class="palette" aria-hidden="true">
        <view v-for="(row,i) in [0,3]" :key="row" class="strip" :style="stripStyle(i)">
          <view v-for="n in 12" :key="n" class="pill" :style="{backgroundColor:pills[(n-1+row)%6]}" />
        </view>
      </view>
      <MobileGlassCard class="weather" live>
        <view class="place"><text class="city">Istanbul</text><MobileIcon name="send" size="11px" /></view>
        <text class="temp">16°</text>
        <MobileIcon name="cloud" size="16px" />
        <text class="city">Cloudy</text>
        <text style="opacity:.8">H:19° L:15°</text>
      </MobileGlassCard>
      <MobileAction v-if="glass" class="pause" variant="link" @click="running=!running">{{ running ? '暂停动效' : '播放动效' }}</MobileAction>
    </view>
    <view v-else class="scene">
      <MobileGlassCard class="controls">
        <MobileSelect v-if="selected==='glass-select-search'" v-model="city" field="glass-native-city" label="City"
          placeholder="Choose a city" search-placeholder="Search cities" empty-label="No city found"
          :clearable="false" :options="glassCities" pill />
        <template v-else-if="selected==='glass-tabs-basic'">
          <MobileGlassCounter :value="distance" unit="km" />
          <text class="distance">Distance this {{ period }}</text>
          <MobileSegmented label="Range" fit single-row v-model="period" :options="periods" />
        </template>
        <template v-else-if="selected.startsWith('checkbox')">
          <MobileCheckbox v-for="item in (selected==='checkbox' ? checks : coloredChecks)" :key="item.label" v-model="item.on"
            :shape="item.circle?'circle':'square'" :aria-label="item.label" indicator-size="22px" :checked-color="item.color">
            <text class="label">{{ item.label }}</text>
          </MobileCheckbox>
        </template>
        <MobileGlassSwitch v-else-if="selected==='switch'" v-model="notify" label="Notifications" description="Banners and sounds" label-side="right" color="#3291ff" />
        <template v-else-if="selected==='switch-colors'">
          <MobileGlassSwitch v-for="item in switches" :key="item.label" v-model="item.on" :label="item.label" label-side="right" :color="item.color" />
        </template>
        <template v-else>
          <view v-for="item in (selected==='range-slider' ? brightness : sliders)" :key="item.label">
            <view class="steps"><text class="label">{{ item.label }}</text><MobileGlassCounter :value="String(item.value)" follow /></view>
            <MobileGlassSlider :label="item.label" :color="item.color" v-model="item.value" />
          </view>
        </template>
      </MobileGlassCard>
    </view>
  </view>
</template>

<style scoped>
.examples { margin-top:16px; }
.steps,.place { flex-direction:row; align-items:center; }
.steps { justify-content:space-between; min-height:44px; }
.scene { position:relative; min-height:440px; align-items:center; justify-content:center; overflow:hidden; padding:16px; margin:12px -16px 0; background-color:var(--example-surface,#efeff3); }
.palette { position:absolute; width:648px; height:120px; pointer-events:none; }
.strip { width:1296px; flex-direction:row; height:60px; }
.pill { width:96px; height:48px; margin:6px; border-radius:24px; }
.weather { width:176px; min-height:176px; box-sizing:border-box; }
.city { font-size:13px; font-weight:600; color:var(--mobile-workspace-ink); margin-right:4px; }
.temp { font-size:44px; font-weight:300; color:var(--mobile-workspace-ink); margin-bottom:20px; }
.caption,.distance { font-size:13px; color:var(--mobile-workspace-muted); }
.distance { text-align:center; margin:6px 0 20px; }
.label { font-size:16px; color:var(--mobile-workspace-ink); }
.controls { width:96%; }
.pause { position:absolute; bottom:0; }
</style>
