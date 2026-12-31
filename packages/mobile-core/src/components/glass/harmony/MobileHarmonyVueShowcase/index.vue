<script setup lang="ts">
// Keep the control state local to this gallery.
import { computed, onBeforeUnmount, ref } from 'vue'
import { useGlassPreview } from '../../../../composables/glass/examples/useGlassPreview'
import { previewCards, previewCities } from '../../../../utils/glass/models/glass-preview'
import { useGlassSweep } from '../../../../composables/glass/glass-sweep'
import { searchScore } from '../../../../utils/glass/models/glass-search-model'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileBottomSheet from '../../../overlays/MobileBottomSheet/index.vue'
import MobileCheckbox from '../../../forms/MobileCheckbox/index.vue'
import MobileConfirmDialog from '../../../overlays/MobileConfirmDialog/index.vue'
import MobileField from '../../../forms/MobileField/index.vue'
import MobileGlassAccordion from '../../controls/MobileGlassAccordion/index.vue'
import MobileGlassActionButton from '../../actions/MobileGlassActionButton/index.vue'
import MobileGlassBadge from '../../controls/MobileGlassBadge/index.vue'
import MobileGlassButtonGroup from '../../actions/MobileGlassButtonGroup/index.vue'
import MobileGlassCard from '../../surfaces/MobileGlassCard/index.vue'
import MobileGlassCounter from '../../controls/MobileGlassCounter/index.vue'
import MobileGlassDateReel from '../../controls/MobileGlassDateReel/index.vue'
import MobileGlassMenu from '../../controls/MobileGlassMenu/index.vue'
import MobileGlassSlider from '../../controls/MobileGlassSlider/index.vue'
import MobileGlassSwitch from '../../controls/MobileGlassSwitch/index.vue'
import MobileGlassToast from '../../controls/MobileGlassToast/index.vue'
import MobileHarmonyVueBar from '../MobileHarmonyVueBar/index.vue'
import MobileHarmonyVueInbox from '../MobileHarmonyVueInbox/index.vue'
import MobileHarmonyVueOrbs from '../MobileHarmonyVueOrbs/index.vue'
import MobileHarmonyVueSlides from '../MobileHarmonyVueSlides/index.vue'
import MobileSearch from '../../../navigation/MobileSearch/index.vue'
import MobileSegmented from '../../../navigation/MobileSegmented/index.vue'
import MobileSelect from '../../../forms/MobileSelect/index.vue'
import MobileSlideConfirm from '../../../actions/MobileSlideConfirm/index.vue'

const changeWithSweep = useGlassSweep()
const { section, cardTab, page, name, query, destination, volume, remind, repeat, sheet, snap, dialog, changeVolume } = useGlassPreview()
const directions = ['城市', '时间'].map(label => ({ label, value: label }))
const stops = previewCities.map(label => ({ label, id:label }))
const results = computed(() => stops.filter(stop => searchScore(stop, query.value) > 0))
const destinations = [...previewCities.map(name => ({ id:name, name })), { id:'closed', name:'不可选', disabled:true }]
const date = ref('')
const time = ref('')
const actions = ['减小','重置','增大'].map(label => ({ label, id:label }))
const menu = directions.map(({ label }) => ({ label, id: label }))
function showCardTab(label: string) {
  cardTab.value = label
  notify('卡片显示' + label)
}
const snooze = [{ id:'hour', label:'一小时后' }]
const removed = ref<string[]>([])
const minutes = ref(Array.from({ length:16 }, (_, i) => ({ label:'提前 ' + (i+1)*5 + ' 分钟', on:i === 5 })))
const selected = computed(() => minutes.value.filter(item => item.on).length)
const toast = ref('')
const sequence = ref(0)
function notify(message:string) {
  toast.value = message
  sequence.value++
}
function choose(city:string) {
  destination.value = city
  notify('已选择' + city)
}
function pick(city:string) {
  query.value = city
  choose(city)
}
const pending = ref(false)
const finished = ref(false)
const confirmed = ref(false)
let playTimer: ReturnType<typeof setTimeout> | undefined
let resetTimer: ReturnType<typeof setTimeout> | undefined
function play() {
  if (pending.value || finished.value) return
  pending.value = true
  playTimer = setTimeout(() => {
    pending.value = false
    finished.value = true
    playTimer = setTimeout(() => { finished.value = false }, 1800)
  }, 600)
}
function confirmSlide() {
  if (confirmed.value) return
  confirmed.value = true
  notify('已确认')
  resetTimer = setTimeout(() => { confirmed.value = false }, 1800)
}
onBeforeUnmount(() => { clearTimeout(playTimer); clearTimeout(resetTimer) })
function returnToPreview() {
  void changeWithSweep('mobile-vue-sweep', () => { section.value = '预览' }, 'bottom')
}
</script>

<template>
  <view class="showcase">
    <MobileHarmonyVueBar v-model="section" preview />
    <template v-if="section === '预览'">
      <view class="space"><MobileSegmented v-model="cardTab" :options="directions" fit native-fit-size="md" single-row label="卡片信息" /></view>
      <view class="space scene">
        <MobileGlassCard live surface="hybrid">
          <view class="preview-summary">
            <MobileGlassBadge label="内容预览" flow paint="#3291ff" ink="#ffffff" :width="62" />
            <text class="title">{{ name.trim() || '未填写标题' }}</text>
            <text v-if="cardTab === '城市'" class="body">{{ destination || '尚未选择城市' }}</text>
            <text v-else class="body">{{ date && time ? date + ' ' + time : '尚未选择时间' }}</text>
          </view>
        </MobileGlassCard>
      </view>
      <view class="space"><MobileHarmonyVueSlides v-model="page" preview /></view>
      <view class="space"><MobileGlassAccordion :items="previewCards" /></view>
    </template>
    <template v-else-if="section === '设置'">
      <view class="space"><MobileField field="vue-preview-name" label="卡片标题" v-model="name" clearable placeholder="输入卡片标题" /></view>
      <view class="space">
        <MobileSearch v-model="query" name="vue-preview-city" label="搜索城市" placeholder="搜索城市" liquid live inline-completion auto-select-first
          :suggestions="results" :suggestion-status="query && !results.length ? '暂无匹配城市' : ''" @select="pick" />
      </view>
      <view class="space">
        <MobileSelect v-model="destination" field="vue-preview-stop" label="目的地" placeholder="目的地" inline-label pill anchored
          :clearable="false" :options="destinations" />
      </view>
      <view class="space" aria-label="日期时间">
        <MobileGlassDateReel v-model:date="date" v-model:time="time" mode="datetime" :minute-step="5" />
      </view>
      <view class="space">
        <view class="row range"><text class="small">提醒音量</text><MobileGlassCounter :value="String(volume)" follow /></view>
        <MobileGlassSlider v-model="volume" label="提醒音量" />
      </view>
      <view class="space"><MobileGlassSwitch v-model="remind" label="提醒开关" /></view>
      <view class="space">
        <MobileCheckbox v-model="repeat" aria-label="每周重复" shape="circle" indicator-size="22px">
          <text class="check">每周重复</text>
        </MobileCheckbox>
      </view>
    </template>
    <template v-else-if="section === '操作'">
      <view class="space">
        <MobileGlassActionButton label="播放按钮动效" pending-label="播放中" success-label="已完成" :pending="pending" :success="finished" @action="play" />
      </view>
      <view class="space"><MobileGlassButtonGroup :items="actions" label="调节音量" @action="notify(changeVolume($event))" /></view>
      <view class="space">
        <MobileSlideConfirm track-id="vue-preview-slide" label="滑动确认" idle-label="滑动确认" success-label="已确认"
          :busy="false" :disabled="confirmed" :done="confirmed" direct @confirm="confirmSlide" />
      </view>
      <view class="row space">
        <MobileGlassMenu trigger-id="vue-preview-change" mode="dropdown" label="切换城市" :items="stops" @select="choose" />
        <MobileGlassMenu trigger-id="vue-preview-more" mode="menu" label="更多操作" custom-trigger align="end" :items="menu" @select="showCardTab">
          <template #trigger><text class="body">更多</text></template>
        </MobileGlassMenu>
      </view>
      <view class="space"><MobileHarmonyVueInbox v-model="removed" preview @action="notify" /></view>
    </template>
    <template v-else>
      <MobileAction id="vue-preview-drawer" class="button space" glass-material="clear" block @click="sheet = true"><text class="body">打开底部抽屉</text></MobileAction>
      <MobileAction class="button space" glass-material="clear" block @click="dialog = true"><text class="body">打开对话框</text></MobileAction>
      <view class="space">
        <MobileGlassMenu mode="popover" trigger-id="vue-preview-snooze" label="设置提醒" :items="snooze" @select="notify('已选择一小时后')">
          <template #trigger><text class="body">稍后提醒</text></template>
        </MobileGlassMenu>
      </view>
      <MobileAction class="button space" glass-material="clear" block @click="notify('通知预览')"><text class="body">显示通知</text></MobileAction>
      <view class="space"><MobileHarmonyVueOrbs planning /></view>
      <MobileAction class="button space" id="mobile-vue-sweep" glass-material="clear" block @click="returnToPreview">
        <text class="body">转场返回预览</text>
      </MobileAction>
      <MobileBottomSheet v-model="sheet" title="提醒选项" close-label="关闭提醒" material="glass" root-portal resizable
        :snap-points="[.3,.6,.9]" v-model:snap="snap" trigger-id="vue-preview-drawer">
        <view v-for="item in minutes" :key="item.label" class="minute">
          <MobileCheckbox v-model="item.on" :aria-label="item.label" shape="square" indicator-size="22px">
            <text class="check">{{ item.label }}</text>
          </MobileCheckbox>
        </view>
        <template #footer>
          <view class="row footer">
            <view class="count">
              <text class="small">已选 </text><MobileGlassCounter :value="String(selected)" compact /><text class="small"> 项</text>
            </view>
            <MobileAction class="button" glass-material="clear" @click="sheet = false"><text class="body">完成</text></MobileAction>
          </view>
        </template>
      </MobileBottomSheet>
      <MobileConfirmDialog v-model="dialog" title="确认当前标题？" :message="name" :destructive="false" cancel-text="取消" confirm-text="确认" />
    </template>
    <MobileGlassToast v-model="toast" :sequence="sequence" kind="success" side="bottom" title="通知" less-label="收起" clear-label="清空" />
  </view>
</template>

<style scoped>
.showcase { margin-top:18px; padding-bottom:20px; min-width:0; }
.space { margin-top:22px; min-width:0; }
.row,.count { flex-direction:row; align-items:center; }
.row { justify-content:space-between; }
.scene { border-radius:32px; padding:16px; background-color:var(--mobile-workspace-surface); background-image:linear-gradient(to top right,rgba(184,137,228,.4),rgba(79,111,239,.4),rgba(59,216,196,.67)); }
/* Add the web card's remaining inset and the inline badge's leading. */
.preview-summary { padding:8px 5px 5px; }
.title { color:var(--mobile-workspace-ink); font-weight:700; font-size:19px; line-height:28px; margin:18px 0 6px; }
.body,.check { color:var(--mobile-workspace-ink); font-size:16px; line-height:24px; }
.check { margin-left:10px; }
.range { margin:0 12px; }
.small { font-size:13px; line-height:20px; color:var(--mobile-workspace-ink); font-weight:500; }
.button.mobile-action { padding:0 16px; min-height:48px; border-radius:24px; background-color:var(--mobile-workspace-surface); }
.minute { min-height:50px; justify-content:center; padding:0 16px; }
.footer { padding:8px 16px; }
</style>
