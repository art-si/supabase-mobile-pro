<script setup lang="ts">
import { h, watch, ref, Transition, type FunctionalComponent } from 'vue'
import MobileGlassSlider from '../../controls/MobileGlassSlider/index.vue'
import MobileGlassCounter from '../../controls/MobileGlassCounter/index.vue'
import MobileCheckbox from '../../../forms/MobileCheckbox/index.vue'
import MobileGlassIcon from '../../actions/MobileGlassIcon/index.vue'
import MobileGlassSwitch from '../../controls/MobileGlassSwitch/index.vue'
import MobileGlassCard from '../../surfaces/MobileGlassCard/index.vue'
import MobileSelect from '../../../forms/MobileSelect/index.vue'
import MobileField from '../../../forms/MobileField/index.vue'
import MobileGlassDateReel from '../../controls/MobileGlassDateReel/index.vue'
import MobileGlassMenu from '../../controls/MobileGlassMenu/index.vue'
import MobileGlassSearch from '../../controls/MobileGlassSearch/index.vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileGlassActionButton from '../../actions/MobileGlassActionButton/index.vue'
import MobileGlassBadge from '../../controls/MobileGlassBadge/index.vue'
import MobileSegmented from '../../../navigation/MobileSegmented/index.vue'
import MobileGlassAccordion from '../../controls/MobileGlassAccordion/index.vue'
import MobileGlassToolbar from '../../actions/MobileGlassToolbar/index.vue'
import MobileGlassButtonGroup from '../../actions/MobileGlassButtonGroup/index.vue'
import MobileGlassMapDemo from '../../examples/MobileGlassMapDemo/index.vue'
import MobileSlideConfirm from '../../../actions/MobileSlideConfirm/index.vue'
import MobileGlassCarousel from '../../surfaces/MobileGlassCarousel/index.vue'
import MobileGlassToast from '../../controls/MobileGlassToast/index.vue'
import MobileConfirmDialog from '../../../overlays/MobileConfirmDialog/index.vue'
import {
  useGlassExampleState, spans, pillars, palettes, fruit, seeds, library, moreActions, sizes, questions,
  dockIcons, badges, apps, waveOptions, sides, simpleActions, album, actions, reminders, searchLayers, reelButtons, speeds, pills,
} from '../../../../composables/glass/examples/glass-example-state'
import { createGlassPreview, type GlassPreview } from '../../../../utils/glass/models/glass-preview'
import { exampleGrid, glassCities } from '../../../../utils/glass/web/examples/web-glass-examples'
import { elementOf, nativeFieldOf, type ElementTarget } from '../../../../composables/forms/form-focus'
import GlassTabBar from './modules/WebGlassTabBar.vue'

const demoProps = defineProps<{ example: string; releaseOnly?: boolean; loop?: boolean; content?: GlassPreview }>()
// The host keys each example by id to reset timers, form state and focus.
const example = demoProps.example
const today = new Date()
const weekday = today.toLocaleDateString(undefined, { weekday: 'long' })
const content = demoProps.content ?? createGlassPreview(today)
const { card, counter, ring, bar, palette, dialog, tip, transition, validation } = content
const { tips, typeSamples } = content.messages

const {
  city, range, month, deploying, deployed, resetDeployment, deploy, slide, pillar, notice, board, draft, editing,
  played, playing, sending, sent, mailGroups, sendSample, playTransition, zoomLevel, layoutMode, toolMode, faq,
  adding, added, retrying, failed, cart, reject, direction, waveColors, turned, waveCode, playWave,
  chosenPalette, selectPalette, setWaveColor,
  alarm, stopped, stopAlarm, viewOptions, setView, copied, removed, suppress, draftResult, removeSample, confirmRemoval, saveBoard,
  sequence, notify, sender, reply, details, retryLabel, toastKind, showType, receive, checks, sliders, switches,
  reminder, remind, find, opened, openResult, dateISO, timeISO, preset, delivery, email, message, subscribed, subscribe,
} = useGlassExampleState(example, content.messages)
// The SDK focuses the popup itself on touch. Uni's normalized pointer
// event can drop pointerType, so listen on the actual opener before click.
const dialogByTouch = ref(false)
const dialogTrigger = ref<ElementTarget>()
watch(dialogTrigger, (target, _, cleanup) => {
  const button = elementOf(target)
  if (!button) return
  const pointer = (event: PointerEvent) => { dialogByTouch.value = event.pointerType === 'touch' }
  const keyboard = () => { dialogByTouch.value = false }
  button.addEventListener('pointerdown', pointer, true)
  button.addEventListener('keydown', keyboard, true)
  cleanup(() => {
    button.removeEventListener('pointerdown', pointer, true)
    button.removeEventListener('keydown', keyboard, true)
  })
}, { flush: 'post' })
watch(editing, open => {
  // Tapping a button does not move focus in every browser.
  if (open) elementOf(dialogTrigger.value)?.focus({ preventScroll:true })
}, { flush:'sync' })
function beginRename() {
  draft.value = board.value
  editing.value = true
}
// Submit the browser form like the React example. An IME confirmation is
// not a form submission, even if UniInput would forward it as Enter.
const renameForm = ref<HTMLFormElement>()
const RenameForm = () => h('form', {
  ref:renameForm,
  class:'kit-rename',
  onSubmit(event:SubmitEvent) {
    event.preventDefault()
    if (editing.value) saveBoard()
  },
}, [h('input', {
  type:'text', name:'name', 'aria-label':'Board name', required:true, autocomplete:'off',
  class:'kit-title', value:draft.value,
  onInput(event:Event) { draft.value = (event.target as HTMLInputElement).value },
  onFocus(event:FocusEvent) {
    if (!dialogByTouch.value) (event.target as HTMLInputElement).select()
  },
})])
const emailField = ref<ElementTarget>()
const emailAttempt = ref(0)
const hintShown = ref(false)
function editEmail(value:string) {
  // Uni can emit the last edit after the form has already submitted it.
  if (email.value === value) return
  email.value = value
  subscribed.value = false
  message.value = ''
}
function submitEmail() {
  email.value = nativeFieldOf(emailField.value)?.value ?? email.value
  subscribe()
  if (message.value) emailAttempt.value++
}
// Let the browser distinguish an IME candidate from a form submission.
// UniInput also emits confirm and blurs on every Enter keyup, including IME.
const SubscriptionForm: FunctionalComponent = (_, { slots }) => h('form', {
  onSubmit(event:SubmitEvent) {
    event.preventDefault()
    submitEmail()
  },
  onKeyupCapture(event:KeyboardEvent) {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.stopPropagation()
  },
}, slots.default?.())
// GlassInputError restarts even when the same value fails twice. Replace
// only the visual pill, keeping the input, caret and accessible error intact.
watch(emailAttempt, (_, __, cleanup) => {
  hintShown.value = true
  const hide = window.setTimeout(() => { hintShown.value = false }, 2000)
  const shake = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? undefined :
    elementOf(emailField.value)?.animate?.([0,-2,2,-2,2,0].map(x => ({
      transform:'translateX(' + x + 'px)', easing:'cubic-bezier(.42,0,1,1)',
    })), 200)
  cleanup(() => {
    window.clearTimeout(hide)
    shake?.cancel()
  })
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
// Uni converts input tag selectors to uni-input, even inside :deep().
// Keep the actual colour input and its swatch styles on a shared class.
const WavePicker = ({index}:{index:number}) => h('input',{
  class:'kit-wave-picker', type:'color', value:waveColors.value[index], 'aria-label':'Colour '+(index+1),
  onInput:(event:Event)=>setWaveColor(index,(event.target as HTMLInputElement).value)
})
const when = ref('')
watch([dateISO,timeISO], ([day,clock])=>{
  if (!day || !clock) { when.value = ''; return }
  when.value = new Date(day+'T'+clock).toLocaleString(document.documentElement.lang || undefined,{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'})
})
const cells = exampleGrid(example)?.opacity ?? []
</script>
<template>
    <view class="glass-examples paired" :class="example" data-glass-scene="">
      <view v-if="example.startsWith('switch')" class="colors">
        <MobileGlassSwitch v-for="s in switches" :key="s.label" v-model="s.on" :label="s.label" label-side="right" :description="s.description" :color="s.color" react-activation />
      </view>
      <view v-else-if="example.startsWith('checkbox')" class="checklist">
        <MobileCheckbox v-for="c in checks" :key="c.label" v-model="c.on" react-activation :shape="c.circle?'circle':'square'"
          :aria-label="c.label" indicator-size="22px" :checked-color="c.color" :style="{ '--demo-check': c.color }">
          <text>{{ c.label }}</text>
        </MobileCheckbox>
      </view>
      <view v-else-if="example.startsWith('range-slider')" class="sliders">
        <view v-for="s in sliders" :key="s.label" class="slider-layout" :style="{'--glass-checked':s.color}">
          <view class="range-header"><text>{{ s.label }}</text><MobileGlassCounter :value="String(s.value)" follow /></view>
          <view class="range-line">
            <text v-if="example==='range-slider'" class="kit-moon" aria-hidden="true" />
            <MobileGlassSlider :label="s.label" v-model="s.value" />
            <text v-if="example==='range-slider'" class="kit-sun" aria-hidden="true" />
          </view>
        </view>
      </view>
      <view v-else-if="example==='glass-date-reel-basic'" class="kit-reel">
        <MobileGlassDateReel role="group" aria-label="Send at" v-model:date="dateISO" v-model:time="timeISO" :minute-step="5" />
        <view class="kit-reel__buttons">
          <MobileAction v-for="(title,i) in reelButtons" :key="title" :data-liquid="i===1 ? true : undefined" :tone="i===1?undefined:'primary'" :glass-material="i===1?'clear':'tinted'" :class="['sample-btn','s0','preset'+i]" @click="preset(i)">{{ title }}</MobileAction>
        </view>
        <text class="kit-reel__result" aria-live="polite">{{ when }}</text>
      </view>
      <view v-else-if="example==='glass-card-widgets'" class="kit-widgets" data-glass-scene="">
        <view data-glass-decor="" aria-hidden="true" class="kit-wall"><view/><view/><view/></view>
        <view class="kit-widget-grid" data-glass-card-group="">
          <MobileGlassCard backdrop class="kit-widget">
            <view class="kit-ring" role="img" aria-label="70%"><MobileGlassIcon name="heart" glyph="Flame" size="16px"/></view>
            <view class="kit-cal">{{ ring.value }}<text style="opacity:.5">/{{ ring.max }}</text><view>{{ ring.label }}</view></view>
          </MobileGlassCard>
          <MobileGlassCard backdrop class="kit-widget">
            <view v-for="([name,level,glyph]) in content.gauges" :key="name">
              <view class="kit-device"><MobileGlassIcon :glyph="glyph" name="phone" size="14px"/><text style="flex:1">{{name}}</text><text style="opacity:.6">{{level}}%</text></view>
              <view class="kit-progress"><view :style="{width:level+'%',background:level>20?'#30d158':'#ff375f'}"/></view>
            </view>
          </MobileGlassCard>
          <MobileGlassCard backdrop class="kit-record">
            <view class="kit-vinyl" aria-hidden="true"/><view style="flex:1;min-width:0">
              <view style="opacity:.6;letter-spacing:.025em;text-transform:uppercase">{{ bar.title }}</view>
              <view class="kit-track" style="font-size:17px;margin-top:4px;line-height:1.25;letter-spacing:-.01em">{{ bar.label }}</view>
              <view class="kit-track" style="opacity:.6;font-size:13px;font-weight:500">{{ bar.note }}</view>
              <view class="kit-progress" style="margin-top:12px"><view style="width:38%;background:currentColor"/></view>
              <view class="kit-duration"><text>{{ bar.value }}</text><text>{{ bar.max }}</text></view>
            </view>
          </MobileGlassCard>
        </view>
      </view>
      <view v-else-if="example==='glass-dialog-inline'" class="kit-album" data-glass-scene="">
        <view class="kit-photos" data-glass-decor="" aria-hidden="true"><view>{{ palette.title }} <text>{{ palette.count }}</text></view><view v-for="bg in album" :key="bg" :style="{background:bg}" /></view>
        <MobileAction ref="dialogTrigger" glass-material="clear" class="sample-btn" @click="editing=true"><MobileGlassIcon name="link-45deg" glyph="Link02" size="18px"/>{{ copied ? palette.done : palette.open }}</MobileAction>
        <MobileConfirmDialog inline v-model="editing" :initial-focus="dialogByTouch ? ':scope' : undefined" :title="palette.dialog" :message="palette.hint"
          :confirm-text="palette.confirm" :cancel-text="palette.cancel" :destructive="false" @confirm="copied=true" />
      </view>
      <view v-else-if="example==='glass-slide-to-confirm-mirror'" class="kit-clock">
        <view><view class="kit-wake"><MobileGlassIcon glyph="AlarmClock" name="clock" size="20px"/><view><text class="kit-light">Time to</text> wake up</view></view><view class="kit-time">{{alarm}}</view></view>
        <view data-glass-scene="" class="kit-alarm">
          <view data-glass-decor="" class="kit-orange" aria-hidden="true"/>
          <MobileAction class="kit-snooze">Snooze</MobileAction>
          <MobileSlideConfirm direct track-id="kit-stop" size="xl" mirror :fill="false" label="Slide to stop" idle-label="Slide to stop" ready-label="Slide to stop" success-label="Stopped"
            :disabled="stopped" :busy="false" :done="stopped" @confirm="stopAlarm">
            <template #icon><view class="kit-square" /></template>
          </MobileSlideConfirm>
        </view>
      </view>
      <view v-else-if="example==='glass-button-link'" class="kit-link">
        <view>Start building</view>
        <view>Everything you need is in the docs.</view>
        <a href="https://liquidglass.onemorethink.dev/docs" class="mobile-action sample-btn violet" data-material="tinted">Read the docs<MobileGlassIcon name="arrow-right" glyph="ArrowRight02" size="18px"/></a>
      </view>
      <view v-else-if="example==='glass-button-props'" class="kit-props">
        <view>material</view>
        <view>
          <MobileAction glass-material="clear" class="sample-btn">Clear</MobileAction>
          <MobileAction glass-material="tinted" class="sample-btn Continue">Save</MobileAction>
          <MobileAction glass-material="tinted" class="sample-btn Delete">Delete</MobileAction>
          <MobileAction glass-material="tinted" class="sample-btn Cancel">Share</MobileAction>
        </view>
        <view>tint</view>
        <view>
          <view v-for="value in [0,.25,.5,.75,1]" :key="value" class="kit-tint" data-glass-scene="">
            <view data-glass-decor="" aria-hidden="true"/>
            <MobileAction glass-material="clear" class="sample-btn" :glass-tint="value">{{value}}</MobileAction>
          </view>
        </view>
        <view>size</view>
        <view><MobileAction v-for="(size,i) in ['sm','md','lg','xl']" :key="size" :class="['sample-btn','emerald','s'+i]" glass-material="tinted">{{size}}</MobileAction></view>
        <view>icon</view>
        <view>
          <MobileAction class="sample-btn" glass-material="clear"><MobileGlassIcon name="back" glyph="ArrowLeft02" size="18px"/>Back</MobileAction>
          <MobileAction class="sample-btn violet" glass-material="tinted">Next<MobileGlassIcon name="arrow-right" glyph="ArrowRight02" size="18px"/></MobileAction>
          <MobileAction class="sample-btn square amber" glass-material="tinted" aria-label="Add"><MobileGlassIcon name="add" glyph="Plus" size="18px"/></MobileAction>
        </view>
        <view>pull</view>
        <view>
          <MobileAction glass-material="tinted" class="sample-btn Publish">Hold and drag</MobileAction>
          <MobileAction glass-material="clear" :glass-pull="false" class="sample-btn">Stays put</MobileAction>
        </view>
      </view>
      <view v-else-if="example==='glass-button-scrim'" class="kit-poster" data-glass-scene="">
        <view data-glass-decor="" aria-hidden="true" class="kit-lights"><view/><view/><view/><view/><view/></view>
        <view>TROMSØ · WINTER SEASON</view>
        <view>Chase the northern lights</view>
        <view>
          <MobileAction glass-material="clear" :glass-tint=".35" class="sample-btn">Plan the trip<MobileGlassIcon name="arrow-right" glyph="ArrowRight02" size="18px"/></MobileAction>
          <MobileAction glass-material="clear" :glass-tint=".15" class="sample-btn"><MobileGlassIcon name="play" glyph="Play" size="18px"/>Watch the film</MobileAction>
        </view>
      </view>
      <view v-else-if="example==='glass-button-corners'" class="kit-round" data-glass-scene="">
        <view data-glass-decor="" aria-hidden="true" class="kit-stripes"><view v-for="i in 33" :key="i"/></view>
        <MobileAction glass-material="clear" class="sample-btn s3"><MobileGlassIcon name="add" glyph="Plus" size="20px"/>New project</MobileAction>
        <MobileAction glass-material="tinted" class="sample-btn s3 Publish">Open</MobileAction>
      </view>
      <view v-else-if="example==='glass-button-clear'" class="kit-round" data-glass-scene="">
        <view aria-hidden="true" class="grid" data-glass-decor="">
          <view v-for="(opacity,i) in cells" :key="i" class="cell" :style="{opacity}">
            <view class="cell-x" /><view class="cell-y" />
          </view>
        </view>
        <MobileAction glass-material="clear" :glass-tint="0" class="sample-btn s3"><MobileGlassIcon name="play" glyph="Play" size="20px"/>Play</MobileAction>
      </view>
      <view v-else-if="example==='glass-button-pull'" class="kit-round" data-glass-scene="">
        <view data-glass-decor="" aria-hidden="true" class="kit-ticks"><view v-for="(_,i) in 61" :key="i" :style="{height:(i%10===0?112:i%5===0?80:40)+'px',opacity:Math.min(1,(1-Math.abs(i-30)/30)/.4)}"/></view>
        <MobileAction glass-material="clear" class="sample-btn square" aria-label="Add"><MobileGlassIcon name="add" glyph="Plus" size="18px"/></MobileAction>
        <MobileAction glass-material="clear" class="sample-btn">Hold and drag</MobileAction>
        <MobileAction glass-material="tinted" class="sample-btn square Publish" aria-label="Record"><MobileGlassIcon name="phone" glyph="Mic01" size="18px"/></MobileAction>
      </view>
      <view v-else-if="example==='glass-button-tinted'" class="tinted">
        <view class="tinted-row">
          <MobileAction v-for="label in ['Continue','Publish','Delete','Cancel']" :key="label" tone="primary"
            :class="['sample-btn',label]">{{ label }}</MobileAction>
        </view>
        <view class="tinted-row">
          <MobileAction v-for="(label,i) in ['Small','Medium','Large','Extra large']" :key="label" tone="primary"
            :class="['sample-btn','emerald','s'+i]">{{ label }}</MobileAction>
        </view>
      </view>
      <view v-else-if="example==='glass-tabs-icons'" class="kit-layout">
        <view :class="['kit-layout-preview','layout-'+layoutMode]">
          <view v-for="n in layouts.find(i=>i.value===layoutMode)?.blocks" :key="n"/>
        </view>
        <MobileSegmented surface="hybrid" keyboard-activation="radio" label="Layout" fit single-row v-model="layoutMode" :options="layouts" />
      </view>
      <view v-else-if="example==='glass-tabs-vertical'" class="kit-tools">
        <MobileSegmented surface="hybrid" keyboard-activation="radio" label="Tools" vertical v-model="toolMode" :options="tools" />
        <view class="kit-hint"><view>{{ tools.find(i=>i.value===toolMode)?.label }}</view>
          <view>{{ tools.find(i=>i.value===toolMode)?.hint }}</view>
        </view>
      </view>
      <MobileGlassMapDemo v-else-if="example==='glass-button-group-vertical'" v-model="zoomLevel" />
      <view v-else-if="example==='glass-button-group-split'" class="kit-split">
        <view>
          <MobileGlassButtonGroup material="clear" label="Follow" size="lg" :items="[{id:'follow',label:'Follow'},{id:'options',icon:'chevron-down',glyph:'ChevronDown',label:'Follow options',separator:true}]" />
          <MobileGlassButtonGroup material="clear" label="Branch" size="lg" :items="[{id:'branch',icon:'diagram-3',glyph:'GitBranch',label:'main',static:true},{id:'copy',icon:'files',glyph:'Copy',label:'Copy',showLabel:true,separator:true}]" />
        </view>
        <view><MobileGlassButtonGroup material="clear" v-for="size in sizes" :key="size" :size="size" :label="size" :items="['Cut','Copy','Paste'].map(label=>({id:label,label}))" /></view>
      </view>
      <view v-else-if="example==='glass-tabs-basic'" class="distance">
        <MobileGlassCounter :value="counter.values[range]" :unit="counter.unit" />
        <text class="distance-note">{{ counter.label }} {{ range }}</text>
        <MobileSegmented surface="hybrid" keyboard-activation="radio" label="Range" fit v-model="range" :options="spans" single-row />
      </view>
      <view v-else-if="example==='glass-action-button-basic'" class="deploy">
        <MobileGlassActionButton id="demo-deploy" label="Deploy to production" pending-label="Deploying" success-label="Deployed"
          :pending="deploying" :success="deployed" @action="deploy" />
        <MobileAction variant="link" class="restart" @click="resetDeployment"><MobileGlassIcon name="refresh" glyph="RotateCcw" size="14px"/>Start over</MobileAction>
      </view>
      <view v-else-if="example==='glass-action-button-reset'" class="kit-reset">
        <MobileGlassActionButton label="Add to cart" pending-label="Adding" success-label="Added" :pending="adding" :success="added" @action="cart">
          <template #icon><MobileGlassIcon name="add" glyph="Plus" size="18px" /></template>
        </MobileGlassActionButton>
        <MobileGlassActionButton label="Send (fails)" :error-label="failed?'Not sent, retry':undefined" pending-label="Sending" :pending="retrying" @action="reject" />
      </view>
      <view v-else-if="example==='glass-badge-palette'" class="kit-colors">
        <view v-for="([word,bg,paint,dot],i) in badges" :key="word" class="kit-swatch">
          <MobileGlassBadge flow :label="word" :dot-color="dot" :style="{'--mobile-workspace-accent':paint,'--mobile-workspace-on-accent':i===2?'#171717':i===5?'var(--inverse)':'white'}" />
          <text>{{bg}}</text>
        </view>
      </view>
      <view v-else-if="example==='glass-badge-inline'" class="kit-plans">
        <view v-for="([name,value,note],i) in content.rows" :key="name" class="kit-plan">
          <view class="kit-plan-copy">
            <view class="kit-tier">{{name}}<MobileGlassBadge v-if="i===1" flow :label="content.badges.highlight" dot-color="#c4b5fd" class="kit-popular"/></view>
            <view class="kit-note">{{note}}</view>
          </view><text class="kit-plan-price">{{value}}</text>
        </view>
      </view>
      <view v-else-if="example==='glass-badge-colors'" class="kit-apps">
        <view v-for="([app,bg,word,paint,dot],i) in apps" :key="app">
          <view class="kit-app" data-glass-scene="" :style="{backgroundColor:bg}">
            <MobileGlassBadge flow :label="word" :dot-color="dot" :style="{'--mobile-workspace-accent':paint,'--mobile-workspace-on-accent':i?'#171717':'white'}"/>
          </view>
          {{app}}
        </view>
      </view>
      <view v-else-if="example==='glass-badge-dock'" class="kit-dock" role="navigation" aria-label="Dock">
        <MobileAction v-for="(name,i) in ['Home','Search','Library','Store']" :key="name" :aria-label="name" class="kit-item">
          <MobileGlassIcon name="home" :glyph="dockIcons[i]" size="24px" />
          <MobileGlassBadge v-if="i===3" flow label="New" dot-color="#fff7ed" class="kit-store"/>
        </MobileAction>
      </view>
      <view v-else-if="example==='glass-badge-product'" class="kit-product" data-glass-scene="">
        <view class="kit-cover" aria-hidden="true" data-glass-decor=""><view><view><view/></view></view></view>
        <view class="kit-price">{{ content.badges.title }} <view class="kit-amount"><text>{{ content.badges.before }}</text> {{ content.badges.after }}</view></view>
        <MobileGlassBadge flow :label="content.badges.label" dot-color="#ffd60a" class="kit-sale" />
      </view>
      <view v-else-if="example==='glass-badge-tint'" class="kit-ticket" data-glass-scene="">
        <view class="kit-bands" aria-hidden="true" data-glass-decor="">
          <view v-for="bg in ['#0a84ff','#ff375f','#ffd60a','#30d158']" :key="bg" :style="{background:bg,flex:1}"/>
        </view>
        <view>Colour Fields</view>
        <view style="font-size:15px;line-height:1.5;font-weight:400;opacity:.8;margin-top:4px">{{ content.badges.note }}</view>
        <MobileGlassBadge flow :label="content.badges.tint" dot-color="#ffd60a" :speed=".25" :tint=".35" class="kit-sold" />
      </view>
      <view v-else-if="example==='glass-badge-basic'" class="badge-month">
        <text class="month">{{ month }}</text>
        <text>Sliders, switches and checkboxes, now in liquid glass.</text>
        <MobileGlassBadge flow label="New" class="month-label" />
      </view>
      <template v-else-if="example==='glass-card-basic'">
        <view class="marquee" aria-hidden="true" data-glass-decor="">
          <view v-for="row in [0,3]" :key="row" class="strip">
            <view v-for="n in 24" :key="n" class="pill" :style="{backgroundColor:pills[(n-1+row)%6]}" />
          </view>
        </view>
        <MobileGlassCard live class="weather">
          <view><view class="place">{{ card.title }}<view class="plane" aria-hidden="true" /></view><text class="temp">{{ card.value }}</text></view>
          <view class="forecast"><view class="sky" aria-hidden="true" /><text>{{ card.label }}</text><text style="opacity:.8">{{ card.note }}</text></view>
        </MobileGlassCard>
        <MobileGlassCard live class="agenda">
          <view class="agenda-head">{{ weekday }}<text>{{ today.getDate() }}</text></view>
          <view>
            <view v-for="event in content.legend" :key="event.title" class="agenda-row">
              <view class="agenda-line" :style="{backgroundColor:event.colour}" />
              <view>{{ event.title }}<text>{{ event.note }}</text></view>
            </view>
          </view>
        </MobileGlassCard>
      </template>
      <template v-else>
        <view v-if="cells.length" aria-hidden="true" class="grid" data-glass-decor="">
          <view v-for="(opacity,i) in cells" :key="i" class="cell" :style="{opacity}">
            <view class="cell-x" /><view class="cell-y" />
          </view>
        </view>
        <template v-if="example==='glass-dialog-alert'">
          <MobileAction class="sample-btn" glass-material="clear" @click="removeSample">
            <MobileGlassIcon name="trash3" :glyph="removed?'RotateCcw':'Delete02'" size="18px"/>{{removed?'Put them back':'Empty Trash'}}
          </MobileAction>
          <MobileConfirmDialog v-model="editing" title="Empty the trash?" alert :destructive="false" message="Three boards will be deleted for good. You can’t undo this."
            confirm-text="Empty Trash" cancel-text="Cancel" @confirm="confirmRemoval">
            <template #icon><view class="kit-trash"><MobileGlassIcon glyph="Delete02" name="trash3" size="24px"/></view></template>
            <MobileCheckbox v-model="suppress" class="kit-suppress" react-activation shape="square" indicator-size="18px"
              checked-color="var(--demo-check)" aria-label="Don’t ask again"><text>Don’t ask again</text></MobileCheckbox>
          </MobileConfirmDialog>
        </template>
        <template v-else-if="example==='glass-dialog-stack'">
          <MobileAction glass-material="clear" class="sample-btn" @click="draftResult?draftResult='':editing=true">
            <MobileGlassIcon name="close" :glyph="draftResult?'FileEdit':'Cancel01'" size="18px"/>{{draftResult||'Close Draft'}}
          </MobileAction>
          <MobileConfirmDialog v-model="editing" :title="dialog.prompt" alert message="If you don’t, they will be lost.">
            <template #actions="{close}">
              <view class="kit-stack">
                <MobileAction class="mobile-confirm__cancel" @click="close('cancel')">Cancel</MobileAction>
                <MobileAction class="mobile-confirm__submit--danger" @click="draftResult='Closed without saving'; close('confirm')">Don’t Save</MobileAction>
                <MobileAction class="mobile-confirm__submit--normal" @click="draftResult='Saved and closed'; close('confirm')">Save</MobileAction>
              </view>
            </template>
          </MobileConfirmDialog>
        </template>
        <view v-else-if="example==='glass-menu-sides'" class="kit-sides">
          <MobileGlassMenu compact-rows v-for="side in sides" :key="side.side" :trigger-id="'face-'+side.side" mode="menu" :side="side.side" :label="side.label" :items="simpleActions">
            <template #trigger><MobileGlassIcon name="arrow-right" :glyph="side.glyph" size="16px"/></template>
          </MobileGlassMenu>
        </view>
        <MobileGlassMenu compact-rows v-else-if="example==='glass-menu-options'" trigger-id="kit-view" mode="menu" label="View" custom-trigger :menu-width="224" :items="viewOptions" @select="setView">
          <template #trigger><MobileGlassIcon name="sliders2" glyph="SlidersHorizontal" size="16px"/><text>View</text></template>
        </MobileGlassMenu>
        <MobileGlassMenu compact-rows v-else-if="example==='glass-dropdown-menu-stretch'" trigger-id="kit-actions" mode="dropdown" label="Actions" :items="actions"/>
        <view v-else-if="example==='glass-toast-types'" class="kit-types">
          <MobileAction v-for="([label],i) in typeSamples" :key="label" class="sample-btn s1" glass-material="clear" @click="showType(i)">{{label}}</MobileAction>
          <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" :kind="toastKind" :description="details" side="bottom" align="end" :action-label="retryLabel" @action="showType(4)"/>
        </view>
        <view v-else-if="example==='glass-toast-custom'" class="kit-custom">
          <MobileAction class="sample-btn" glass-material="clear" @click="receive"><MobileGlassIcon name="message" glyph="Mail01" size="18px"/>{{ tip.show }}</MobileAction>
          <view style="min-height:20px;color:#737373">{{reply}}</view>
          <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" side="bottom" :description="tips[sender]?.[1]" :action-label="tip.action" :duration="8000" @action="reply=tip.selected+' '+$event">
            <template #icon="{ text }"><view class="kit-initial" :style="{background:tips.find(s=>s[0]===text)?.[3]}">{{tips.find(s=>s[0]===text)?.[2]}}</view></template>
          </MobileGlassToast>
        </view>
        <view v-else-if="example==='glass-sweep-options'" class="kit-wave">
          <view class="kit-wave-options">
            <MobileSegmented surface="hybrid" keyboard-activation="radio" label="Where the wave comes from" fit single-row v-model="direction" :options="waveOptions" />
            <view class="kit-wave-colors" role="group" aria-label="Colours"><MobileAction v-for="(name,i) in ['Kit','Green','Ocean','Sunset','Candy','Mono']" :key="name"
              :aria-pressed="chosenPalette===i" @click="selectPalette(i)">{{name}}</MobileAction></view>
            <view class="kit-wave-picks"><WavePicker v-for="(_,i) in waveColors" :key="i" :index="i"/></view>
          </view>
          <MobileAction id="custom-wave" class="sample-btn" glass-material="clear" @click="playWave">{{turned?'Play it back':'Play'}}</MobileAction>
          <view class="kit-wave-result">
            <view>{{turned?'Page two':'Page one'}}</view>
            <view class="kit-wave-code">sweepPage({ ...sweepFrom(button, '{{direction}}'), colors: {{waveCode}}, work, change })</view>
          </view>
        </view>
        <MobileGlassToolbar v-else-if="example==='glass-button-group-basic'||example==='glass-dropdown-menu-group'" label="Message" class="kit-mail">
          <MobileGlassButtonGroup v-for="group in mailGroups" :key="group[0].id" material="clear" :items="group" size="md" :label="group[0].label" />
          <MobileGlassMenu compact-rows v-if="example==='glass-dropdown-menu-group'" mode="dropdown" over="center" icon-only label="More" trigger-id="drop-more" :items="moreActions"><template #trigger><MobileGlassIcon name="menu" glyph="Ellipsis" size="16px"/></template></MobileGlassMenu>
          <MobileGlassMenu compact-rows v-else mode="menu" icon-only label="More" align="end" trigger-id="mail-more" :items="moreActions" />
        </MobileGlassToolbar>
        <MobileGlassMenu compact-rows v-else-if="example==='glass-menu-basic'" mode="menu" label="More" trigger-id="library-more" :items="library" />
        <MobileGlassAccordion v-else-if="example==='glass-accordion-tiles'" tiles v-model="faq" :items="questions" />
        <MobileGlassAccordion v-else-if="example==='glass-accordion-basic'" list-label="The five pillars of Islam" v-model="pillar" :items="pillars" />
        <view v-else-if="example==='glass-slide-to-confirm-compact'" class="kit-send">
          <MobileSlideConfirm :direct="!demoProps.releaseOnly" track-id="send-message" size="xl" label="Send" idle-label="Send" ready-label="Send" pending-label="Sending" success-label="Sent"
            :busy="sending" :done="sent" :disabled="sent" @confirm="sendSample" />
        </view>
        <template v-else-if="example==='glass-dialog-basic'">
          <MobileAction ref="dialogTrigger" class="kit-open" data-mobile-popup="grow" @click="beginRename">
            <MobileGlassIcon glyph="Pencil" name="pencil" size="18px" />{{ board }}
          </MobileAction>
          <MobileConfirmDialog v-model="editing" title="Rename Board" :message="dialog.hint"
            cancel-text="Cancel" confirm-text="Save" :destructive="false" keep-open-on-confirm @confirm="renameForm?.requestSubmit()"
            :initial-focus="dialogByTouch ? ':scope' : 'input'">
            <RenameForm />
          </MobileConfirmDialog>
        </template>
        <template v-else-if="example==='glass-toast-basic'">
          <MobileAction class="kit-open" data-mobile-popup="grow" @click="notify">
            <MobileGlassIcon glyph="Notification01" name="notice" size="18px" />Notify
          </MobileAction>
          <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" title="Notifications" align="end" :description="details" :action-label="retryLabel" />
        </template>
        <view v-else-if="example==='glass-sweep-basic'" class="deploy kit-transition" :class="{played}">
          <text class="kit-step">{{ played ? transition.done : transition.ready }}</text>
          <MobileGlassActionButton id="glass-transition" :label="transition.start" :pending-label="transition.pending" :success-label="transition.done" :pending="playing" :success="played" @action="playTransition">
            <template #icon><MobileGlassIcon name="arrow-up" glyph="ArrowUp02" size="18px" style="stroke-width:2" /></template>
          </MobileGlassActionButton>
          <MobileAction v-if="played" class="restart" variant="link" @click="played=false">{{ transition.reset }}</MobileAction>
          <text v-else class="kit-copy">{{ transition.hint }}</text>
        </view>
        <MobileGlassCarousel v-else-if="example.startsWith('glass-carousel-')" v-model="slide" bend :loop="demoProps.loop" :items="fruit" :interval="3000"
          :vertical="example==='glass-carousel-vertical'" :height="example==='glass-carousel-vertical'?512:299" label="Not just a fruit">
          <template #default="{ index }">
            <view class="kit-fruit" :style="{background:palettes[index][0]}">
              <view class="table" :style="{background:palettes[index][1]}"/>
              <view class="plate" :style="{background:palettes[index][2]}"/>
              <view class="slice">
                <view class="green"/><view class="white"/><view class="red"/>
                <view v-for="([x,y],k) in seeds" :key="k" class="seed" :style="{left:x+'%',top:y+'%'}"/>
              </view>
            </view>
            <view class="kit-caption">Watermelon</view><view class="kit-sub">Not just a fruit</view>
          </template>
        </MobileGlassCarousel>
        <MobileGlassMenu compact-rows v-else-if="example==='glass-dropdown-menu-basic'" mode="dropdown" over="center" trigger-id="glass-drop" label="Options" :items="actions" />
        <MobileGlassMenu compact-rows v-else-if="example==='glass-popover-basic'" mode="popover" trigger-id="glass-pop" :label="reminder" :items="reminders" panel-title="Remind me"
          description="We will send one notification, then leave you alone." @select="remind" />
        <MobileGlassSearch v-else-if="example==='glass-search-basic'" v-model="find" name="glass-find" label="Search" :limit="3"
          :match-descriptions="false" :clearable="false" pending-label="" empty-label="No results" retain-layer
          :placeholder="opened ? 'Opened '+opened+'. Search again' : 'Search'" :layers="searchLayers" @select="openResult" />
        <GlassTabBar v-else-if="example==='glass-tab-bar-basic'" music label="Music library" />
        <view v-else-if="example==='glass-tab-bar-lens'" class="kit-lenses">
          <GlassTabBar label="Frosted lens" />
          <GlassTabBar liquid label="Liquid lens" />
        </view>
        <MobileField v-else-if="example==='glass-select-search'" class="speed" field="glass-cities" label="City">
          <MobileSelect compact-rows field="glass-cities" label="City" anchored pill :options="glassCities" v-model="city"
            placeholder="Choose a city" search-placeholder="Search cities" no-matches-label="No city found" :clearable="false" />
        </MobileField>
        <MobileField v-else-if="example==='glass-select-basic'" class="speed" field="glass-city" label="Delivery">
          <MobileSelect compact-rows field="glass-city" label="Delivery" anchored pill :options="speeds" v-model="delivery"
            placeholder="Choose a speed" :clearable="false" />
        </MobileField>
        <SubscriptionForm v-else class="subscription" :class="{ invalid: message && hintShown }">
          <MobileField ref="emailField" field="glass-name" :model-value="email" label="Email" required :show-required-mark="false" :clearable="false"
            inputmode="email" autocomplete="email" placeholder="you@example.com" :error="message" @update:model-value="editEmail">
            <template #leading><MobileGlassIcon name="message" glyph="Mail01" size="18px"/></template>
            <template #error="{ id, message:hint }">
              <Transition name="email-hint" appear>
                <text v-if="hintShown" :key="emailAttempt" class="mobile-field__error" aria-hidden="true">{{ hint }}</text>
              </Transition>
              <text :id="id" role="alert" class="email-announcement">{{ hint }}</text>
            </template>
          </MobileField>
          <MobileAction tone="primary" class="subscribe" @click="submitEmail">{{ subscribed ? validation.valid : validation.check }}</MobileAction>
        </SubscriptionForm>
      </template>
    </view>
</template>
<style scoped>
.paired { display:flex;position:relative;isolation:isolate;align-items:center;justify-content:center;min-height:560px;box-sizing:border-box;padding:20px;width:100%;overflow:hidden;background:#f1f1f3;color:#171717;font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue","Noto Sans",Arial,sans-serif; }
.checklist,.sliders { display:flex;flex-direction:column;font-size:13px;line-height:20px;font-weight:500; }
.checklist :deep(.mobile-checkbox) { justify-content:flex-start;--mobile-checkbox-gap:12px;--mobile-checkbox-min-height:38px;font:inherit;color:inherit; }
.checkbox-colors .checklist :deep(.mobile-checkbox) { --mobile-checkbox-min-height:42px; }
/* Keep the reference checkbox colours through the workbench dark contrast preset. */
.paired.glass-dialog-alert :deep(.kit-suppress[aria-checked] .mobile-checkbox__indicator),
.paired .checklist :deep(.mobile-checkbox[aria-checked] .mobile-checkbox__indicator) {
  --glass-checked: var(--demo-check) !important;
}
.paired.glass-dialog-alert :deep(.kit-suppress[aria-checked="true"] .mobile-checkbox__circle),
.paired .checklist :deep(.mobile-checkbox[aria-checked="true"] .mobile-checkbox__circle) {
  background-color: var(--demo-check) !important;
}
.sliders { width:100%;max-width:384px;gap:32px; }
.range-header,.range-line { display:flex;align-items:center;gap:16px;justify-content:space-between; }
.range-header { line-height:19.5px;padding:0 4px;margin-bottom:8px; }
.range-header :deep(.glass-counter__drums),.range-header :deep(.glass-counter__digit) { font-size:13px;font-weight:500;line-height:19.5px;color:#737373; }
/* Icon.tsx, bilalgursen/liquid-glass. MIT, see mobile-core/src/vendor/liquid-glass/LICENSE. */
.kit-moon,.kit-sun { width:16px;height:16px;flex:none;background-color:currentColor; }
.kit-moon { mask:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M20.5%2014.2A8.5%208.5%200%200%201%209.8%203.5a8.5%208.5%200%201%200%2010.7%2010.7Z%22%2F%3E%3C%2Fsvg%3E") center/contain no-repeat; }
.kit-sun { mask:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22black%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%2212%22%20r%3D%224%22%2F%3E%3Cpath%20d%3D%22M12%202.5v2M12%2019.5v2M4.6%204.6l1.4%201.4M18%2018l1.4%201.4M2.5%2012h2M19.5%2012h2M4.6%2019.4%206%2018M18%206l1.4-1.4%22%2F%3E%3C%2Fsvg%3E") center/contain no-repeat; }
.range-line { color:#737373;font-size:16px;line-height:16px; }
.range-line :deep(.glass-range) { flex:1;margin:0;min-height:33.5px; }
.colors { display:flex;flex-direction:column; }
.colors :deep(.glass-setting__copy) { position:relative;z-index:3; }
.colors, .paired :deep(.glass-menu__trigger) { --mobile-workspace-ink:var(--plate); }
/* Dropdown uses the reference text-sm line box even at the demo's 15px size. */
.paired :deep(.glass-menu__trigger[data-dropdown] .glass-menu__title) { line-height:calc(1.25 / .875); }
.colors :deep(.glass-setting__description) {color:#737373;}
.tinted,.deploy,.distance,.badge-month { display:flex;flex-direction:column;align-items:center; }
.tinted { gap:40px; }
.kit-reel { display:flex;flex-direction:column;gap:20px;align-items:center;width:100%; }
.kit-reel__buttons { display:flex;flex-wrap:wrap;gap:8px;justify-content:center; }
.glass-toast-types .grid,.glass-toast-custom .grid,.glass-dialog-alert .grid,.glass-dialog-stack .grid,.glass-dropdown-menu-group .grid,.glass-menu-options .grid,.glass-sweep-options .grid,.glass-button-group-basic .grid,.glass-menu-basic .grid,.glass-dialog-basic .grid,.glass-toast-basic .grid,.glass-sweep-basic .grid,.glass-accordion-basic .grid { top:50%; }
.glass-slide-to-confirm-compact .grid,.glass-carousel-basic .grid { display:none; }
.glass-dropdown-menu-group,.glass-button-group-basic,.glass-card-basic,.glass-input-basic { container-type:inline-size; }
.kit-mail { flex-shrink:0; }
@container (min-width:440px) {
  .glass-button-group-basic .kit-mail :deep(.glass-buttons:nth-child(2)) { --glass-open:1; }
}
@container (width < 440px) {
  .glass-dropdown-menu-group .kit-mail :deep(.glass-buttons__text) { display:none; }
  /* Only the controls whose labels collapse become squares. Back keeps its normal inset. */
  .glass-dropdown-menu-group .kit-mail :deep(.glass-buttons--md .glass-buttons__item.mobile-action:not(.glass-buttons__item--icon)) {
    width:32px; padding:0;
  }
}
.kit-mail :deep(.glass-buttons__item.mobile-action) { position:relative; }
.kit-mail :deep(.glass-buttons__item.mobile-action::after),.kit-mail :deep(.glass-menu__trigger.mobile-action::after) {
  content:""; position:absolute; inset:-6px 0; border:0;
}
.kit-send { width:256px;--slide-bleed:clamp(0px,50vw - 128px,64px);--mobile-workspace-accent:#3291ff;--mobile-workspace-on-accent:white; }
.kit-open.mobile-action { position:relative;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 24px;min-height:48px;border-radius:999px;font-size:15px;font-weight:600; }
.kit-rename { display:flex;min-width:0; }
.kit-rename :deep(.kit-title) {
  appearance:none;box-sizing:border-box;min-width:0;width:100%;margin:0;
  border:0;outline:none;border-radius:999px;height:48px;color:inherit;
  background:color-mix(in srgb,currentColor 8%,transparent);padding:0 20px;
  font:inherit;font-weight:400;font-size:15px;
}
.kit-rename :deep(.kit-title:focus-visible) { outline:2px solid #3291ff;outline-offset:2px; }
.glass-dialog-basic :deep(.mobile-confirm__body) { width:calc(100% + 8px);margin:0 -4px -4px; }
.glass-dialog-basic :deep(.mobile-confirm__copy) { padding:0 4px 4px; }
.kit-transition { --mobile-workspace-accent:#171717; font-weight:400; }
.kit-transition.played { --mobile-workspace-accent:#30d158;--mobile-workspace-on-accent:#141414; }
.paired { --plate:#171717;--inverse:white;--paper:white;--note:#525252;--mobile-action-focus-color:#3291ff; }
.mobile-appearance-dark .paired { --plate:white;--inverse:#171717;--paper:#262626;--note:#a1a1a1; }
.kit-reset,.kit-apps,.kit-dock,.kit-tier,.kit-plan,.kit-swatch { display:flex;align-items:center;justify-content:center; }
.kit-reset { flex-wrap:wrap;gap:20px 32px;--mobile-workspace-on-accent:white;--mobile-type-body:15px; }
.kit-reset :deep(.glass-action) { --mobile-workspace-accent:#155dfc; width:max-content;max-width:100%;color:white; }
.kit-reset :deep(.glass-action:last-child) { --mobile-workspace-accent:#ec003f; }
.kit-colors,.kit-plans { display:grid;gap:8px;width:100%;max-width:448px; }
.kit-colors { grid-template-columns:repeat(3,minmax(0,1fr)); }
.kit-colors .kit-swatch { justify-content:flex-start; position:relative;flex-direction:column;gap:16px;border-radius:24px;padding:28px 16px;background:var(--paper);color:var(--note);font:12px/16px ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace; }
.kit-swatch :deep(.glass-badge) { align-self:center;font-family:"Segoe UI",sans-serif; }
.kit-plan { position:relative;gap:16px;border-radius:16px;background:var(--paper);padding:16px 20px;font-weight:600; }
.kit-plan-copy { flex:1;min-width:0; }
.kit-plan-price { font-size:20px;line-height:28px;letter-spacing:-.025em;font-variant-numeric:tabular-nums; }
.kit-tier { justify-content:flex-start;gap:10px;font-size:17px;letter-spacing:-.025em; }
.kit-tier .kit-popular { align-self:center;width:72px;--mobile-workspace-accent:#7f22fe;--mobile-workspace-on-accent:white; }
.mobile-appearance-dark .kit-note { color:#a1a1a1; }
.kit-note { margin-top:2px;font-size:14px;font-weight:400;line-height:20px;color:#737373; }
.kit-apps { flex-wrap:wrap;gap:40px;text-align:center;line-height:20px; }
.kit-app { position:relative;width:112px;height:112px;margin-bottom:12px;border-radius:30px; }
.kit-app :deep(.glass-badge) { position:absolute;top:-8px;right:-12px; }
.kit-dock { padding:8px;gap:6px;border-radius:100px;background:var(--paper); }
.kit-item.mobile-action { position:relative;height:56px;width:56px;display:flex;align-items:center;justify-content:center;overflow:visible;padding:0;color:#737373;border-radius:50%; }
.mobile-appearance-dark .kit-item.mobile-action:not(:first-child) { color:#a1a1a1; }
.kit-item.mobile-action:first-child { background:var(--plate);color:var(--inverse); }
.kit-dock .kit-store { position:absolute;top:-12px;left:32px;--mobile-workspace-accent:#ff6900;--mobile-workspace-on-accent:white; }
/* The full-width Workspace clips the trailing edge of a 258px dock
   plus the 32px badge overhang below 322px. Keep the four targets fixed. */
.example-browser__scene .kit-dock .kit-store { left:clamp(16px,calc(50vw - 129px),32px); }
@media (max-width:319px) { .paired .kit-dock .kit-store { left:16px; } }
.kit-product { position:relative;width:min(100%,320px); }
.kit-cover,.kit-cover :deep(uni-view) { display:grid;place-items:center;border-radius:50%; }
.kit-cover { aspect-ratio:4/3;border-radius:28px;background:#ffd60a; }
.kit-cover>uni-view { background:#171717;width:160px;height:160px; }
.kit-cover>uni-view>uni-view { background:#ff375f;width:56px;height:56px; }
.kit-cover>uni-view>uni-view>uni-view { background:#ffd60a;width:8px;height:8px; }
.kit-price { display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-top:16px;padding:0 4px;font-size:17px;letter-spacing:-.025em;font-weight:600; }
.kit-amount { font-size:15px;letter-spacing:normal;font-variant-numeric:tabular-nums; }
.kit-amount>uni-text { text-decoration:line-through;font-weight:400;color:var(--note); }
.kit-product .kit-sale { position:absolute;top:-10px;right:-10px;--mobile-workspace-accent:#ec003f;--mobile-workspace-on-accent:white; }
.kit-ticket { position:relative;isolation:isolate;overflow:hidden;box-sizing:border-box;width:100%;max-width:384px;border-radius:32px;padding:144px 28px 28px;color:white;font-size:24px;line-height:32px;font-weight:600; }
.kit-ticket>uni-view:nth-child(2) { letter-spacing:-.025em; }
.kit-bands { position:absolute;inset:0;display:flex;z-index:-1; }
.kit-ticket .kit-sold { position:absolute;top:20px;left:20px;width:96px;--mobile-workspace-accent:black;--mobile-workspace-on-accent:white; }
.glass-carousel-basic { padding:0 20px; }
.glass-carousel-vertical :deep(.glass-carousel) { margin:0; width:100%; max-width:392px; }
.glass-carousel-vertical .kit-fruit { aspect-ratio:auto; height:calc(100% - 44px); }
.kit-tools,.kit-layout { display:flex; align-items:center; gap:32px; max-width:100%; --mobile-type-name:14px; --mobile-workspace-muted:#737373; }
.paired.glass-tabs-icons { padding-inline:16px; }
.kit-layout { flex-direction:column; width:min(288px,100%); }
.kit-layout-preview { width:min(288px,100%); height:120px; display:grid; gap:8px; }
.kit-layout-preview.layout-grid { position:static; grid-template-columns:repeat(3,1fr); background:none; opacity:1; mask:none; }
.kit-layout-preview>* { background:rgb(0 0 0/.1); border-radius:8px; }
.kit-hint { box-sizing:border-box; width:176px; padding:16px; border-radius:16px; background:rgb(0 0 0/.04); font-weight:600; line-height:20px; }
.kit-hint>*+* { color:#737373; margin-top:4px; font-size:12px; font-weight:400; line-height:1.625; }
.kit-split { display:grid; gap:40px; }
.kit-split>uni-view { display:flex; gap:16px; align-items:center; justify-content:center; flex-wrap:wrap; }
.mobile-appearance-dark .kit-tools, .mobile-appearance-dark .kit-layout { --mobile-workspace-muted:#a1a1a1; }
.mobile-appearance-dark .kit-hint { background:#ffffff0f; }
.mobile-appearance-dark .kit-hint>*+* { color:#a1a1a1; }
.mobile-appearance-dark .kit-layout-preview>* { background:#ffffff1a; }

.kit-tools { flex:none;max-width:calc(100% + 40px); }
@media(max-width:311px){ .kit-tools{gap:12px} .kit-hint{width:150px} }
.glass-accordion-basic .grid { grid-template-columns:repeat(15,40px);top:calc(50% + 12px); }
.glass-accordion-tiles { --mobile-type-action:16px;--mobile-type-body:16px;--mobile-workspace-ink:var(--plate); }
.glass-accordion-tiles :deep(.glass-fold--tiles) { max-width:448px; }
.glass-accordion-tiles .grid,.glass-menu-sides .grid,.glass-dropdown-menu-stretch .grid { top:50%; }
/* Reference demo uses a 34rem host. The control keeps its position while
   the list changes height. App containers choose their own available height. */
/* The reference adds 16px inside the 20px stage on both sides. */
/* Percentage padding is resolved against the parent, before the embedded
   gallery extends the scene over both page gutters. */
.glass-accordion-basic { padding:24px clamp(8px,50% + var(--scene-outset,0px) - 112px,36px) 0; height:560px; font-weight:400; }
/* The stage already supplies the 16px padding inside the 576px accordion. */
.glass-accordion-basic :deep(.glass-fold) { height:544px;max-width:544px; }
.glass-accordion-basic :deep(.glass-fold__head.mobile-action) { max-width:calc(100cqw - 52px); }
.glass-accordion-basic :deep(.glass-fold__close) { top:16px; }
.kit-widgets { position:relative;isolation:isolate;overflow:hidden;width:100%;max-width:672px;border-radius:24px;display:flex;justify-content:center;padding:40px 12px;box-sizing:border-box; }
.kit-wall { position:absolute;inset:0;z-index:-1;background:linear-gradient(155deg,#0a84ff 0 24%,#5e5ce6 24% 46%,#bf5af2 46% 66%,#ff375f 66% 84%,#ff9f0a 84%); }
.kit-wall>* { position:absolute;border-radius:50%; }
.kit-wall>*:first-child { top:-40px;left:8%;width:160px;height:160px;background:#ffd60a; }
.kit-wall>*:nth-child(2) { top:38%;right:6%;width:224px;height:224px;background:#30d158; }
.kit-wall>*:last-child { bottom:-64px;left:22%;width:192px;height:192px;background:white; }
.kit-widget-grid { position:relative;display:grid;width:min(100%,316px);grid-template-columns:1fr 1fr;gap:12px;font-size:11px;font-weight:600; }
.kit-widget-grid .kit-widget { box-sizing:border-box;aspect-ratio:1;padding:12px;justify-content:space-between; }
.kit-ring :deep(svg) { fill:currentColor; }
.kit-ring { display:grid;place-items:center;position:relative;width:48px;height:48px;color:#ff375f; }
.kit-ring:before { content:'';position:absolute;inset:0;border-radius:50%;background:conic-gradient(#ff375f 70%,#ff375f38 0);mask:radial-gradient(farthest-side,transparent calc(100% - 9px),#000 calc(100% - 8px)); }
.kit-cal { font-size:20px;line-height:1;letter-spacing:-.03em; }
.kit-cal,.kit-device>uni-text:last-child,.kit-duration { font-variant-numeric:tabular-nums; }
.kit-duration { display:flex;justify-content:space-between;opacity:.6;margin-top:6px;font-weight:500; }
.kit-cal>uni-view { margin-top:4px;color:#ff375f;font-size:10px;letter-spacing:.025em;line-height:1.5;text-transform:uppercase;white-space:nowrap; }
.kit-device { display:flex;align-items:center;gap:4px;line-height:1; }
.kit-progress { background:color-mix(in srgb,currentColor 15%,transparent);height:4px;border-radius:8px;margin-top:6px; }
.kit-progress>* { height:100%;border-radius:8px; }
.kit-widget-grid .kit-record { line-height:1.5; grid-column:span 2;display:flex;flex-direction:row;align-items:center;gap:14px;padding:14px; }
.kit-vinyl { flex-shrink:0;width:72px;height:72px;border-radius:16px;background:radial-gradient(circle at 30% 30%,#ffd60a 0 22%,transparent 23%),linear-gradient(135deg,#ff375f,#5e5ce6); }
.kit-track { overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
.kit-clock,.kit-custom { display:flex;flex-direction:column;align-items:center;width:100%;gap:12px;text-align:center; }
.glass-slide-to-confirm-mirror.paired { container-type:inline-size; }
.kit-clock { gap:32px; max-width:672px; }
@container (min-width:512px) {
  .kit-clock { flex-direction:row;justify-content:space-between;text-align:left; }
  .kit-clock .kit-wake { justify-content:flex-start; }
}
.kit-custom { gap:16px; }
.kit-light { font-weight:300; }
.kit-wake { font-weight:400;display:flex;gap:8px;align-items:center;justify-content:center;color:var(--note);font-size:18px;line-height:28px; }
.kit-time { font-size:72px;line-height:1;font-weight:600;letter-spacing:-.025em;margin-top:4px;font-variant-numeric:tabular-nums; }
.kit-alarm { position:relative;width:min(100%,288px);--mobile-workspace-accent:var(--plate); }
.kit-alarm .kit-snooze,.kit-orange { width:100%;height:96px;border-radius:48px; }
.kit-alarm .kit-snooze { margin-bottom:12px;font-size:20px;font-weight:600;display:flex;align-items:center;justify-content:center;color:white;background:transparent; }
.kit-orange { position:absolute;inset:0;background:#ff6900;pointer-events:none; }
.paired .kit-alarm .kit-snooze.mobile-action:is(:active,.mobile-action--pressed):not(:disabled) { opacity:1; }
.kit-alarm .kit-snooze:focus-visible { outline:2px solid #ff6900;outline-offset:2px; }
@media (prefers-reduced-motion:no-preference) {
  /* Keep the label in step with the orange mirror source over the page's action transitions. */
  .paired .kit-clock .kit-alarm .kit-snooze.mobile-action,.kit-orange { transition:transform 150ms cubic-bezier(.4,0,.2,1); }
  .kit-alarm .kit-snooze:active,.kit-alarm:has(.kit-snooze:active) .kit-orange { transform:scale(.97); }
}
@media (prefers-reduced-motion:reduce) {
  /* The slider writes its still frame in one pass. Even a .01ms transition defers visibility. */
  .paired :deep(.slide-lens [data-glass-slide]) { transition-property:none; }
}
.kit-square { width:28px;height:28px;border-radius:6px;background:currentColor; }
.kit-album { transform:translateZ(0);overflow:clip;position:relative;isolation:isolate;display:flex;align-items:flex-end;justify-content:center;height:416px;box-sizing:border-box;width:100%;max-width:576px;border-radius:28px;background:var(--paper);padding-bottom:32px; }
.kit-photos { position:absolute;inset:20px;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:auto 1fr 1fr;gap:12px;z-index:-1; }
.kit-album :deep(.mobile-confirm.mobile-confirm--glass) { width:calc(100cqw - 32px);max-width:448px;background:rgb(255 255 255 / 60%) !important;backdrop-filter:blur(8px) saturate(210%) brightness(1.38) !important; }
.kit-album { container-type:inline-size; }
.mobile-appearance-dark .kit-album { background:#171717; }
.mobile-appearance-dark .kit-album :deep(.mobile-confirm.mobile-confirm--glass) { background:rgb(51 51 51 / 70%) !important;backdrop-filter:blur(8px) saturate(160%) brightness(1.38) !important; }
.kit-photos>* { border-radius:16px; }
.kit-photos>*:first-child { grid-column:span 4;display:flex;align-items:baseline;justify-content:space-between;padding:0 4px 4px;font-size:18px;line-height:28px;letter-spacing:-.025em;font-weight:600; }
.kit-photos uni-text { font-size:14px;line-height:20px;letter-spacing:normal;font-weight:400;opacity:.6; }
.kit-stack { width:100%;display:flex;flex-direction:column-reverse;gap:10px; }
.kit-stack .mobile-action { width:100%; display:flex; align-items:center; justify-content:center; }
.kit-trash { margin:0 8px 6px;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,currentColor 8%,transparent); }
/* The 44px target uses 12px of each neighbouring gap around the 20px label. */
.kit-suppress.mobile-checkbox {
  --demo-check:#3291ff; --mobile-checkbox-gap:8px; --mobile-checkbox-min-height:44px;
  margin:0 8px; color:var(--plate); font-size:13px; line-height:20px; font-weight:500;
}
.paired.glass-dialog-alert :deep(.mobile-confirm--glass .mobile-confirm__copy) { gap:4px; }
.paired.glass-dialog-alert :deep(.mobile-confirm--glass .mobile-confirm__actions) { margin-top:8px; }
/* Upstream uses a 16px root, Uni H5 scales rem with the viewport. */
.glass-menu-sides { min-height:584px; }
.kit-sides { display:grid;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(3,48px);gap:8px; }
.kit-sides>*:first-child { grid-area:1/2; }
.kit-sides>*:nth-child(2) { grid-area:2/1; }
.kit-sides>*:nth-child(3) { grid-area:2/3; }
.kit-sides>*:last-child { grid-area:3/2; }
.glass-menu-options :deep(.glass-menu__trigger.mobile-action) { font-weight:500;font-size:15px; }
.kit-types,.kit-wave-colors,.kit-wave-picks { display:flex;flex-wrap:wrap;gap:12px;justify-content:center; }
.kit-types { max-width:384px; }
.kit-initial { flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;font-size:12px;font-weight:600;color:white; }
.kit-wave-options,.kit-wave-result { display:flex;flex-direction:column;align-items:center;gap:12px; }
.kit-wave-options { justify-content:flex-end;padding-bottom:24px;min-width:max-content; }
.kit-wave-options :deep(.mobile-segmented.mobile-segmented--fit) { max-width:none; }
.kit-wave-result { min-width:0;box-sizing:border-box;max-width:100%;padding:24px 16px 0;text-align:center; }
.kit-wave-colors { width:208px;gap:4px; }
.kit-wave-colors .mobile-action {
  position: static;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 12px;
  border-radius: 16px;
  font-family: inherit;
  font-weight: 500;
  font-size: 12px;
  line-height: 16px;
  color: var(--note);
  background: rgb(0 0 0 / 5%);
  transition: color .15s, background-color .15s;
}
@media (hover:hover) {
  .kit-wave-colors .mobile-action:hover { color: var(--plate); }
}
@media (prefers-reduced-motion:reduce) {
  .kit-wave-colors .mobile-action { transition: none; }
}
.kit-wave-colors .mobile-action[aria-pressed=true] { background:var(--plate);color:var(--inverse); }
.kit-wave :deep(.mobile-segmented.mobile-segmented--fit .mobile-segmented__option) {
  padding:0 12px !important;font-size:12px !important;line-height:16px !important;min-height:28px !important;min-width:0;white-space:nowrap;font-weight:600 !important;
}
.kit-wave :deep(.mobile-segmented__label) { white-space:nowrap; }
.kit-wave-picks { gap:8px; }
.kit-wave-picks :deep(.kit-wave-picker) { appearance:none;box-sizing:border-box;width:36px;height:36px;border-radius:50%;padding:0;margin:0;border:0;background:transparent;cursor:pointer; }
.kit-wave-picks :deep(.kit-wave-picker:focus-visible) { outline:2px solid var(--plate);outline-offset:2px; }
.kit-wave-picks :deep(.kit-wave-picker::-webkit-color-swatch-wrapper) { padding:0; }
.kit-wave-picks :deep(.kit-wave-picker::-webkit-color-swatch) { border:0;border-radius:50%; }
.kit-wave-picks :deep(.kit-wave-picker::-moz-color-swatch) { border:0;border-radius:50%; }
/* The play button stays centered when changing the direction or wrapping code. */
.kit-wave {
  display:grid;grid-template-rows:1fr auto 1fr;justify-items:center;
  width:100%;min-width:0;max-width:576px;height:432px;
  line-height:20px; --mobile-workspace-muted:#737373;
}
.mobile-appearance-dark .kit-wave { --mobile-workspace-muted:#a1a1a1; }
.kit-wave-code { max-width:100%;overflow-wrap:break-word;color:var(--note);font:12px/16px ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace; }
.mobile-appearance-dark .kit-wave-colors .mobile-action:not([aria-pressed=true]) { background:rgb(255 255 255 / 8%); }
.glass-dialog-inline,.glass-dialog-stack,.glass-dialog-alert,.glass-dialog-basic { --mobile-workspace-ink:#171717; --mobile-workspace-muted:rgb(23 23 23 / 70%); --mobile-workspace-accent:#0088ff; --mobile-dialog-danger:#ff383c; --mobile-workspace-on-accent:white; --mobile-type-body:15px; --mobile-type-subtitle:17px; font-weight:400; }
.mobile-appearance-dark :is(.glass-dialog-inline,.glass-dialog-stack,.glass-dialog-alert,.glass-dialog-basic) { --mobile-workspace-ink:white; --mobile-workspace-muted:rgb(255 255 255 / 70%); --mobile-workspace-accent:#0091ff; --mobile-dialog-danger:#ff4245; }
.kit-step { font-size:36px;line-height:40px;font-weight:600;letter-spacing:-.025em;font-variant-numeric:tabular-nums; }
.kit-copy { height:40px;line-height:20px; }
.kit-transition.deploy { --mobile-workspace-accent:#171717; }
.kit-transition.deploy.played { --mobile-workspace-accent:#30d158; }
/* The visible line occupies 20px. Borrow 12px on either side for taps. */
.deploy .restart.mobile-action--link {
  gap:6px; padding:0; height:44px; line-height:20px; margin:-12px 0;
}
.deploy :deep(.glass-action) { width:max-content;max-width:100%; }
.paired :deep(.glass-action__word) { flex:none; white-space:pre; }
/* The sweep caption reserves two lines, with its link on the first. */
.kit-transition.played .restart.mobile-action--link { text-decoration:underline; text-underline-offset:4px; margin-bottom:8px; }
.deploy .restart.mobile-action--link:hover { color:var(--plate); }
.kit-open.mobile-action { padding-inline:25px; }
/* The two fixed toast scenes render their own grid and trigger once under
   each pane. Stacked cards must not blur and re-tint the previous card. */
.paired:is(.glass-toast-basic,.glass-toast-types) :deep(.glass-toast--lit[data-glass-host="panel"][data-glass-paint]) {
  background:transparent;
  backdrop-filter:none;
}
.paired:is(.glass-toast-basic,.glass-toast-types) :deep(.glass-toast--lit[data-glass-host="panel"][data-glass-paint] > [data-glass-lens]) {
  mask-image:none;
}
.glass-carousel-basic :deep(.glass-carousel__step.mobile-action) { height:48px; }
.glass-carousel-basic :deep(.glass-carousel__controls) { gap:8px;margin-top:16px; }
.glass-carousel-basic :deep(.glass-carousel) { width:100%;margin:0; container-type:inline-size; }
/* Square artwork, 12px gap, 13px/1.1 heading, 1px gap and 12px/1.4 subtitle. */
.glass-carousel-basic :deep(.glass-carousel__window) {
  min-height:calc(min(72cqw,308px) + 44.1px);
  max-height:calc(min(72cqw,308px) + 44.1px);
}
.kit-fruit { position:relative;aspect-ratio:1;border-radius:20px;overflow:hidden; }
.kit-fruit view,.kit-fruit uni-view { position:absolute; }
.table { inset:70% 0 0; }
.plate { inset:71% 14% 19%;border-radius:50%; }
.slice,.slice>* { border-radius:0 0 999px 999px; }
.slice { width:78%;aspect-ratio:2;left:11%;bottom:24%;background:#1f6b3f; }
.green { inset:0 3% 6%;background:#7db85a; }
.white { inset:0 5.5% 11%;background:#f7f3e3; }
.red { inset:0 8% 16%;background:#e0383e; }
.slice .seed { width:3%;height:9%;border-radius:999px;background:#1b1b1d; }
.kit-caption { font-size:13px;line-height:1.1;margin:12px 4px 1px; }
.kit-sub { font-size:12px;line-height:1.4;margin:0 4px;color:#737373;font-weight:400; }
.mobile-appearance-dark .kit-transition:not(.played) {--mobile-workspace-accent:white;--mobile-workspace-on-accent:#171717}
.mobile-appearance-dark .kit-sub {color:#a3a3a3}
.kit-reel { font-weight:400; }
.kit-reel__result { height:20px;line-height:20px;color:#737373;font-variant-numeric:tabular-nums; }
.mobile-appearance-dark .kit-reel__result { color:#a3a3a3; }
.kit-reel .sample-btn.preset0 { --glass-button-fill:#ff6900; }

.kit-reel .sample-btn.preset2 { --glass-button-fill:#9810fa; }
.tinted-row { display:flex;justify-content:center;flex-wrap:wrap;align-items:center;gap:12px; }
.sample-btn.mobile-action { border-radius:999px;min-height:48px;padding:0 24px;line-height:1.5;font-size:15px;font-weight:600;color:white; }
.sample-btn.mobile-action { display:inline-flex;align-items:center;justify-content:center;gap:8px;flex:none;text-decoration:none;box-sizing:border-box;white-space:nowrap; }
.sample-btn[data-material="clear"] { border:1px solid transparent;color:var(--plate);background:transparent; }
.sample-btn[data-material="clear"]:not([data-glass-paint]) { background:var(--paper); }
.sample-btn.s3 { gap:10px; }
.sample-btn.violet { --glass-button-fill:#7f22fe; }
.sample-btn.square { width:48px;padding:0; }
.sample-btn.amber { color:#0a0a0a;--glass-button-fill:#fe9a00; }
.kit-link { text-align:center; }
.kit-link>uni-view:first-child { font-size:30px;line-height:36px;font-weight:600;letter-spacing:-.025em; }
.kit-link>uni-view+uni-view { font-size:16px;font-weight:400;margin:8px 0 24px;color:var(--note); }
.kit-props { width:100%;max-width:576px; }
.kit-props>uni-view:nth-child(odd) { font:12px/16px Consolas,monospace;color:var(--note);margin-bottom:12px; }
.kit-props>uni-view:nth-child(even) { display:flex;flex-wrap:wrap;gap:10px;align-items:center; }
.kit-props>uni-view:nth-child(even):not(:last-child) { margin-bottom:40px; }
.kit-tint { position:relative; }
.kit-tint .sample-btn { padding:0;width:80px; }
.kit-tint>uni-view { position:absolute;top:-8px;left:8px;width:64px;height:64px;border-radius:50%;background:#ff6b35; }
.kit-round { display:flex;flex-wrap:wrap;align-items:center;justify-content:center;position:relative;isolation:isolate;width:100%;max-width:576px;height:288px;gap:16px; }
.kit-round .grid { top:50%; }
.glass-button-corners .kit-round { max-width:672px; overflow:hidden; border-radius:24px; }
.glass-button-pull .kit-round { overflow:hidden; }
.glass-button-corners .sample-btn { border-radius:16px; }
.kit-stripes,.kit-ticks { position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;z-index:-1;color:#000; }
.mobile-appearance-dark :is(.kit-stripes,.kit-ticks) { color:white; }
.kit-stripes>* { height:1px;background:currentColor;opacity:.1; }
.kit-ticks { left:50%;width:481px;transform:translateX(-50%);flex-direction:row;align-items:center; }
.kit-ticks>* { width:1px;background:color-mix(in srgb,currentColor 15%,transparent); }
.kit-poster { display:flex;flex-direction:column;justify-content:flex-end;position:relative;isolation:isolate;overflow:hidden;background:#0b1030;color:white;box-sizing:border-box;width:100%;max-width:672px;align-items:flex-start;height:384px;border-radius:24px;padding:32px;font-weight:600; }
.kit-poster>uni-view:nth-child(2){ font-size:12px;line-height:16px;letter-spacing:.18em;opacity:.7; }
.kit-poster>uni-view:nth-child(3){ max-width:384px;font-size:36px;line-height:1.05;letter-spacing:-.025em;margin-top:8px; }
.kit-poster>uni-view:last-child { display:flex;flex-wrap:wrap;gap:12px;margin-top:24px; }
.kit-poster .sample-btn { color:white; }
.kit-lights { position:absolute;z-index:-1;inset:0; }
.kit-lights>* { position:absolute;border-radius:50%; }
.kit-lights>*:first-child { background:#22d3ee;top:-96px;left:-64px;width:320px;height:320px; }
.kit-lights>*:nth-child(2) { background:#a855f7;top:-128px;right:16px;width:288px;height:288px; }
.kit-lights>*:nth-child(3) { background:#ec4899;right:-80px;bottom:-112px;width:384px;height:384px; }
.kit-lights>*:nth-child(4) { background:#1d4ed8;bottom:-160px;left:96px;width:320px;height:320px; }
.kit-lights>*:last-child { inset:0;border-radius:0;background:#00000059; }
.sample-btn.Continue { --glass-button-fill:#155dfc; }
.sample-btn.Publish { --glass-button-fill:var(--plate); }
.sample-btn.Delete { --glass-button-fill:#ec003f; }
.sample-btn.Cancel { --glass-button-fill:white;--glass-button-border:rgb(0 0 0 / 15%);color:#171717;border:1px solid var(--glass-button-border); }
.sample-btn.emerald { --glass-button-fill:#009966; }
/* The canvas paints the edge once. Keep the CSS colour for first paint
   and for browsers without a glass renderer. */
.sample-btn.mobile-action:not([data-material="clear"]),.subscribe.mobile-action { background-color:var(--glass-button-fill); }
.sample-btn.mobile-action[data-glass-paint],.subscribe.mobile-action[data-glass-paint] { background-color:transparent;border-color:transparent; }
.sample-btn.s0 { min-height:32px;font-size:13px;padding:0 16px; }
.sample-btn.s1 { min-height:40px;font-size:14px;line-height:20px;padding:0 20px; }
.sample-btn.s3 { min-height:64px;font-size:18px;line-height:28px;padding:0 32px; }
.mobile-appearance-dark .sample-btn.Publish { color:var(--inverse); }
.deploy { gap:24px;--mobile-workspace-accent:#0a6cff;--mobile-workspace-on-accent:white;--mobile-type-body:15px; }
.kit-copy,.restart.mobile-action { color:var(--note);font-size:14px;font-weight:400; }
.distance { width:min(100%,310px); }
.paired :is(.distance,.kit-tools,.kit-layout) :deep(.mobile-segmented__option) {
  font-size:14px !important;line-height:20px !important;padding-inline:16px !important;
}
@media (max-width:359px) {
  .paired .distance :deep(.mobile-segmented__option) {
    font-size:12px !important;line-height:16px !important;min-height:28px !important;min-width:0;padding-inline:12px !important;
  }
}
.distance-note { margin:8px 0 32px;font-weight:400;font-size:14px;line-height:20px;color:var(--note); }
.distance :deep(.glass-counter__drums),.distance :deep(.glass-counter__digit) { font-size:60px;line-height:60px;font-weight:600;letter-spacing:-.025em; }
/* The React unit inherits tracking-tight computed on the 60px counter row. */
.distance :deep(.glass-counter__unit) { font-size:24px;line-height:32px;font-weight:500;letter-spacing:-1.5px; }
.distance { --mobile-type-name:14px; --mobile-workspace-muted:#737373; --mobile-workspace-ink:var(--plate); }
.badge-month { position:relative;align-items:flex-start;width:min(100%,320px);padding:24px;box-sizing:border-box;border-radius:28px;border:1px solid #73737355;line-height:1.625;font-weight:400; }
.badge-month { color:var(--note); border-color:rgb(10 10 10 / 15%); }
.mobile-appearance-dark .badge-month { border-color:rgb(255 255 255 / 20%); }
.month { color:var(--plate); font-size:24px;line-height:32px;margin-bottom:8px; }
.badge-month .month-label { position:absolute;top:-10px;right:-10px;--mobile-workspace-accent:#f54900;--mobile-workspace-on-accent:white; }
.grid { position:absolute;left:50%;top:calc(50% + 14px);transform:translate(-50%,-50%);z-index:-1;display:grid;grid-template-columns:repeat(13,40px);pointer-events:none; }
/* Separate strokes overlap at each intersection, including in the refracted backdrop. */
.cell { position:relative;width:40px;height:40px; }
.cell-x,.cell-y { position:absolute;top:0;left:0;background-color:rgb(0 0 0 / 10%); }
.cell-x { right:0;height:1px; }
.cell-y { bottom:0;width:1px; }
.kit-lenses { width:100%;display:flex;flex-direction:column;align-items:center;gap:56px; }
.glass-select-search.paired { align-items:flex-start;padding-top:60px;min-height:584px; }
.glass-select-search .grid,.glass-tab-bar-basic .grid { top:50%; }
.speed { width:256px;max-width:100%; }
.paired :deep(.mobile-field) { margin:0; }
.paired :deep(.mobile-field__label) { margin:0;line-height:20px; }
.subscription { width:100%;max-width:448px;display:flex;flex-direction:column;gap:8px;position:relative; }
.subscription :deep(.mobile-field) { position:relative;min-width:0; }
/* The reference shakes the whole field, including its label, exactly once. */
.subscription :deep(.mobile-field__input-wrap--error) { animation:none !important;outline:none !important; }
.email-announcement { position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%); }
.subscription :deep(.mobile-field__error) {
  position:absolute;top:100%;left:50%;translate:-50% 0;width:max-content;max-width:100%;pointer-events:none;
  margin:12px 0 0;padding:6px 14px;box-sizing:border-box;line-height:20px;font-size:14px;
  letter-spacing:.02em;border-radius:99px;color:#a12d39;background:#ce2c3c1f;backdrop-filter:blur(3px);
}
.mobile-appearance-dark .subscription :deep(.mobile-field__error) { background:#ff5c6c29;color:#ffa3ac; }
@container (min-width:448px) {
  .subscription { flex-direction:row;align-items:center; }
  .subscription :deep(.mobile-field) { flex:1; }
  .subscription .subscribe { flex:none; }
  .grid { --input-grid-center:50%; }
}
@container (width < 448px) {
  .subscription.invalid .subscribe { transform:translateY(44px); }
}
@media (prefers-reduced-motion:no-preference) {
  .subscription .subscribe { transition:transform 250ms cubic-bezier(.2,.8,.2,1); }
  /* The shared GlassInputError spring owns entry. Release button space as the pill leaves. */
  .subscription :deep(.mobile-field__error.email-hint-leave-active) { animation:input-hint-out 300ms cubic-bezier(0,0,.58,1) both !important; }
}
@media (prefers-reduced-motion:reduce) {
  .email-hint-enter-active,.email-hint-leave-active { transition:opacity 150ms ease-out; }
  .email-hint-enter-from,.email-hint-leave-to { opacity:0; }
}
@keyframes input-hint-out {
  to { transform:translateY(-20px) scale(1.4);opacity:0;filter:blur(12px); }
}
.glass-dropdown-menu-basic .grid,.glass-popover-basic .grid,.glass-search-basic .grid { top:50%; }
.glass-search-basic.paired { overflow:clip; }
.glass-search-basic.paired,.glass-input-basic.paired,.glass-select-basic.paired,.glass-select-search.paired {
  --mobile-workspace-ink:var(--plate);
  --mobile-workspace-muted:color-mix(in srgb,var(--plate) 50%,transparent);
}
.glass-search-basic .glass-search { width:100%;position:absolute;top:calc(50% - 24px);max-width:min(448px,calc(100% - 40px)); }
.glass-input-basic .grid { top:var(--input-grid-center,calc(50% - 28px)); }
.subscription :deep(.mobile-field__label) { position:absolute;bottom:calc(100% + 8px);left:16px; }
.subscribe { --glass-button-fill:var(--mobile-workspace-accent);color:white;--mobile-workspace-accent:#007aff;border-radius:24px;align-self:center;min-height:48px;padding:0 24px;font-weight:600;font-size:15px; }
.marquee { position:absolute;inset:0 20px;display:flex;flex-direction:column;justify-content:center;gap:12px;overflow:hidden;mask-image:linear-gradient(to right,transparent,black 10%,black 90%,transparent);pointer-events:none;z-index:-1; }
.strip { display:flex;width:max-content;animation:roll 40s linear infinite; }
.strip+.strip { animation-direction:reverse;animation-duration:48s; }
@keyframes roll { to { transform:translateX(-50%); } }
.pill { width:96px;height:48px;margin-right:12px;border-radius:24px; }
.glass-card-basic { gap:20px; }
.agenda { display:none;box-sizing:border-box;width:256px;height:176px;flex-direction:column;justify-content:space-between;padding:20px;font-weight:600; }
.agenda-head { display:flex;align-items:baseline;justify-content:space-between;font-size:14px; }
.agenda-head uni-text { font-size:34px;line-height:1;letter-spacing:-.05em;font-variant-numeric:tabular-nums; }
.agenda-row { display:flex;gap:10px;font-size:13px;line-height:1.25; }
.agenda-row + .agenda-row { margin-top:8px; }
.agenda-row uni-text { display:block;font-size:11px;line-height:1.5;font-weight:500;opacity:.8; }
.agenda-line { width:4px;border-radius:2px; }
@container (min-width:452px) { .agenda { display:flex; } }
@media (min-width:640px) {
  /* The city menu is teleported outside the example scene. */
  :global(#glass-cities-options .mobile-search__field--menu) { font-size:15px; }
  .glass-accordion-basic :deep(.glass-fold) { gap:24px; }
  .kit-props { display:grid;grid-template-columns:80px minmax(0,1fr);align-items:center;gap:40px 24px; }
  .kit-props>uni-view:nth-child(odd),.kit-props>uni-view:nth-child(even):not(:last-child) { margin-bottom:0; }
  .kit-widgets { padding:64px 20px; }
  .kit-widget-grid { width:min(100%,372px);gap:20px; }
  .kit-widget-grid .kit-widget { padding:16px; }
  .kit-ring { width:72px;height:72px; }
  .kit-ring :deep(svg) { width:20px;height:20px; }
  .kit-cal { font-size:26px; }
  .kit-cal>uni-view { font-size:11px; }
  .kit-device { gap:6px;font-size:12px; }
  .kit-widget-grid .kit-record { padding:20px;gap:20px; }
  .kit-vinyl { width:104px;height:104px; }
  .kit-wave-colors { width:auto; }
}
.weather { width:176px;height:176px;box-sizing:border-box;justify-content:space-between;font-size:13px;font-weight:600; }
.weather text,.weather uni-text { display:block; }
.place { display:flex;align-items:center;gap:4px;line-height:19.5px; }
/* NavigationIcon and CloudIcon, Hugeicons Free 4.5.0, see HUGEICONS-LICENSE.md. */
.plane { width:10px;height:10px;background:currentColor;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M15.8353 4.29256L8.34527 7.32048C4.79302 8.75652 3.0169 9.47453 3.00021 10.459C2.99809 10.5846 3.01186 10.7098 3.04121 10.8319C3.2714 11.7893 5.16111 12.1042 8.94051 12.7341C9.85191 12.886 10.3076 12.962 10.6276 13.2454C10.6725 13.2852 10.715 13.3277 10.7548 13.3726C11.0382 13.6925 11.1141 14.1482 11.266 15.0597C11.8959 18.8389 12.2109 20.7286 13.1682 20.9588C13.2902 20.9881 13.4156 21.0019 13.5411 20.9998C14.5256 20.9831 15.2435 19.207 16.6795 15.6549L19.7074 8.16477C20.8293 5.38967 21.3902 4.00211 20.6941 3.30595C19.9979 2.60978 18.6104 3.17071 15.8353 4.29256Z' stroke='black' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/contain no-repeat; }
.sky { width:16px;height:16px;margin-bottom:4px;background:currentColor;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M17.4776 10.0001C17.485 10 17.4925 10 17.5 10C19.9853 10 22 12.0147 22 14.5C22 16.9853 19.9853 19 17.5 19H7C4.23858 19 2 16.7614 2 14C2 11.4003 3.98398 9.26407 6.52042 9.0227M17.4776 10.0001C17.4924 9.83536 17.5 9.66856 17.5 9.5C17.5 6.46243 15.0376 4 12 4C9.12324 4 6.76233 6.20862 6.52042 9.0227M17.4776 10.0001C17.3753 11.1345 16.9286 12.1696 16.2428 13M6.52042 9.0227C6.67826 9.00768 6.83823 9 7 9C8.12582 9 9.16474 9.37209 10.0005 10' stroke='black' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/contain no-repeat; }
.temp { margin-top:2px;font-size:44px;line-height:1;letter-spacing:-.04em;font-weight:300; }
.forecast { font-size:12px;line-height:1.375; }
.mobile-appearance-dark .paired {background:#121315;color:white}
.mobile-appearance-dark .cell-x,.mobile-appearance-dark .cell-y { background-color:rgb(255 255 255 / 10%); }
.mobile-appearance-dark .subscribe {--mobile-workspace-accent:#0a84ff;background:#0a84ff}
@media(prefers-reduced-motion:reduce){.strip{animation:none}}
</style>
