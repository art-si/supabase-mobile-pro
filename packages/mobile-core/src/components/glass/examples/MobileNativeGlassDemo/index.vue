<script setup lang="ts">
import { createGlassPreview, reactExampleContentKey } from '../../../../utils/glass/models/glass-preview'
import { computed, getCurrentInstance, inject, onMounted, ref, watch } from 'vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import { fruitPlate, gridImage } from '../../../../utils/glass/native/native-glass-artwork'
import { exampleGrid, glassCities } from '../../../../utils/glass/web/examples/web-glass-examples'
import MobileGlassSlider from '../../controls/MobileGlassSlider/index.vue'
import MobileGlassCounter from '../../controls/MobileGlassCounter/index.vue'
import MobileCheckbox from '../../../forms/MobileCheckbox/index.vue'
import MobileGlassIcon from '../../actions/MobileGlassIcon/index.vue'
import MobileGlassSwitch from '../../controls/MobileGlassSwitch/index.vue'
import MobileSelect from '../../../forms/MobileSelect/index.vue'
import MobileField from '../../../forms/MobileField/index.vue'
import MobileGlassDateReel from '../../controls/MobileGlassDateReel/index.vue'
import MobileGlassMenu from '../../controls/MobileGlassMenu/index.vue'
import MobileGlassSearch from '../../controls/MobileGlassSearch/index.vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileGlassActionButton from '../../actions/MobileGlassActionButton/index.vue'
import MobileSegmented from '../../../navigation/MobileSegmented/index.vue'
import MobileGlassAccordion from '../../controls/MobileGlassAccordion/index.vue'
import MobileGlassToolbar from '../../actions/MobileGlassToolbar/index.vue'
import MobileGlassButtonGroup from '../../actions/MobileGlassButtonGroup/index.vue'
import MobileGlassMapDemo from '../MobileGlassMapDemo/index.vue'
import MobileSlideConfirm from '../../../actions/MobileSlideConfirm/index.vue'
import MobileGlassCarousel from '../../surfaces/MobileGlassCarousel/index.vue'
import MobileNativeCarouselEdges from './modules/MobileNativeCarouselEdges.vue'
import MobileGlassToast from '../../controls/MobileGlassToast/index.vue'
import MobileConfirmDialog from '../../../overlays/MobileConfirmDialog/index.vue'
import MobileNativeGlassButtons from './modules/MobileNativeGlassButtons.vue'
import MobileNativeGlassArtwork from './modules/MobileNativeGlassArtwork.vue'
import MobileNativeGlassTabBar from './modules/MobileNativeGlassTabBar.vue'
import {
  useGlassExampleState, spans, pillars, palettes, fruit, seeds, library, moreActions, sizes, questions,
  waveOptions, sides, simpleActions, album, actions, reminders, searchLayers, reelButtons, speeds,
} from '../../../../composables/glass/examples/glass-example-state'

const props = defineProps<{ example:string }>()
const example = props.example
const content = inject(reactExampleContentKey, undefined) ?? createGlassPreview()
const {
  city, range, month, deploying, deployed, resetDeployment, deploy, slide, pillar, notice, board, draft, editing,
  played, playing, sending, sent, mailGroups, sendSample, playTransition, zoomLevel, layoutMode, toolMode, faq,
  adding, added, retrying, failed, cart, reject, direction, waveColors, turned, waveCode, playWave,
  chosenPalette, selectPalette, setWaveColor,
  alarm, stopped, stopAlarm, viewOptions, setView, copied, removed, suppress, draftResult, removeSample, confirmRemoval, saveBoard,
  sequence, notify, sender, reply, details, retryLabel, toastKind, showType, receive, checks, sliders, switches,
  reminder, remind, find, opened, openResult, dateISO, timeISO, preset, when, delivery, email, message, subscribed, subscribe,
} = useGlassExampleState(example, content.messages)
const { messages, counter, palette, dialog, tip, transition, validation } = content
const { tips, typeSamples } = messages
const theme = inject(systemInsetsKey,null)
const narrow = computed(() => (parseFloat(theme?.value['--mobile-window-width'] || '') || 375) < 360)
// Match the 440px container breakpoint of glass-dropdown-menu-group.
const nativeMailGroups = computed(() => {
  const vars = theme?.value
  const width = parseFloat(vars?.['--mobile-window-width'] || '0')
  const inset = parseFloat(vars?.['--mobile-workspace-inset'] || '16')
  const available = Math.min(width-2*inset, parseFloat(vars?.['--mobile-workspace-max-width'] || '560')) - 40
  return mailGroups.map(group=>group.map(item=>({
    ...item, compactIcon:available<440 && item.showLabel,
    showLabel:available>=440 && (item.showLabel || item.id==='archive' || item.id==='report')
  })))
})
const dark = computed(()=>theme?.value['--mobile-glass-track']==='#34353b')
const sceneColor = computed(()=>dark.value ? '#121315' : '#f1f1f3')
const fruitPlates = palettes.map(colors => fruitPlate(colors[2]))
const albumRows = [album.slice(0,4),album.slice(4)]
const grid = exampleGrid(example)
const owner = getCurrentInstance()!
const alarmId = 'glass-alarm-' + owner.uid
const wideAlarm = ref(false)
const snoozeHover = ref('none')
// The reference switches to a row at a 32rem container, even inside a sheet.
// Measure that container after layout, not the device's orientation.
if (example === 'glass-slide-to-confirm-mirror') {
  function measureAlarm() {
    const host = uni as unknown as { getElementById?:(id:string)=>{getBoundingClientRect:()=>{width:number}}|null }
    snoozeHover.value = bindGlass('','',false) === 0 ? 'none' : 'kit-snooze--held'
    try {
      const width = host.getElementById?.(alarmId)?.getBoundingClientRect().width
      if (width) wideAlarm.value = width >= 512
    } catch { wideAlarm.value = false }
  }
  onMounted(measureAlarm)
  watch(() => theme?.value['--mobile-window-width'], measureAlarm, {flush:'post'})
}
const gridSource = computed(()=>grid ? gridImage(grid,dark.value) : '')
const subscriptionId = 'example-subscription-' + owner.uid
const wideSubscription = ref(false)
function measureSubscription() {
  const host = uni as unknown as { getElementById?:(id:string)=>{getBoundingClientRect:()=>{width:number}}|null }
  try {
    const width = host.getElementById?.(subscriptionId)?.getBoundingClientRect().width
    wideSubscription.value = !!width && width >= 448
  } catch { wideSubscription.value=false }
}
if (example === 'glass-input-basic') {
  onMounted(measureSubscription)
  watch(()=>theme?.value['--mobile-window-width'],measureSubscription,{flush:'post'})
}
const gridStyle = computed(()=>grid && ({
  width:grid.columns * 40 + 'px', height:grid.rows * 40 + 'px', flexShrink:0,
  transform:'translateY('+(example==='glass-select-basic' ? 14 : example==='glass-input-basic' && !wideSubscription.value ? -28 : example==='glass-accordion-basic' ? 12 : 0)+'px)',
}))
// WebGlassReact uses clamp(8px, 50% - 112px, 36px) for the accordion gutters.
const foldInsets = computed(() => {
  if (example !== 'glass-accordion-basic') return {}
  const width = parseFloat(theme?.value['--mobile-window-width'] || '') || 375
  const side = Math.min(36, Math.max(8, width / 2 - 112))
  return { padding: '24px ' + side + 'px 0px' }
})
const sceneHeight = computed(()=>{
  if (example === 'glass-accordion-basic') return '560px'
  // Match WebGlassReact's 55svh against the drawable area of the page.
  const tokens = theme?.value
  const height = Number.parseFloat(tokens?.['--mobile-window-height'] || '') || 800
  const top = Number.parseFloat(tokens?.['--mobile-safe-top'] || '') || 0
  const bottom = Number.parseFloat(tokens?.['--mobile-safe-bottom'] || '') || 0
  return Math.min(560, Math.max(340, (height - top - bottom) * .55)) + 'px'
})
const layouts = [
  {value:'list', label:'List', icon:'list-ol', glyph:'List', blocks:4},
  {value:'grid', label:'Grid', icon:'grid-1x2', glyph:'LayoutGrid', blocks:6},
  {value:'rows', label:'Rows', icon:'list-nested', glyph:'Rows3', blocks:2},
] as const
const tools = [
  {value:'select', label:'Select', icon:'cursor', glyph:'Cursor01', hint:'Move, align and resize layers'},
  {value:'crop', label:'Crop', icon:'arrows-expand', glyph:'Crop', hint:'Trim frame to 16:9 or 4:5'},
  {value:'text', label:'Type', icon:'journal-text', glyph:'Text', hint:'Add heading or caption text'},
  {value:'layers', label:'Layers', icon:'files', glyph:'Layers01', hint:'Group, mask and reorder'},
] as const
const layout = computed(()=>layouts.find(item=>item.value===layoutMode.value) ?? layouts[1])
const previewRows = computed(()=>layoutMode.value==='grid' ? [3,3] : Array<number>(layout.value.blocks).fill(1))
const tool = computed(()=>tools.find(item=>item.value===toolMode.value) ?? tools[0])
const cutCopyPaste = ['Cut','Copy','Paste'].map(label=>({id:label,label}))
// The field stays put as the validation message rises into the space
// between it and the button. A fresh edit cancels every pending motion.
const animateEmail = ref(false)
const emailOffset = ref(0)
const hintPhase = ref<'in'|'shown'|'out'>('shown')
if (example === 'glass-input-basic') watch(message,(hint,_,cleanup)=>{
  if (!hint) return
  animateEmail.value = bindGlass('','',false) !== 0
  if (!animateEmail.value) return
  hintPhase.value = 'in'
  const timers = [
    setTimeout(()=>{ hintPhase.value='shown' },32),
    setTimeout(()=>{ hintPhase.value='out' },2000),
    ...[-2,2,-2,2,0].map((x,i)=>setTimeout(()=>{emailOffset.value=x},i*40))
  ]
  cleanup(()=>{
    for (const timer of timers) clearTimeout(timer)
    emailOffset.value=0
    hintPhase.value='shown'
  })
})
// Wait until the popup has mounted the native editor. A tap or edit during
// its entrance owns the caret and must not be overwritten by initial focus.
const renameFocus = ref<'touch'|'pending'|'select'|'manual'>('manual')
function beginRename() {
  draft.value = board.value
  // A touch opens the dialog without bringing up the software keyboard.
  renameFocus.value = renameFocus.value === 'touch' ? 'manual' : 'pending'
  editing.value = true
}
function selectBoardName() {
  if (editing.value && renameFocus.value === 'pending' && draft.value === board.value) renameFocus.value = 'select'
}
function touchBoardName() {
  if (renameFocus.value === 'pending') renameFocus.value = 'manual'
}
const colorSlot = ref(-1)
const colorDraft = ref('')
const editingColor = ref(false)
const validColor = computed(()=>/^#[0-9a-f]{6}$/i.test(colorDraft.value))
function editColor(i:number) {
  colorSlot.value = i
  colorDraft.value = waveColors.value[i]
  editingColor.value = true
}
function applyColor() {
  if (!validColor.value) return
  setWaveColor(colorSlot.value, colorDraft.value)
  editingColor.value = false
}
</script>

<template>
  <view class="scene" :class="{'scene--city':example==='glass-select-search'}" :style="[{backgroundColor:sceneColor,minHeight:sceneHeight},foldInsets]">
    <view v-if="grid" class="grid" aria-hidden="true">
      <image :src="gridSource" mode="scaleToFill" :style="gridStyle" />
    </view>
    <MobileNativeGlassButtons v-if="example.startsWith('glass-button-') && !example.startsWith('glass-button-group-')" :example="example" />
    <MobileNativeGlassArtwork v-else-if="example.startsWith('glass-badge-') || example.startsWith('glass-card-')" :example="example" :month="month" />
    <view v-else-if="example==='switch'||example==='switch-colors'" class="kit-switches">
      <MobileGlassSwitch v-for="item in switches" :key="item.label" v-model="item.on" :label="item.label" label-side="right" :description="item.description" :color="item.color" />
    </view>
    <view v-else-if="example==='checkbox'||example==='checkbox-colors'" class="checks" :class="{ 'checks--colors': example==='checkbox-colors' }">
      <MobileCheckbox v-for="item in checks" :key="item.label" v-model="item.on" :shape="item.circle?'circle':'square'"
        :aria-label="item.label" indicator-size="22px" :checked-color="item.color">
        <text class="label check-label">{{item.label}}</text>
      </MobileCheckbox>
    </view>
    <view v-else-if="example==='range-slider'||example==='range-slider-colors'" class="full">
      <view v-for="(item,i) in sliders" :key="item.label" :class="{ 'slider--next': i > 0 }">
        <view class="between slider-heading"><text class="label slider-label">{{item.label}}</text><MobileGlassCounter :value="String(item.value)" follow /></view>
        <view class="row slider-track">
          <MobileGlassIcon v-if="example==='range-slider'" name="time" glyph="BrightnessLow" size="16px" color="#737373" :weight="2" />
          <view class="grow" :class="{ 'grow--plain': example==='range-slider-colors' }"><MobileGlassSlider flush :label="item.label" :color="item.color" v-model="item.value" /></view>
          <MobileGlassIcon v-if="example==='range-slider'" name="stars" glyph="BrightnessHigh" size="16px" color="#737373" :weight="2" />
        </view>
      </view>
    </view>
    <view v-else-if="example==='glass-date-reel-basic'" class="kit-reel">
      <MobileGlassDateReel v-model:date="dateISO" v-model:time="timeISO" :minute-step="5" />
      <view class="wrap reel-presets">
        <MobileAction v-for="(title,i) in reelButtons" :key="title" :glass-material="i===1?'clear':'tinted'"
          :class="['reel-button','preset'+i]" @click="preset(i)"><text class="reel-label" :class="{'reel-label--clear':i===1}">{{title}}</text></MobileAction>
      </view>
      <text class="reel-result" aria-live="polite">{{when}}</text>
    </view>
    <view v-else-if="example==='glass-dialog-inline'" class="album" :style="{backgroundColor:dark?'#171717':'#ffffff'}">
      <view class="album-photos" aria-hidden="true">
        <view class="between album-header"><text class="album-title">{{ palette.title }}</text><text class="album-count">{{ palette.count }}</text></view>
        <view v-for="(row,index) in albumRows" :key="index" class="album-row" :class="{'album-row--last':index===1}">
          <view v-for="(bg,i) in row" :key="bg" class="photo" :style="{backgroundColor:bg,marginLeft:i?'12px':'0px'}" />
        </view>
      </view>
      <MobileAction glass-material="clear" glass-backdrop class="button album-share" :disabled="editing" @click="editing=true">
        <MobileGlassIcon name="link-45deg" glyph="Link02" size="18px"/><text class="button-label beside-icon">{{ copied ? palette.done : palette.open }}</text>
      </MobileAction>
      <view v-show="editing" class="album-layer" :class="{'album-layer--dark':dark}">
        <MobileConfirmDialog native-inline v-model="editing" :title="palette.dialog" :message="palette.hint"
          :confirm-text="palette.confirm" :cancel-text="palette.cancel" :destructive="false" @confirm="copied=true" />
      </view>
    </view>
    <view v-else-if="example==='glass-slide-to-confirm-mirror'" :id="alarmId" class="kit-clock" :class="{ 'kit-clock--wide':wideAlarm }">
      <view class="kit-time" :class="{ 'kit-time--wide':wideAlarm }">
        <view class="row">
          <MobileGlassIcon glyph="AlarmClock" name="clock" size="20px" :color="dark?'#a3a3a3':'#525252'"/>
          <text class="kit-wake kit-wake--light" :style="{color:dark?'#a3a3a3':'#525252'}">Time to</text>
          <text class="kit-wake" :style="{color:dark?'#a3a3a3':'#525252'}">wake up</text>
        </view>
        <text class="kit-digits" :style="{color:dark?'#ffffff':'#171717'}">{{alarm}}</text>
      </view>
      <view class="kit-alarm">
        <MobileAction class="kit-snooze" :native-hover-class="snoozeHover"><text class="kit-snooze-label">Snooze</text></MobileAction>
        <MobileSlideConfirm direct native-mark="stop" track-id="kit-stop" size="xl" mirror :fill="false" label="Slide to stop" idle-label="Slide to stop" ready-label="Slide to stop" success-label="Stopped"
          :disabled="stopped" :busy="false" :done="stopped" @confirm="stopAlarm">
          <template #icon><view class="kit-stop" /></template>
        </MobileSlideConfirm>
      </view>
    </view>
    <view v-else-if="example==='glass-tabs-icons'" class="column">
      <view class="layout" aria-hidden="true">
        <view v-for="(columns,i) in previewRows" :key="i" class="layout-row" :class="{'layout-row--list':layoutMode==='list'}">
          <view v-for="n in columns" :key="n" class="block" :class="{'block--next':n>1,'block--dark':dark}" />
        </view>
      </view>
      <MobileSegmented surface="hybrid" label="Layout" fit native-fit-size="lg" single-row v-model="layoutMode" :options="layouts" />
    </view>
    <view v-else-if="example==='glass-tabs-vertical'" class="row full">
      <MobileSegmented surface="hybrid" label="Tools" vertical native-fit-size="lg" v-model="toolMode" :options="tools" />
      <view class="hint" :class="{'hint--small':narrow,'hint--dark':dark}">
        <text class="hint-title">{{tool.label}}</text><text class="hint-copy">{{tool.hint}}</text>
      </view>
    </view>
    <MobileGlassMapDemo v-else-if="example==='glass-button-group-vertical'" v-model="zoomLevel" />
    <view v-else-if="example==='glass-button-group-split'" class="column">
      <view class="wrap">
        <MobileGlassButtonGroup material="clear" label="Follow" size="lg" class="follow" :items="[{id:'follow',label:'Follow'},{id:'options',icon:'chevron-down',glyph:'ChevronDown',label:'Follow options',separator:true}]" />
        <MobileGlassButtonGroup material="clear" label="Branch" size="lg" class="branch" :items="[{id:'branch',icon:'diagram-3',glyph:'GitBranch',label:'main',static:true},{id:'copy',icon:'files',glyph:'Copy',label:'Copy',showLabel:true,separator:true}]" />
      </view>
      <view class="wrap split-sizes">
        <MobileGlassButtonGroup material="clear" v-for="size in sizes" :key="size" :size="size" :label="size" class="split-group" :items="cutCopyPaste" />
      </view>
    </view>
    <view v-else-if="example==='glass-tabs-basic'" class="distance" :class="{'distance--small':narrow}">
      <MobileGlassCounter :value="counter.values[range]" :unit="counter.unit" large />
      <text class="distance-note">{{ counter.label }} {{ range }}</text>
      <MobileSegmented surface="hybrid" label="Range" fit :native-fit-size="narrow?'sm':'lg'" v-model="range" :options="spans" single-row />
    </view>
    <MobileNativeGlassTabBar v-else-if="example==='glass-tab-bar-basic'" music label="Music library" />
    <view v-else-if="example==='glass-tab-bar-lens'" class="column">
      <MobileNativeGlassTabBar label="Frosted lens" />
      <view class="kit-lens-gap" aria-hidden="true" />
      <MobileNativeGlassTabBar liquid label="Liquid lens" />
    </view>
    <view v-else-if="example==='glass-action-button-basic'" class="deploy">
      <MobileGlassActionButton id="demo-deploy" native-fit native-fill="#0a6cff" native-ink="#ffffff"
        label="Deploy to production" pending-label="Deploying" success-label="Deployed"
        :pending="deploying" :success="deployed" @action="deploy" />
      <MobileAction variant="link" class="deploy-restart" @click="resetDeployment">
        <MobileGlassIcon name="refresh" glyph="RotateCcw" size="14px" :color="dark?'#a1a1a1':'#525252'"/>
        <text class="deploy-label" :style="{color:dark?'#a1a1a1':'#525252'}">Start over</text>
      </MobileAction>
    </view>
    <view v-else-if="example==='glass-action-button-reset'" class="reset-actions">
      <MobileGlassActionButton class="reset-action" native-fit native-fill="#155dfc" native-ink="#ffffff"
        label="Add to cart" pending-label="Adding" success-label="Added" :pending="adding" :success="added" @action="cart">
        <template #icon><MobileGlassIcon name="add" glyph="Plus" size="18px" color="#ffffff" /></template>
      </MobileGlassActionButton>
      <MobileGlassActionButton class="reset-action" native-fit native-fill="#ec003f" native-ink="#ffffff"
        :label="failed?'Not sent, retry':'Send (fails)'" pending-label="Sending" :pending="retrying" @action="reject" />
    </view>
    <template v-else-if="example==='glass-dialog-alert'">
      <MobileAction class="button" glass-material="clear" @click="removeSample">
        <MobileGlassIcon name="trash3" :glyph="removed?'RotateCcw':'Delete02'" size="18px"/><text class="button-label beside-icon">{{removed?'Put them back':'Empty Trash'}}</text>
      </MobileAction>
      <MobileConfirmDialog v-model="editing" title="Empty the trash?" alert :destructive="false" message="Three boards will be deleted for good. You can’t undo this."
        confirm-text="Empty Trash" cancel-text="Cancel" @confirm="confirmRemoval">
        <template #icon><view class="kit-trash"><MobileGlassIcon glyph="Delete02" name="trash3" size="24px"/></view></template>
        <MobileCheckbox style="--mobile-checkbox-min-height:24px;margin:0 8px;font-size:13px;font-weight:500" v-model="suppress" shape="square" indicator-size="18px" checked-color="#3291ff" aria-label="Don’t ask again"><text class="label">Don’t ask again</text></MobileCheckbox>
      </MobileConfirmDialog>
    </template>
    <template v-else-if="example==='glass-dialog-stack'">
      <MobileAction glass-material="clear" class="button" @click="draftResult?draftResult='':editing=true">
        <MobileGlassIcon name="close" :glyph="draftResult?'FileEdit':'Cancel01'" size="18px"/><text class="button-label beside-icon">{{draftResult||'Close Draft'}}</text>
      </MobileAction>
      <MobileConfirmDialog v-model="editing" :title="dialog.prompt" alert message="If you don’t, they will be lost.">
        <template #actions="{close}">
          <view class="kit-stack">
            <MobileAction class="stack-button save" @click="draftResult='Saved and closed'; close('confirm')"><text class="white">Save</text></MobileAction>
            <MobileAction class="stack-button" @click="draftResult='Closed without saving'; close('confirm')"><text class="danger">Don’t Save</text></MobileAction>
            <MobileAction class="stack-button" @click="close('cancel')"><text class="button-label">Cancel</text></MobileAction>
          </view>
        </template>
      </MobileConfirmDialog>
    </template>
    <view v-else-if="example==='glass-menu-sides'" class="kit-sides">
      <view v-for="side in sides" :key="side.side" class="kit-side" :class="'kit-side--'+side.side">
        <MobileGlassMenu compact-rows :trigger-id="'face-'+side.side" mode="menu" :side="side.side" :label="side.label" :items="simpleActions">
          <template #trigger><MobileGlassIcon name="arrow-right" :glyph="side.glyph" size="16px"/></template>
        </MobileGlassMenu>
      </view>
    </view>
    <MobileGlassMenu compact-rows v-else-if="example==='glass-menu-options'" trigger-id="kit-view" mode="menu" label="View" custom-trigger :menu-width="224" :items="viewOptions" @select="setView">
      <template #trigger><MobileGlassIcon name="sliders2" glyph="SlidersHorizontal" size="16px"/><text class="view-label">View</text></template>
    </MobileGlassMenu>
    <MobileGlassMenu compact-rows v-else-if="example==='glass-dropdown-menu-stretch'" trigger-id="kit-actions" mode="dropdown" label="Actions" :items="actions"/>
    <view v-else-if="example==='glass-toast-types'" class="wrap full">
      <MobileAction v-for="(sample,i) in typeSamples" :key="sample[0]" class="toast-button" glass-material="clear" @click="showType(i)"><text class="toast-label">{{sample[0]}}</text></MobileAction>
      <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" :kind="toastKind" :description="details" side="bottom" align="end" :action-label="retryLabel" @action="showType(4)"/>
    </view>
    <view v-else-if="example==='glass-toast-custom'" class="column">
      <MobileAction class="button" glass-material="clear" @click="receive"><MobileGlassIcon name="message" glyph="Mail01" size="18px"/><text class="button-label beside-icon">{{ tip.show }}</text></MobileAction>
      <text class="reply" aria-live="polite">{{reply}}</text>
      <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" side="bottom" :description="tips[sender]?.[1]" :action-label="tip.action" :duration="8000" @action="reply=tip.selected+' '+$event">
        <template #icon="{ text }"><view class="kit-initial" :style="{backgroundColor:tips.find(s=>s[0]===text)?.[3]}"><text class="initial-label">{{tips.find(s=>s[0]===text)?.[2]}}</text></view></template>
      </MobileGlassToast>
    </view>
    <view v-else-if="example==='glass-sweep-options'" class="kit-wave">
      <view class="wave-options">
        <MobileSegmented surface="hybrid" label="Where the wave comes from" fit native-fit-size="sm" single-row v-model="direction" :options="waveOptions" />
        <view class="wrap wave-sets" role="group" aria-label="Colours">
          <MobileAction v-for="(name,i) in ['Kit','Green','Ocean','Sunset','Candy','Mono']" :key="name" class="swatch-label"
            :class="{'swatch-label--dark':dark,'swatch-label--chosen':chosenPalette===i}"
            :aria-pressed="chosenPalette===i" @click="selectPalette(i)">
            <text class="swatch-name" :class="{'swatch-name--chosen':chosenPalette===i}">{{name}}</text>
          </MobileAction>
        </view>
        <view class="wrap">
          <MobileAction v-for="(color,i) in waveColors" :key="i" class="swatch" :aria-label="'Colour '+(i+1)" @click="editColor(i)">
            <view class="swatch-face" :style="{backgroundColor:color}" />
          </MobileAction>
        </view>
      </view>
      <MobileConfirmDialog v-model="editingColor" title="Colour" :destructive="false" cancel-text="Cancel" confirm-text="Save"
        :confirm-disabled="!validColor" @confirm="applyColor">
        <input aria-label="Hex colour" v-model="colorDraft" :maxlength="7" placeholder="#3291ff" class="kit-title" confirm-type="done" @confirm="applyColor" />
      </MobileConfirmDialog>
      <MobileAction id="custom-wave" class="button" glass-material="clear" @click="playWave"><text class="button-label">{{turned?'Play it back':'Play'}}</text></MobileAction>
      <view class="wave-result">
        <text class="wave-page">{{turned?'Page two':'Page one'}}</text>
        <text class="wave-code">sweepPage({ ...sweepFrom(button, '{{direction}}'), colors: {{waveCode}}, work, change })</text>
      </view>
    </view>
    <MobileGlassToolbar v-else-if="example==='glass-button-group-basic'||example==='glass-dropdown-menu-group'" label="Message" class="kit-mail">
      <MobileGlassButtonGroup v-for="group in nativeMailGroups" :key="group[0].id" material="clear" :items="group" size="md" class="mail-group" :label="group[0].label" />
      <MobileGlassMenu compact-rows v-if="example==='glass-dropdown-menu-group'" mode="dropdown" over="center" icon-only label="More" trigger-id="drop-more" :items="moreActions"><template #trigger><MobileGlassIcon name="menu" glyph="Ellipsis" size="16px"/></template></MobileGlassMenu>
      <MobileGlassMenu compact-rows v-else mode="menu" icon-only label="More" align="end" trigger-id="mail-more" :items="moreActions" />
    </MobileGlassToolbar>
    <MobileGlassMenu compact-rows v-else-if="example==='glass-menu-basic'" mode="menu" label="More" trigger-id="library-more" :items="library" />
    <MobileGlassAccordion v-else-if="example==='glass-accordion-tiles'" class="full" style="--mobile-type-action:16px;--mobile-type-body:16px" tiles v-model="faq" :items="questions" />
    <MobileGlassAccordion v-else-if="example==='glass-accordion-basic'" class="full" v-model="pillar" :items="pillars" />
    <view v-else-if="example==='glass-slide-to-confirm-compact'" class="kit-send">
      <MobileSlideConfirm direct native-mark="send" track-id="send-message" size="xl" label="Send" idle-label="Send" ready-label="Send" pending-label="Sending" success-label="Sent"
        :busy="sending" :done="sent" :disabled="sent" @confirm="sendSample" />
    </view>
    <template v-else-if="example==='glass-dialog-basic'">
      <MobileAction class="button" glass-material="clear" @touchstart="renameFocus='touch'"
        @touchcancel="renameFocus='manual'" @keydown="renameFocus='manual'" @click="beginRename">
        <MobileGlassIcon glyph="Pencil" name="pencil" size="18px" /><text class="button-label beside-icon">{{ board }}</text>
      </MobileAction>
      <MobileConfirmDialog v-model="editing" title="Rename Board" :message="dialog.hint"
        cancel-text="Cancel" confirm-text="Save" :destructive="false" :confirm-disabled="!draft.trim()" @confirm="saveBoard" @after-enter="selectBoardName">
        <input aria-label="Board name" v-model="draft" confirm-type="done" :maxlength="-1" @confirm="saveBoard" class="kit-title"
          :selection-start="renameFocus==='select' ? 0 : -1" :selection-end="renameFocus==='select' ? board.length : -1"
          :focus="editing && renameFocus==='select'" @touchstart="touchBoardName" @blur="renameFocus='manual'" />
      </MobileConfirmDialog>
    </template>
    <template v-else-if="example==='glass-toast-basic'">
      <MobileAction class="button" glass-material="clear" @click="notify">
        <MobileGlassIcon glyph="Notification01" name="notice" size="18px" /><text class="button-label beside-icon">Notify</text>
      </MobileAction>
      <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" title="Notifications" align="end" :description="details" :action-label="retryLabel" />
    </template>
    <view v-else-if="example==='glass-sweep-basic'" class="action kit-transition" :class="{played}">
      <text class="kit-step">{{ played ? transition.done : transition.ready }}</text>
      <MobileGlassActionButton id="glass-transition" native-fit :native-fill="played?'#30d158':dark?'#ffffff':'#171717'"
        :native-ink="played?'#0a0a0a':dark?'#171717':'#ffffff'" :label="transition.start" :pending-label="transition.pending" :success-label="transition.done"
        :pending="playing" :success="played" @action="playTransition">
        <template #icon><MobileGlassIcon name="arrow-up" glyph="ArrowUp02" size="18px" :color="dark?'#171717':'#ffffff'" /></template>
      </MobileGlassActionButton>
      <MobileAction v-if="played" class="restart" variant="link" @click="played=false">{{ transition.reset }}</MobileAction>
      <text v-else class="note">{{ transition.hint }}</text>
    </view>
    <MobileGlassCarousel v-else-if="example==='glass-carousel-basic' || example==='glass-carousel-vertical'"
      class="kit-carousel" :class="{'kit-carousel--vertical':example==='glass-carousel-vertical'}" v-model="slide" bend :items="fruit" :interval="3000"
      :vertical="example==='glass-carousel-vertical'" :height="512" :caption-height="44.1" label="Not just a fruit">
      <template #default="{ index, geometry }">
        <view v-if="geometry" class="kit-fruit" :style="{backgroundColor:palettes[index][0],height:geometry.pictureHeight+'px'}">
          <view class="table" :style="{backgroundColor:palettes[index][1]}"/>
          <image class="plate" :src="fruitPlates[index]" mode="scaleToFill" aria-hidden="true" />
          <view class="slice" :style="{height:geometry.pictureWidth*.39+'px'}">
            <view class="green"/><view class="pith"/><view class="red"/>
            <view v-for="(seed,k) in seeds" :key="k" class="seed" :style="{left:seed[0]+'%',top:seed[1]+'%'}"/>
          </view>
        </view>
        <text class="kit-caption" :style="{color:dark?'#fff':'#171717'}">Watermelon</text>
        <text class="kit-sub" :style="{color:dark?'#a3a3a3':'#737373'}">Not just a fruit</text>
      </template>
      <template #edges="{geometry,visible,host,panel,moving,drag}">
        <MobileNativeCarouselEdges v-if="geometry" :geometry="geometry" :visible="visible" :index="slide"
          :host="host" :panel="panel" :moving="moving" :drag="drag"
          :vertical="example==='glass-carousel-vertical'" :paper="sceneColor" :palettes="palettes" :seeds="seeds" />
      </template>
    </MobileGlassCarousel>
    <MobileGlassMenu compact-rows v-else-if="example==='glass-dropdown-menu-basic'" mode="dropdown" over="center" trigger-id="glass-drop" label="Options" :items="actions" />
    <MobileGlassMenu v-else-if="example==='glass-popover-basic'" mode="popover" trigger-id="glass-pop" :label="reminder" :items="reminders" panel-title="Remind me"
      description="We will send one notification, then leave you alone." @select="remind" />
    <MobileGlassSearch v-else-if="example==='glass-search-basic'" class="full" v-model="find" name="glass-find" label="Search" :limit="3"
      :match-descriptions="false" :clearable="false" retain-layer pending-label="" empty-label="No results"
      :placeholder="opened ? 'Opened '+opened+'. Search again' : 'Search'" :layers="searchLayers" @select="openResult" />
    <MobileField v-else-if="example==='glass-select-search'" class="speed" no-bottom-space field="glass-cities" label="City">
      <MobileSelect compact-rows field="glass-cities" label="City" anchored pill :options="glassCities" v-model="city"
        placeholder="Choose a city" search-placeholder="Search cities" empty-label="No city found" :clearable="false" />
    </MobileField>
    <MobileField v-else-if="example==='glass-select-basic'" class="speed" no-bottom-space field="glass-city" label="Delivery">
      <MobileSelect compact-rows field="glass-city" label="Delivery" anchored pill :options="speeds" v-model="delivery"
        placeholder="Choose a speed" :clearable="false" />
    </MobileField>
    <view v-else-if="example==='glass-input-basic'" :id="subscriptionId" class="subscription" :class="{'subscription--wide':wideSubscription}">
      <view class="email" :class="{'email--wide':wideSubscription,'email--moving':animateEmail}" :style="{transform:'translateX('+emailOffset+'px)'}">
        <text class="email-label" aria-hidden="true">Email</text>
        <MobileField field="glass-name" v-model="email" @confirm="subscribe" label="Email" placeholder="you@example.com" :error="message"
          :clearable="false" no-bottom-space required :show-label="false" inputmode="email" autocomplete="email"
          @update:model-value="message='';subscribed=false">
          <template #leading><MobileGlassIcon name="message" glyph="Mail01" size="18px"/></template>
          <template #error="{id,message:hint}">
            <view class="email-error" :class="{'email-error--moving':animateEmail,'email-error--in':hintPhase==='in','email-error--out':hintPhase==='out'}">
              <text :id="id" role="alert" class="email-message" :class="{'email-message--dark':dark}">{{hint}}</text>
            </view>
          </template>
        </MobileField>
      </view>
      <view class="subscribe-wrap" :class="{'subscribe-wrap--wide':wideSubscription,'subscribe-wrap--moving':animateEmail}"
        :style="{transform:message && !wideSubscription?'translateY(44px)':'translateY(0px)'}">
        <MobileAction tone="primary" class="subscribe" :style="{ backgroundColor:dark ? '#0a84ff' : '#007aff' }"
          @click="subscribe"><text class="subscribe-label">{{ subscribed ? validation.valid : validation.check }}</text></MobileAction>
      </view>
    </view>
  </view>
</template>

<style scoped>
.grid { position:absolute; left:0; right:0; top:0; bottom:0; overflow:hidden; align-items:center; justify-content:center; pointer-events:none; }
.scene { position:relative; width:auto; align-items:center; justify-content:center; overflow:hidden; padding:20px; margin:0 -16px; }
.scene--city { justify-content:flex-start; padding-top:60px; }
.full,.column,.kit-wave { width:100%; max-width:384px; }
.column,.kit-wave { align-items:center; }
/* Each native bar already reserves 12px on each side of the 56px gap. */
.kit-lens-gap { height:32px; flex-shrink:0; }
.kit-switches { align-self:center; align-items:stretch; max-width:384px; overflow:visible; }
.checks {
  align-self:center;
  box-sizing:border-box;
  width:100%;
  max-width:196px;
  padding:0 12px;
  overflow:visible;
  --mobile-checkbox-min-height:38px;
  --mobile-checkbox-gap:12px;
}
.checks--colors { max-width:104px; --mobile-checkbox-min-height:42px; }
.between,.row,.wrap { flex-direction:row; align-items:center; justify-content:center; }
.between { justify-content:space-between; }
.wrap { flex-wrap:wrap; }
/* Keep the 52px hit area centred on the 34px web track with an 8px label gap. */
.slider-track { margin:-1px 0 -9px; }
.slider--next { margin-top:31.5px; }
.slider-heading { padding:0 4px; }
.label.check-label,.label.slider-label { font-size:13px; font-weight:500; line-height:19.5px; }
.grow { flex:1; min-width:0; margin:0 16px; }
.grow.grow--plain { margin:0; }
.label { font-size:14px; line-height:1.4; color:var(--mobile-workspace-ink); }
.note { text-align:center; font-size:14px; line-height:20px; min-height:40px; color:var(--mobile-workspace-muted); margin:24px 4px 0; }
.distance { width:100%; max-width:310px; padding-top:12px; --mobile-type-name:14px; --mobile-segmented-touch-height:40px; }
.distance--small { max-width:240px; --mobile-type-name:12px; --mobile-segmented-touch-height:28px; }
.distance-note { text-align:center; margin:8px 0 32px; font-size:14px; font-weight:400; line-height:20px; color:var(--mobile-workspace-muted); }
.button { min-height:48px; border-radius:24px; flex-direction:row; align-items:center; justify-content:center; align-self:center; padding:0 24px; }
.button-label,.white,.danger { font-size:15px; font-weight:600; color:var(--mobile-workspace-ink); }
.view-label { font-size:15px; font-weight:500; margin-left:8px; color:var(--mobile-workspace-ink); }
.beside-icon { margin-left:8px; }
.white { color:#fff; }
.danger { color:var(--mobile-dialog-danger,#ff383c); }
.preset0 { background-color:#ff6900; }
.preset2 { background-color:#9810fa; }
.kit-reel { width:100%; max-width:576px; }
.reel-presets { margin:16px -4px; }
.reel-button.mobile-action { margin:4px; min-height:32px; padding:0 14px; border-radius:16px; justify-content:center; align-items:center; }
.reel-label { font-size:13px; font-weight:600; color:#fff; }
.reel-label--clear { color:var(--mobile-workspace-ink); }
.reel-result { min-height:20px; line-height:20px; font-size:14px; text-align:center; color:var(--mobile-workspace-muted); }
.subscription { width:100%; max-width:448px; margin-top:-28px; }
.subscription--wide { flex-direction:row; align-items:center; }
.email { position:relative; min-width:0; overflow:visible; }
.email--wide { flex:1; }
.email--moving { transition-property:transform; transition-duration:40ms; }
.email-label { margin-left:16px; margin-bottom:8px; font-size:14px; line-height:20px; font-weight:500; color:var(--mobile-workspace-ink); }
.email-error { position:absolute; left:0; right:0; top:100%; margin-top:12px; align-items:center; pointer-events:none; }
.email-error--moving { transition-property:transform,opacity; transition-duration:300ms; }
.email-error--in { opacity:0; transform:translateY(20px) scale(.9); }
.email-error--out { opacity:0; transform:translateY(-20px) scale(1.4); }
.email-message { padding:6px 14px; border-radius:16px; line-height:20px; font-size:14px; background-color:rgba(206,44,60,.12); color:#a12d39; }
.email-message--dark { background-color:rgba(255,92,108,.16); color:#ffa3ac; }
.subscribe-wrap { align-self:center; margin-top:8px; }
.subscribe-wrap--wide { margin-top:28px; margin-left:8px; }
.subscribe-wrap--moving { transition-property:transform; transition-duration:250ms; transition-timing-function:cubic-bezier(.2,.8,.2,1); }
.subscribe.mobile-action { padding:0 24px; border-radius:24px; min-height:48px; }
.subscribe-label { color:#fff; font-size:15px; font-weight:600; }
.album { position:relative; width:100%; max-width:576px; height:416px; overflow:hidden; border-radius:28px; justify-content:flex-end; }
.album-photos { position:absolute; left:20px; top:20px; right:20px; bottom:20px; }
.album-header { height:28px; padding:0 4px; margin-bottom:16px; }
.album-title { font-size:18px; line-height:28px; font-weight:600; color:var(--mobile-workspace-ink); }
.album-count { font-size:14px; line-height:20px; color:var(--mobile-workspace-ink); opacity:.6; }
.album-row { flex-direction:row; flex:1; }
.album-row--last { margin-top:12px; }
.photo { flex:1; border-radius:16px; }
.album-share.mobile-action { margin:0 0 32px; padding:0 20px; }
.album-layer {
  position:absolute; left:0; right:0; top:0; bottom:0; padding:0 16px; justify-content:center;
  --mobile-workspace-accent:#0088ff; --mobile-workspace-on-accent:#fff; --mobile-glass-dialog-action:48px;
  --mobile-confirm-button-radius:24px; --mobile-glass-popup-fill:rgba(255,255,255,.90);
}
.album-layer--dark { --mobile-workspace-accent:#0091ff; --mobile-glass-popup-fill:rgba(51,51,51,.92); }
.kit-clock { width:100%; max-width:672px; align-items:center; }
.kit-clock--wide { flex-direction:row; justify-content:space-between; }
.kit-time { align-items:center; margin-bottom:32px; }
.kit-time--wide { align-items:flex-start; margin:0 32px 0 0; }
.kit-wake { font-size:18px; line-height:28px; margin-left:5px; font-weight:400; }
.kit-wake--light { font-weight:300; margin-left:8px; }
.kit-digits { font-size:72px; line-height:72px; letter-spacing:-1.8px; margin-top:4px; transform:translateY(10px); font-weight:600; }
.kit-alarm { width:100%; max-width:288px; flex-shrink:1; }
.kit-snooze.mobile-action { height:96px; min-height:96px; margin:0 0 12px; width:100%; align-items:center; justify-content:center; border-radius:48px; background-color:#ff6900; transition-property:transform; transition-duration:150ms; }
.kit-snooze--held { transform:scale(.97); }
.kit-snooze-label { color:#fff; font-size:20px; font-weight:600; }
.kit-stop { width:28px; height:28px; background-color:#171717; border-radius:6px; }
.layout { width:100%; max-width:288px; height:120px; margin-bottom:32px; }
.layout-row { flex-direction:row; height:56px; flex-shrink:0; margin-bottom:8px; }
.layout-row--list { height:24px; }
.block { flex:1; border-radius:8px; background-color:rgba(0,0,0,.1); }
.block--next { margin-left:8px; }
.block--dark { background-color:rgba(255,255,255,.1); }
.hint { box-sizing:border-box; width:176px; flex-shrink:1; margin-left:32px; padding:16px; border-radius:16px; background-color:rgba(0,0,0,.04); }
.hint--small { width:150px; margin-left:12px; }
.hint--dark { background-color:rgba(255,255,255,.06); }
.hint-title { font-size:14px; font-weight:600; line-height:20px; color:var(--mobile-workspace-ink); }
.hint-copy { font-size:12px; line-height:19.5px; margin-top:4px; color:var(--mobile-workspace-muted); }
.mail-group { margin-right:8px; }
.follow,.branch,.split-group { margin:8px; }
.split-sizes { margin-top:24px; }
.action { width:100%; max-width:256px; --mobile-workspace-accent:#155dfc; --mobile-workspace-on-accent:#fff; }
.restart { flex-direction:row; justify-content:center; align-items:center; min-height:44px; margin:12px 0 8px; }
.deploy { width:100%; align-items:center; }
.deploy-restart { flex-direction:row; align-items:center; height:44px; margin:12px 0 -12px; }
.deploy-label { margin-left:6px; font-size:14px; line-height:20px; }
.reset-actions { flex-direction:row; flex-wrap:wrap; justify-content:center; align-items:center; align-self:stretch; margin:-10px -16px; }
.reset-action { margin:10px 16px; }
.kit-trash { width:48px; height:48px; margin:0 8px 6px; align-self:center; justify-content:center; align-items:center; border-radius:24px; background-color:rgba(128,128,128,.12); }
.kit-stack { width:100%; }
.stack-button { min-height:48px; margin:4px 0; align-items:center; justify-content:center; border-radius:24px; background-color:rgba(128,128,128,.12); }
.save { background-color:#0088ff; }
.kit-sides { position:relative; width:160px; height:160px; }
.kit-side { position:absolute; width:48px; height:48px; }
.kit-side--top { left:56px; top:0; }
.kit-side--left { left:0; top:56px; }
.kit-side--right { left:112px; top:56px; }
.kit-side--bottom { left:56px; top:112px; }
.toast-button.mobile-action { min-height:40px; border-radius:20px; align-items:center; justify-content:center; padding:0 20px; margin:6px; }
.toast-label { font-size:14px; font-weight:600; color:var(--mobile-workspace-ink); }
.reply { height:20px; margin-top:16px; line-height:20px; font-size:14px; color:var(--mobile-workspace-muted); }
.kit-initial { width:36px; height:36px; border-radius:18px; justify-content:center; align-items:center; }
.initial-label { color:#fff; font-size:12px; font-weight:600; }
.wave-sets { width:212px; margin:10px 0 6px; }
.swatch-label.mobile-action { min-height:28px; padding:0 12px; border-radius:14px; margin:2px; justify-content:center; align-items:center; background-color:rgba(0,0,0,.05); }
.swatch-label.swatch-label--dark { background-color:rgba(255,255,255,.08); }
.swatch-label.swatch-label--chosen { background-color:var(--mobile-workspace-ink); }
.swatch-name { font-size:12px; line-height:16px; font-weight:500; color:var(--mobile-workspace-muted); }
.swatch-name--chosen { color:var(--mobile-workspace-surface); }
.swatch { width:44px; height:44px; align-items:center; justify-content:center; }
.swatch-face { width:36px; height:36px; border-radius:18px; }
/* 27rem reference grid: equal tracks around Play. Grow if labels wrap. */
.wave-options,.wave-result { width:100%; min-height:192px; box-sizing:border-box; align-items:center; }
.wave-options { justify-content:flex-end; padding-bottom:20px; }
.wave-result { padding-top:24px; }
.wave-page { line-height:20px; font-size:14px; font-weight:500; color:var(--mobile-workspace-ink); }
.wave-code { margin:12px 16px 0; text-align:center; font-size:12px; line-height:16px; font-family:monospace; color:var(--mobile-workspace-muted); }
.kit-mail { justify-content:center; flex-wrap:nowrap; }
.kit-send { width:100%; max-width:256px; --mobile-workspace-accent:#3291ff; --mobile-workspace-on-accent:#fff; }
.kit-title { font-size:16px; color:var(--mobile-workspace-ink); background-color:rgba(128,128,128,.12); margin-top:8px; border-radius:24px; padding:0 16px; height:48px; }
.kit-step { text-align:center; font-size:36px; line-height:40px; font-weight:600; letter-spacing:-.9px; color:var(--mobile-workspace-ink); margin-bottom:24px; }
.kit-transition { --mobile-workspace-accent:#171717; }
.played { --mobile-workspace-accent:#30d158; --mobile-workspace-on-accent:#141414; }
.kit-carousel { width:100%; }
.kit-carousel--vertical { max-width:392px; }
.kit-fruit { position:relative; width:100%; flex-shrink:0; overflow:hidden; border-radius:20px; }
.table { position:absolute; bottom:0; left:0; width:100%; height:30%; }
.plate { position:absolute; bottom:19%; left:14%; width:72%; height:10%; }
.slice,.green,.pith,.red { position:absolute; border-bottom-left-radius:200px; border-bottom-right-radius:200px; }
.slice { bottom:24%; left:11%; width:78%; background-color:#1f6b3f; }
.green { left:3%; width:94%; height:94%; background-color:#7db85a; }
.pith { left:5.5%; width:89%; height:89%; background-color:#f7f3e3; }
.red { left:8%; width:84%; height:84%; background-color:#e0383e; }
.seed { position:absolute; width:3%; height:9%; border-radius:6px; background-color:#1b1b1d; }
.kit-caption { font-size:13px; line-height:14.3px; font-weight:500; margin:12px 4px 1px; }
.kit-sub { font-size:12px; line-height:16.8px; font-weight:400; margin:0 4px; }
.speed { width:100%; max-width:256px; }
</style>
