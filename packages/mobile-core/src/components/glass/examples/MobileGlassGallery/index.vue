<script setup lang="ts">
import { computed, ref, onBeforeUnmount } from 'vue'
import { calendarHours, previewCities } from '../../../../utils/glass/models/glass-preview'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileGlassActionButton from '../../actions/MobileGlassActionButton/index.vue'
import MobileGlassCard from '../../surfaces/MobileGlassCard/index.vue'
import MobileGlassCarousel from '../../surfaces/MobileGlassCarousel/index.vue'
import MobileGlassCounter from '../../controls/MobileGlassCounter/index.vue'
import MobileGlassBadge from '../../controls/MobileGlassBadge/index.vue'
import MobileGlassSlider from '../../controls/MobileGlassSlider/index.vue'
import MobileGlassSwitch from '../../controls/MobileGlassSwitch/index.vue'
import MobileGlassMenu from '../../controls/MobileGlassMenu/index.vue'
import MobileGlassSearch from '../../controls/MobileGlassSearch/index.vue'
import MobileGlassAccordion from '../../controls/MobileGlassAccordion/index.vue'
import MobileGlassDateReel from '../../controls/MobileGlassDateReel/index.vue'
import MobileGlassButtonGroup from '../../actions/MobileGlassButtonGroup/index.vue'
import MobileGlassToast from '../../controls/MobileGlassToast/index.vue'
import MobileSlideConfirm from '../../../actions/MobileSlideConfirm/index.vue'
import MobileCheckbox from '../../../forms/MobileCheckbox/index.vue'
import MobileSegmented from '../../../navigation/MobileSegmented/index.vue'
import MobileMultiSelect from '../../../forms/MobileMultiSelect/index.vue'
import MobileMultiChoice from '../../../forms/MobileMultiChoice/index.vue'
import MobileSelect from '../../../forms/MobileSelect/index.vue'
import MobileField from '../../../forms/MobileField/index.vue'
import MobileConfirmDialog from '../../../overlays/MobileConfirmDialog/index.vue'
import { useGlassSweep } from '../../../../composables/glass/glass-sweep'

const changeWithSweep = useGlassSweep()
const page = ref('actions')
// #ifdef APP-ANDROID || APP-HARMONY
import MobileHarmonyExamples from '../../harmony/MobileHarmonyExamples/index.vue'
// #endif
// #ifdef APP-HARMONY
import MobileHarmonyVueCatalog from '../../harmony/MobileHarmonyVueCatalog/index.vue'
import MobileHarmonyVueShowcase from '../../harmony/MobileHarmonyVueShowcase/index.vue'
// #endif
const pages = [{value:'actions',label:'操作'},{value:'fields',label:'输入'},{value:'popup',label:'弹层'},{value:'motion',label:'动效'}]
// #ifdef H5 || APP-ANDROID || APP-HARMONY
const catalog = ref('react')
const catalogModes = [{value:'react',label:'React 示例'},{value:'mobile',label:'移动场景'}]
// #endif
// #ifdef H5 || APP-HARMONY
catalogModes.push({value:'vue',label:'Vue 参考'})
pages.push({value:'vue',label:'Vue'})
// #endif
// #ifdef H5
import { defineAsyncComponent } from 'vue'
const ReactExamples = defineAsyncComponent(() => import('../../web/WebGlassReact/index.vue'))
const SupplementExamples = defineAsyncComponent(() => import('../../../../utils/glass/web/examples/web-glass-catalog'))
const VueGlassExamples = defineAsyncComponent(() => import('../../../../utils/glass/web/examples/web-glass-showcase'))
// #endif
const periods = [
  { value: 'day', label: '日' }, { value: 'week', label: '周' },
  { value: 'month', label: '月' }, { value: 'year', label: '年' },
]
const hours = calendarHours()
const period = ref('week')
const stat = computed(() => periods.find(p => p.value === period.value) || periods[1])
const pending = ref(false)
const finished = ref(false)
const slid = ref(false)
const toast = ref('')
const sequence = ref(0)
function announce(text:string) {
  sequence.value++
  toast.value = text
}
const dialog = ref(false)
const level = ref(60)
const remind = ref(true)
const repeat = ref(false)
const city = ref('')
const stops = ref<string[]>([])
const luggage = ref('')
const essentials = [{id:'card',name:'证件'}, {id:'coat',name:'外套'}, {id:'charger',name:'充电器'}]
const cities = previewCities.map(name => ({ id: name, name }))
const name = ref('')
const query = ref('')
const layers = [
  {id:'location', label:'城市', glyph:'MapsLocation01' as const, items:cities.map(c => ({id:c.id,label:c.name}))},
  {id:'station', label:'站点', glyph:'Bus01' as const, items:[{id:'east',label:'杭州东站'}, {id:'south',label:'南京南站'}, {id:'west',label:'武汉西站'}]}
]
const destinations = [...cities, { id:'paused', name:'不可选', disabled:true }]
const actions = [
  { id: 'title', label: '清空标题', icon: 'pencil', glyph: 'Pencil' },
  { id: 'date', label: '清空时间', icon: 'clock', glyph: 'AlarmClock' },
] as const
const presets = [5,15,30].map(minutes => ({id:String(minutes),label:'提前 ' + minutes + ' 分钟',icon:'clock' as const,glyph:'AlarmClock' as const}))
const preset = ref('')
function setReminder(id:string) {
  preset.value = id
  level.value = Number(id)
  remind.value = true
}
const menu = computed(() => [
  { id:'repeat', icon:'refresh' as const, label:'重复提醒',checked:repeat.value },
  { id:'change',icon:'location' as const,label:'切换城市',children:cities.map(c => ({id:c.id,label:c.name,checked:c.id === city.value})) }
])
const accordion = [
  {id:'a',title:'按住并拖动',content:'按住日期选项，左右拖动。镜片会掠过文字，松开后停在新选项上。'},
  {id:'b',title:'减少动态效果',content:'开启系统的减少动态效果后，选择会直接生效。输入、确认与取消仍可使用。'}
]
const open = ref('')
const date = ref('')
const time = ref('')
function quickTime(target:'hour'|'tomorrow'|'monday') {
  const at = new Date()
  if (target === 'hour') at.setHours(at.getHours() + 1, 0, 0, 0)
  else {
    at.setDate(at.getDate() + (target === 'tomorrow' ? 1 : (8 - at.getDay()) % 7 || 7))
    at.setHours(9, 0, 0, 0)
  }
  const pad = (n:number) => String(n).padStart(2,'0')
  date.value = at.getFullYear() + '-' + pad(at.getMonth()+1) + '-' + pad(at.getDate())
  time.value = pad(at.getHours()) + ':' + pad(at.getMinutes())
}
// Demonstration palette from glass-carousel-basic.tsx (MIT, vendor/liquid-glass/LICENSE).
const slide = ref(1)
const direction = ref('horizontal')
const directions = [
  {value:'horizontal',label:'横向',icon:'layout-three-columns',glyph:'LayoutGrid'},
  {value:'vertical',label:'纵向',icon:'list-nested',glyph:'Rows3'},
] as const
const fruit = [
  ['#F6EDDC','#EADCC2','#FBF7EC'],
  ['#B5302F','#9E2828','#CC4A45'],
  ['#CFE5EE','#B9D5E1','#E8F3F7'],
  ['#26262A','#1B1B1D','#3A3A3F'],
  ['#F4D58D','#E8C26E','#FAE6B4'],
  ['#0F3D26','#0B301E','#1B5236'],
  ['#F7CFCB','#EFBAB5','#FBE3E0'],
].map(([wall,table,plate], i) => ({id:String(i),label:'西瓜',wall,table,plate}))
const seeds = [[23.7,24],[34.2,45],[48.5,52.5],[62.8,45],[73.3,24],[37.8,17],[48.5,25.5],[59.2,17]]
const alternate = ref(false)
const count = ref(1)
const group = computed(() => [{id:'minus',label:'减少',disabled:count.value <= 1},
  {id:'reset',label:'重置'}, {id:'plus',label:'增加',disabled:count.value >= 9}])
let timer: ReturnType<typeof setTimeout> | undefined
function play() {
  if (pending.value || finished.value) return
  pending.value = true
  timer = setTimeout(() => { pending.value = false; finished.value = true }, 1100)
}
onBeforeUnmount(() => clearTimeout(timer))
function notify(id:string) {
  if (id === 'repeat') { repeat.value = !repeat.value; return }
  const match = cities.find(c => c.id === id)
  if (match) { city.value = id; return }
  if (id === 'title') {
    name.value = ''
    announce('标题已清空')
  } else if (id === 'date') {
    date.value = ''
    time.value = ''
    announce('时间已清空')
  }
}
function turn() {
  void changeWithSweep('glass-turn',() => { alternate.value = !alternate.value })
}
</script>
<template>
  <view class="glass-examples">
    <!-- #ifdef H5 || APP-ANDROID || APP-HARMONY -->
    <MobileSegmented surface="hybrid" v-model="catalog" label="体验方式" :options="catalogModes" single-row />
    <!-- #endif -->
    <!-- #ifdef APP-ANDROID || APP-HARMONY -->
    <MobileHarmonyExamples v-if="catalog === 'react'" />
    <!-- #endif -->
    <!-- #ifdef APP-HARMONY -->
    <MobileHarmonyVueCatalog v-else-if="catalog === 'vue'" />
    <!-- #endif -->
    <!-- #ifdef H5 -->
    <ReactExamples v-if="catalog === 'react'" />
    <SupplementExamples v-else-if="catalog === 'vue'" />
    <!-- #endif -->
    <!-- #ifdef H5 || APP-ANDROID || APP-HARMONY -->
    <view v-else class="glass-examples__mobile">
    <!-- #endif -->
    <view class="glass-examples__hero">
      <MobileGlassCounter :value="hours[period]" unit="h" />
      <text class="glass-examples__caption">{{ stat.label === '日' ? '今日' : '本' + stat.label }}时长</text>
      <MobileSegmented surface="hybrid" v-model="period" fit single-row label="日历范围" :options="periods" />
    </view>
    <MobileSegmented surface="hybrid" v-model="page" single-row label="组件分类" :options="pages" />
    <!-- #ifdef H5 -->
    <VueGlassExamples v-if="page === 'vue'" />
    <!-- #endif -->
    <!-- #ifdef APP-HARMONY -->
    <MobileHarmonyVueShowcase v-if="page === 'vue'" />
    <!-- #endif -->
    <view v-if="page === 'actions'" class="glass-examples__section">
      <text class="glass-examples__heading">卡片预览</text>
      <view class="glass-examples__scene">
        <MobileGlassCard backdrop>
          <MobileGlassBadge label="本地预览" flow />
          <text class="glass-examples__route">{{ name.trim() || city || '未填写标题' }}</text>
          <text class="glass-examples__copy">{{ date && time ? date + '　' + time : '可在输入页选择时间' }}</text>
        </MobileGlassCard>
      </view>
      <text class="glass-examples__heading">当前计数　{{ count }}</text>
      <MobileGlassButtonGroup class="glass-examples__party" :items="group" label="调整计数" size="lg" @action="count = $event === 'reset' ? 1 : count + ($event === 'plus' ? 1 : -1)" />
      <text class="glass-examples__heading">操作与确认</text>
      <MobileGlassActionButton label="播放按钮动效" pending-label="播放中" :pending="pending" :success="finished" success-label="已完成" @action="play" />
      <view class="glass-examples__space" />
      <MobileSlideConfirm direct track-id="glass-slide-example" label="确认" success-label="已确认" :busy="false" :disabled="slid" :done="slid" @confirm="slid = true" />
      <MobileAction variant="link" block :disabled="pending" @click="slid = finished = false">重新体验</MobileAction>
    </view>
    <view v-if="page === 'fields'" class="glass-examples__section">
      <text class="glass-examples__heading">跨城市与站点搜索</text>
      <MobileGlassSearch name="glass-find" label="搜索目的地" placeholder="试试输入「杭州」" v-model="query" :layers="layers" />
      <text class="glass-examples__heading">卡片设置</text>
      <MobileGlassCard>
        <MobileField field="glass-name" v-model="name" label="卡片标题" clearable placeholder="输入两字以上的名称"
          :error="name && name.trim().length < 2 ? '请至少输入两个字' : ''" />
        <MobileField field="glass-city" label="目的地">
          <MobileSelect field="glass-city" label="目的地" anchored pill :options="destinations" v-model="city"
            placeholder="选择目的地" clear-label="清除目的地" />
        </MobileField>
        <MobileGlassSwitch label="提醒开关" v-model="remind" />
        <MobileCheckbox shape="circle" indicator-size="22px" aria-label="重复提醒" v-model="repeat">
          <text class="glass-examples__copy">重复提醒</text>
        </MobileCheckbox>
        <!-- #ifdef H5 || APP-ANDROID || APP-HARMONY -->
        <view class="glass-examples__heading glass-examples__range-label">
          <text class="glass-examples__range-title">提前提醒（分钟）</text>
          <MobileGlassCounter :value="String(level)" follow />
        </view>
        <!-- #endif -->
        <!-- #ifndef H5 || APP-ANDROID || APP-HARMONY -->
        <text class="glass-examples__heading">提前 {{ level }} 分钟</text>
        <!-- #endif -->
        <MobileGlassSlider thumb-outline label="提前提醒" v-model="level" :min="5" :max="120" :step="5" :disabled="!remind" />
      </MobileGlassCard>
      <text class="glass-examples__heading">多选</text>
      <MobileGlassCard>
        <MobileField field="glass-stops" label="途经城市">
          <MobileMultiSelect field="glass-stops" label="途经城市" :options="cities" v-model="stops" />
        </MobileField>
        <MobileMultiChoice field="glass-luggage" label="随身物品" :options="essentials" v-model="luggage" no-bottom-space />
      </MobileGlassCard>
      <text class="glass-examples__heading">日期与时间</text>
      <MobileGlassDateReel v-model:date="date" v-model:time="time" :minute-step="5" />
      <view class="glass-examples__times">
        <MobileAction tone="primary" glass-material="tinted" class="glass-examples__quick glass-examples__quick--hour" @click="quickTime('hour')">下一整点</MobileAction>
        <MobileAction glass-material="clear" class="glass-examples__quick" @click="quickTime('tomorrow')">明天 9:00</MobileAction>
        <MobileAction tone="primary" glass-material="tinted" class="glass-examples__quick glass-examples__quick--monday" @click="quickTime('monday')">周一 9:00</MobileAction>
      </view>
      <text aria-live="polite" class="glass-examples__caption">{{ date && time ? date + '　' + time : '' }}</text>
    </view>
    <view v-if="page === 'popup'" class="glass-examples__section">
      <text class="glass-examples__heading">下拉菜单</text>
      <MobileGlassMenu trigger-id="glass-drop" mode="dropdown" over="center" label="清空输入" :items="actions" @select="notify" />
      <text class="glass-examples__heading">浮层</text>
      <MobileGlassMenu trigger-id="glass-pop" mode="popover" :label="preset && remind ? '提前 ' + level + ' 分钟' : '提醒详情'" :items="presets" panel-title="提醒详情"
        :description="remind ? '提前 ' + level + ' 分钟提醒' : '提醒开关已关闭'" @select="setReminder" />
      <text class="glass-examples__heading">多级菜单</text>
      <MobileGlassMenu trigger-id="glass-menu" mode="menu" label="更多选项" :items="menu" @select="notify" />
      <text class="glass-examples__heading">对话框与通知</text>
      <MobileAction tone="primary" class="glass-examples__button" block @click="dialog = true"><text class="glass-examples__primary">预览对话框</text></MobileAction>
      <MobileAction variant="link" block @click="announce('通知预览')">显示通知</MobileAction>
      <MobileConfirmDialog v-model="dialog" native-glass-pair title="查看通知效果？" message="仅在当前页面显示通知。"
        :destructive="false" confirm-text="查看通知" @confirm="announce('通知预览')" />
    </view>
    <view v-if="page === 'motion'" class="glass-examples__section">
      <text class="glass-examples__heading">轮播</text>
      <MobileSegmented surface="hybrid" label="轮播方向" fit single-row v-model="direction" :options="directions" />
      <MobileGlassCarousel :key="direction" bend v-model="slide" :items="fruit" :interval="3000"
        :vertical="direction === 'vertical'" :height="direction === 'vertical' ? 460 : 300" label="水果图集">
        <template #default="{ index }">
          <view class="glass-fruit" :style="{backgroundColor:fruit[index].wall}">
            <view class="glass-fruit__table" :style="{backgroundColor:fruit[index].table}" />
            <view class="glass-fruit__plate" :style="{backgroundColor:fruit[index].plate}" />
            <view class="glass-fruit__slice">
              <view class="glass-fruit__peel" />
              <view class="glass-fruit__pith" />
              <view class="glass-fruit__flesh" />
              <view v-for="(seed,n) in seeds" :key="n" class="glass-fruit__seed" :style="{left:seed[0]+'%',top:seed[1]+'%'}" />
            </view>
          </view>
          <text class="glass-fruit__name">{{ fruit[index].label }}</text>
          <text class="glass-fruit__note">不只是一种水果</text>
        </template>
      </MobileGlassCarousel>
      <text class="glass-examples__heading">折叠面板</text>
      <MobileGlassAccordion :items="accordion" v-model="open" />
      <text class="glass-examples__heading">折叠列表</text>
      <MobileGlassAccordion :items="accordion" tiles />
      <text class="glass-examples__heading">波纹转场</text>
      <view class="glass-examples__scene" :class="{ 'glass-examples__scene--alternate': alternate }">
        <MobileGlassCard backdrop>
          <text class="glass-examples__route">{{ alternate ? '从右到左' : '从左到右' }}</text>
          <MobileAction id="glass-turn" tone="primary" class="glass-examples__button" block @click="turn"><text class="glass-examples__primary">切换方向</text></MobileAction>
        </MobileGlassCard>
      </view>
    </view>
    <text class="glass-examples__foot">仅在当前页面预览，关闭后清空输入。</text>
    <MobileGlassToast v-model="toast" :sequence="sequence" title="通知" :description="toast === '通知预览' ? '点按下方按钮关闭通知' : undefined" action-label="知道了" />
    <!-- #ifdef H5 || APP-ANDROID || APP-HARMONY -->
    </view>
    <!-- #endif -->
  </view>
</template>
<style scoped>
/* #ifdef APP-HARMONY */
.glass-examples__party { width: 100%; max-width: 206px; }
/* #endif */
.glass-examples__mobile { margin-top:16px; }
.glass-examples,.glass-examples__hero,.glass-examples__section { display:flex; flex-direction:column; min-width:0; }
.glass-examples__hero { background-color:var(--mobile-workspace-surface); border-radius:26px; padding:24px 16px 16px; margin-bottom:18px; }
.glass-examples__caption { text-align:center; margin:4px 0 20px; color:var(--mobile-workspace-muted); font-size:15px; }
.glass-examples__heading { font-size:var(--mobile-type-label,14px); font-weight:600; color:var(--mobile-workspace-muted); margin:20px 4px 9px; }
/* #ifdef APP-ANDROID || APP-HARMONY */
/* Let the native scene extend into the 16px page gutters. */
.glass-examples { overflow:visible; }
.glass-examples__range-label { flex-direction:row; align-items:center; justify-content:space-between; margin:16px 12px 1px; }
.glass-examples__range-title { font-size:13px; line-height:19.5px; font-weight:500; color:var(--mobile-workspace-ink); }
/* #endif */
.glass-examples__route { color:var(--mobile-workspace-ink); font-size:22px; font-weight:700; margin:14px 0 6px; }
.glass-examples__copy { color:var(--mobile-workspace-ink); font-size:var(--mobile-type-body,16px); line-height:24px; }
.glass-examples__foot { margin:18px 0 14px; font-size:13px; color:var(--mobile-workspace-muted); text-align:center; }
.glass-examples__scene { padding:14px; border-radius:26px; background-color:var(--mobile-workspace-accent); }
.glass-examples__scene--alternate { background-color:#196a6e; }
/* #ifdef APP-HARMONY */
.glass-examples__scene { background-image:linear-gradient(to bottom right, #408c80, #107063, #379e9e, #29597e); }
.glass-examples__scene--alternate { background-image:linear-gradient(to bottom right, #1f776c, #416ea8, #69a8aa); }
/* #endif */
.glass-examples__primary { color:var(--mobile-workspace-on-accent,#fff); font-size:var(--mobile-type-body,16px); font-weight:650; }
.glass-examples__times { display:flex; flex-wrap:wrap; flex-direction:row; justify-content:center; }
.glass-examples__quick.mobile-action { display:flex; align-items:center; justify-content:center; padding:0 12px; min-height:44px; border-radius:22px; font-size:14px; font-weight:600; background-color:var(--mobile-workspace-surface); color:var(--mobile-workspace-ink); }
.glass-examples__quick--hour.mobile-action { background-color:#b94d00; color:#fff; }
.glass-examples__quick--monday.mobile-action { background-color:#8324d4; color:#fff; }
/* #ifdef APP && VUE3-VAPOR */
.glass-examples__button.mobile-action { min-height:46px; border-radius:24px; }
.glass-examples__times { margin:8px 0; }
.glass-examples__quick.mobile-action { margin:4px; }
.glass-fruit { height:460rpx; max-height:240px; }
.glass-fruit__slice { height:39%; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.glass-examples__times { gap:8px; margin:12px 0; }
.glass-fruit { aspect-ratio:1; max-height:270px; }
.glass-fruit__slice { aspect-ratio:2; }
/* #endif */
.glass-fruit { position:relative; width:100%; overflow:hidden; border-radius:20px; }
.glass-fruit__table { position:absolute; bottom:0; left:0; width:100%; height:30%; }
.glass-fruit__plate { position:absolute; bottom:19%; left:14%; width:72%; height:10%; border-radius:50%; }
.glass-fruit__slice,.glass-fruit__peel,.glass-fruit__pith,.glass-fruit__flesh { position:absolute; border-bottom-left-radius:200px; border-bottom-right-radius:200px; }
.glass-fruit__slice { bottom:24%; left:11%; width:78%; background-color:#1f6b3f; }
.glass-fruit__peel { left:3%; width:94%; height:94%; background-color:#7db85a; }
.glass-fruit__pith { left:5.5%; width:89%; height:89%; background-color:#f7f3e3; }
.glass-fruit__flesh { left:8%; width:84%; height:84%; background-color:#e0383e; }
.glass-fruit__seed { position:absolute; width:3%; height:9%; border-radius:6px; background-color:#1b1b1d; }
.glass-fruit__name { display:block; font-size:13px; color:var(--mobile-workspace-ink); font-weight:550; margin:10px 4px 1px; }
.glass-fruit__note { display:block; font-size:12px; color:var(--mobile-workspace-muted); margin-left:4px; }
.glass-examples__space { height:12px; }
/* #ifdef H5 */
/* Same preset colours as the reference. Keep larger touch targets and
   preserve the high contrast fallback when the glass renderer is off. */
@media (prefers-contrast:no-preference) and (forced-colors:none) {
  .glass-examples__quick--hour.mobile-action[data-glass-host] { background-color:#ff6900; }
  .glass-examples__quick--monday.mobile-action[data-glass-host] { background-color:#9810fa; }
}
.glass-examples__range-label { display:flex; align-items:center; justify-content:space-between; margin:16px 12px 1px; font-size:13px; line-height:19.5px; font-weight:500; color:var(--mobile-workspace-ink); }
.glass-examples__range-label :deep(.glass-counter__drums),.glass-examples__range-label :deep(.glass-counter__digit) { font-size:inherit; line-height:inherit; font-weight:inherit; color:var(--mobile-workspace-muted); }
.glass-examples__section :deep(.glass-carousel) { margin-top:14px; }
.glass-examples__section :deep(.glass-carousel--vertical .glass-fruit) { aspect-ratio:auto; height:calc(100% - 52px); }
.glass-examples__scene { background-image:linear-gradient(117deg,#ffffff40,transparent 32%,#44d5c48c 64%,#452ea470); }
.glass-examples__scene--alternate { background-image:linear-gradient(117deg,#31d4bf40,#5683aa8c 62%,#ffffff40); }
.glass-examples__section :deep(.mobile-select) { margin:0 0 8px; }
.glass-examples__section :deep(.mobile-field + .mobile-field) { margin-top:16px; }
.glass-examples__section :deep(.mobile-checkbox) { min-height:44px; display:flex; align-items:center; gap:10px; }
.glass-examples__section :deep(.mobile-action--primary:not(.glass-examples__quick)) { min-height:46px; border-radius:24px; background-color:var(--mobile-workspace-accent); color:var(--mobile-workspace-on-accent,#fff); font-weight:600; }
/* #endif */
</style>
