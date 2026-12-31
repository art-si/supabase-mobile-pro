<script setup lang="ts">
// Native presentation of web-glass-catalog.ts. Fixtures and order match
// LiquidGlass-Vue 0.7.1 (MIT, vendor/liquid-glass/LICENSE.vue.txt).
import { onBeforeUnmount, ref } from 'vue'
import { openNativeWebsite } from '../../../../utils/navigation/external-links'
import { useGlassSweep } from '../../../../composables/glass/glass-sweep'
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
import MobileGlassDateReel from '../../controls/MobileGlassDateReel/index.vue'
import MobileGlassMenu from '../../controls/MobileGlassMenu/index.vue'
import MobileGlassSearch from '../../controls/MobileGlassSearch/index.vue'
import MobileGlassSlider from '../../controls/MobileGlassSlider/index.vue'
import MobileGlassSwitch from '../../controls/MobileGlassSwitch/index.vue'
import MobileGlassToast from '../../controls/MobileGlassToast/index.vue'
import MobileHarmonyVueBar from '../MobileHarmonyVueBar/index.vue'
import MobileHarmonyVueInbox from '../MobileHarmonyVueInbox/index.vue'
import MobileHarmonyVueOrbs from '../MobileHarmonyVueOrbs/index.vue'
import MobileHarmonyVueSlides from '../MobileHarmonyVueSlides/index.vue'
import Stage from './modules/MobileHarmonyVueStage.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'
import MobileSegmented from '../../../navigation/MobileSegmented/index.vue'
import MobileSelect from '../../../forms/MobileSelect/index.vue'
import MobileSlideConfirm from '../../../actions/MobileSlideConfirm/index.vue'

const changeWithSweep = useGlassSweep()
const options = (...labels:string[]) => labels.map(label => ({ label, value:label }))
const actions = (...labels:string[]) => labels.map(label => ({ label, id:label }))
const groups = options('展示','表单','操作','反馈')
const groupNames = groups.map(item => item.label).join(' · ')
const group = ref('展示')
const page = ref(2)
const open = ref('')
const accordion = [
  { id:'motion', title:'动态折射', content:'玻璃边缘会折弯光线。' },
  { id:'style', title:'自定义样式', content:'用 CSS 变量调整颜色。' },
]
const email = ref('')
const query = ref('')
const layers = [
  { id:'components', label:'组件', items:actions('玻璃按钮','玻璃卡片','分段切换') },
  { id:'guide', label:'指南', items:actions('玻璃材质','快速开始') },
]
const themes = ['夜色','日光','跟随系统'].map(name => ({ name, id:name }))
const selected = ref('夜色')
const amount = ref(68)
const enabled = ref(true)
const repeat = ref(false)
const date = ref('2026-12-10')
const saved = ref(false)
const pending = ref(false)
const done = ref(false)
const unlocked = ref(false)
const tools = actions('撤销','重做','复制')
const picked = ref('')
const nav = ref('首页')
const tab = ref('周')
const periods = options('日','周','月')
const removed = ref<string[]>([])
const dropdown = ref('')
const extras = actions('分享链接','添加收藏','创建副本')
const menu = ref('')
const items = [...actions('保存到资料库','分享'), { label:'删除', id:'删除', destructive:true }]
const sheet = ref(false)
const snap = ref(.6)
const dialog = ref(false)
const toast = ref('')
const sequence = ref(0)
const alternate = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
function submit() {
  if (pending.value || done.value) return
  pending.value = true
  timer = setTimeout(() => { pending.value = false; done.value = true }, 700)
}
onBeforeUnmount(() => clearTimeout(timer))
function openDrawer() {
  snap.value = .6
  sheet.value = true
}
function notify() {
  toast.value = '已保存'
  sequence.value++
}
function change() {
  void changeWithSweep('lg-catalog-sweep', () => { alternate.value = !alternate.value }, 'center')
}
async function visit(url:string) {
  try { await openNativeWebsite(url) }
  catch { uni.showToast({ title:'暂时无法打开浏览器。', icon:'none' }) }
}
</script>

<template>
  <view class="catalog">
    <MobileSegmented v-model="group" :options="groups" single-row label="官方示例分类" />
    <template v-if="group === '展示'">
      <Stage demo="GlassCard" title="玻璃卡片">
        <MobileGlassCard class="weather" live aria-label="控件分类">
          <text class="strong">控件分类</text>
          <text class="degrees">{{ groups.length }}</text>
          <text class="caption">{{ groupNames }}</text>
        </MobileGlassCard>
      </Stage>
      <Stage demo="GlassCheckbox" title="圆形复选框">
        <MobileCheckbox v-model="repeat" shape="circle" indicator-size="22px" aria-label="记住此设备"><text class="check">记住此设备</text></MobileCheckbox>
      </Stage>
      <Stage demo="GlassSheet" title="底部抽屉">
        <MobileAction id="vue-show-drawer" glass-material="clear" class="button" @click="openDrawer"><text class="body">打开抽屉</text></MobileAction>
      </Stage>
      <Stage demo="GlassCarousel" title="轮播"><MobileHarmonyVueSlides v-model="page" /></Stage>
      <Stage demo="GlassBadge" title="徽标">
        <MobileGlassCard class="news">
          <view class="badge"><MobileGlassBadge label="新功能" flow paint="#1d6dcd" ink="#ffffff" /></view>
          <text class="strong">十二月更新</text>
          <text class="copy">滑杆、开关和复选框已加入组件库。</text>
        </MobileGlassCard>
      </Stage>
      <Stage demo="GlassPopover" title="气泡弹层">
        <MobileGlassMenu trigger-id="vue-material" mode="popover" label="材质说明" panel-title="透明玻璃" description="微微磨砂，保留背景的层次。">
          <template #trigger><text class="body">查看材质</text></template>
        </MobileGlassMenu>
      </Stage>
      <Stage demo="GlassAccordion" title="折叠面板">
        <view class="full"><MobileGlassAccordion v-model="open" :items="accordion" /></view>
      </Stage>
    </template>
    <template v-else-if="group === '表单'">
      <Stage demo="GlassInput" title="输入框">
        <view class="full">
          <MobileField field="vue-reference-email" v-model="email" label="电子邮箱" inputmode="email" placeholder="name@example.com" clearable
            :error="email && !email.includes('@') ? '请包含 @ 符号' : ''" />
        </view>
      </Stage>
      <Stage demo="GlassSearch" title="搜索框">
        <view class="full">
          <MobileGlassSearch v-model="query" name="vue-reference-search" label="搜索组件" placeholder="试试输入「玻璃」"
            empty-label="没有找到匹配项" :layers="layers" />
        </view>
      </Stage>
      <Stage demo="GlassSelect" title="下拉选择">
        <view class="full">
          <MobileSelect v-model="selected" field="vue-reference-theme" label="显示主题" placeholder="显示主题" inline-label anchored pill
            :options="themes" :clearable="false" />
        </view>
      </Stage>
      <Stage demo="GlassSlider" title="滑杆">
        <view class="full">
          <view class="range"><text class="caption">折射强度</text><text class="amount">{{ amount }}</text></view>
          <MobileGlassSlider v-model="amount" label="折射强度" />
        </view>
      </Stage>
      <Stage demo="GlassSwitch" title="开关">
        <view class="line">
          <view aria-hidden="true" class="wave">
            <view v-for="(height,i) in [4,12,18,8,14,4]" :key="i" class="bar" :style="{ height:height+'px' }" />
          </view>
          <MobileGlassSwitch v-model="enabled" label="环境光" />
        </view>
      </Stage>
      <Stage demo="GlassCheckbox" title="圆形复选框">
        <MobileCheckbox v-model="repeat" shape="circle" indicator-size="22px" aria-label="记住此设备"><text class="check">记住此设备</text></MobileCheckbox>
      </Stage>
      <Stage demo="GlassDateReel" title="日期滚轮">
        <view class="full" aria-label="到访日期">
          <MobileGlassDateReel v-model:date="date" mode="date" :start-year="2020" :end-year="2040" />
        </view>
      </Stage>
    </template>
    <template v-else-if="group === '操作'">
      <Stage demo="GlassButton" title="玻璃按钮">
        <MobileAction glass-material="clear" class="button" :aria-pressed="saved" @click="saved = !saved">
          <MobileIcon name="stars" size="17px" />
          <text class="spark">{{ saved ? '已点亮' : '点亮灵感' }}</text>
          <MobileIcon v-if="!saved" name="arrow-up-right-square" size="15px" />
        </MobileAction>
      </Stage>
      <Stage demo="GlassActionButton" title="操作按钮">
        <view class="full">
          <MobileGlassActionButton label="提交更改" :pending="pending" :success="done" pending-label="正在提交" success-label="已完成" @action="submit" />
        </view>
        <MobileAction v-if="done" glass-material="clear" class="reset" @click="done = false"><text class="muted">还原演示</text></MobileAction>
      </Stage>
      <Stage demo="GlassButtonGroup" title="按钮组">
        <MobileGlassButtonGroup :items="tools" label="编辑工具栏" @action="picked = $event" />
        <text v-if="picked" class="state">已选择 {{ picked }}</text>
      </Stage>
      <Stage demo="GlassTabBar" title="底部导航"><MobileHarmonyVueBar v-model="nav" /></Stage>
      <Stage demo="GlassTabs" title="分段切换">
        <view class="full"><MobileSegmented v-model="tab" :options="periods" label="时间范围" fit single-row /></view>
        <text class="state">当前视图 · {{ tab }}</text>
      </Stage>
      <Stage demo="GlassSlideToConfirm" title="滑动确认">
        <view class="full">
          <MobileSlideConfirm track-id="vue-reference-slide" label="滑动解锁" idle-label="滑动解锁" :disabled="unlocked" :done="unlocked"
            success-label="已确认" :busy="false" direct @confirm="unlocked = true" />
        </view>
        <MobileAction v-if="unlocked" glass-material="clear" class="reset" @click="unlocked = false"><text class="muted">还原演示</text></MobileAction>
      </Stage>
      <Stage demo="GlassSwipeList" title="滑动列表"><MobileHarmonyVueInbox v-model="removed" /></Stage>
      <Stage demo="GlassDropdownMenu" title="下拉菜单">
        <MobileGlassMenu trigger-id="vue-reference-dropdown" mode="dropdown" label="更多操作" :items="extras" @select="dropdown = $event" />
        <text v-if="dropdown" class="state">已选择 {{ dropdown }}</text>
      </Stage>
      <Stage demo="GlassMenu" title="菜单">
        <MobileGlassMenu trigger-id="vue-reference-menu" mode="menu" label="更多操作" align="center" :items="items" @select="menu = $event" />
        <text v-if="menu" class="state">已选择 {{ menu }}</text>
      </Stage>
    </template>
    <template v-else>
      <Stage demo="GlassThinkingOrbs" title="思考动效"><MobileHarmonyVueOrbs /></Stage>
      <Stage demo="GlassSheet" title="底部抽屉">
        <MobileAction id="vue-feedback-drawer" glass-material="clear" class="button" @click="openDrawer"><text class="body">打开抽屉</text></MobileAction>
      </Stage>
      <Stage demo="GlassDialog" title="对话框">
        <MobileAction glass-material="clear" class="button" @click="dialog = true"><text class="body">打开对话框</text></MobileAction>
      </Stage>
      <Stage demo="GlassToaster" title="轻提示">
        <MobileAction glass-material="clear" class="button" @click="notify"><text class="body">显示提示</text></MobileAction>
      </Stage>
      <Stage demo="sweepPage" title="页面转场">
        <MobileAction id="lg-catalog-sweep" glass-material="clear" class="button" @click="change"><text class="body">切换场景</text></MobileAction>
        <text class="state">{{ alternate ? '场景二 · 黎明' : '场景一 · 夜色' }}</text>
      </Stage>
    </template>
    <MobileBottomSheet v-model="sheet" title="底部抽屉" close-label="关闭" resizable material="glass" root-portal
      :trigger-id="group === '展示' ? 'vue-show-drawer' : 'vue-feedback-drawer'" :snap-points="[.32,.6,.9]" v-model:snap="snap">
      <view class="drawer">
        <text class="body">向上拖动把手展开，向下快速滑动关闭。</text>
        <MobileAction variant="link" class="player" @click="visit('https://www.shenduzhiyou.com/components/sheet')"><text class="strong">体验音乐播放器</text></MobileAction>
      </view>
    </MobileBottomSheet>
    <MobileConfirmDialog v-model="dialog" title="保存更改" message="你的更改将保存在当前设备。" cancel-text="取消" confirm-text="完成" :destructive="false" />
    <MobileGlassToast v-model="toast" :sequence="sequence" description="你的更改已同步。" kind="success" side="bottom" title="通知" less-label="收起" clear-label="清空" />
  </view>
</template>

<style scoped>
.catalog { margin-top:14px; padding-bottom:20px; min-width:0; }
.full { width:100%; min-width:0; }
.weather { padding:12px 16px; }
.strong,.body,.copy,.spark,.check { color:var(--mobile-workspace-ink); font-size:14px; line-height:21px; }
.strong { font-weight:700; }
.degrees { color:var(--mobile-workspace-ink); font-size:30px; line-height:31px; margin:5px 0; }
.caption,.amount { font-size:13px; line-height:17px; color:var(--mobile-workspace-ink); }
.amount { color:var(--mobile-workspace-muted); }
.button.mobile-action,.reset.mobile-action { min-height:48px; padding:0 18px; border-radius:24px; background-color:var(--mobile-workspace-surface); flex-direction:row; align-items:center; justify-content:center; }
.check { margin-left:10px; }
.news { position:relative; padding:20px 16px 14px; }
.badge { position:absolute; top:-10px; right:-6px; }
.copy { margin-top:8px; line-height:22px; }
.range,.line,.wave { flex-direction:row; align-items:center; }
.range { margin:0 12px; justify-content:space-between; }
.wave { margin-right:11px; }
.bar { margin-right:2px; width:2px; border-radius:1px; background-color:var(--mobile-workspace-ink); }
.spark { margin:0 7px; font-weight:600; }
.reset.mobile-action { min-height:44px; margin-top:8px; border:1px solid var(--mobile-workspace-line); }
.state,.muted { color:var(--mobile-workspace-muted); font-size:14px; line-height:21px; }
.state { padding:4px 9px; margin-top:8px; background-color:var(--mobile-workspace-surface); border-radius:20px; }
.drawer { padding:12px 16px; }
.player.mobile-action { min-height:44px; align-self:flex-start; padding:0; }
</style>
