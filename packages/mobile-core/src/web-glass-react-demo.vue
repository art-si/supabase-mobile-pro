<script setup lang="ts">
import { h, computed, watch, ref, onBeforeUnmount } from 'vue'
import MobileGlassSlider from './components/MobileGlassSlider.vue'
import MobileGlassCounter from './components/MobileGlassCounter.vue'
import MobileCheckbox from './components/MobileCheckbox.vue'
import MobileGlassIcon from './components/MobileGlassIcon.vue'
import MobileGlassSwitch from './components/MobileGlassSwitch.vue'
import MobileGlassCard from './components/MobileGlassCard.vue'
import MobileSelect from './components/MobileSelect.vue'
import MobileField from './components/MobileField.vue'
import MobileGlassDateReel from './components/MobileGlassDateReel.vue'
import MobileGlassMenu from './components/MobileGlassMenu.vue'
import MobileGlassSearch from './components/MobileGlassSearch.vue'
import MobileAction from './components/MobileAction.vue'
import MobileGlassActionButton from './components/MobileGlassActionButton.vue'
import MobileGlassBadge from './components/MobileGlassBadge.vue'
import MobileSegmented from './components/MobileSegmented.vue'
import MobileGlassAccordion from './components/MobileGlassAccordion.vue'
import MobileGlassToolbar from './components/MobileGlassToolbar.vue'
import MobileGlassButtonGroup from './components/MobileGlassButtonGroup.vue'
import MobileSlideConfirm from './components/MobileSlideConfirm.vue'
import MobileGlassCarousel from './components/MobileGlassCarousel.vue'
import MobileGlassToast from './components/MobileGlassToast.vue'
import MobileConfirmDialog from './components/MobileConfirmDialog.vue'
import MobileIcon from './components/MobileIcon.vue'
import { changeWithSweep } from './glass-sweep'
import { glassCities } from './web-glass-examples'
import GlassTabBar from './web-glass-tab-bar.vue'

const city = ref('İzmir')

let timer:ReturnType<typeof setTimeout>
const range = ref('week')
const spans = ['day','week','month','year'].map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}))
const distance:Record<string,string> = {day:'8.4',week:'52.1',month:'214',year:'2,480'}
const month = new Intl.DateTimeFormat('tr-TR',{month:'long'}).format(new Date())
const deploying = ref(false), deployed = ref(false)
let deploymentRun=0
function resetDeployment(){
  deploymentRun++
  deploying.value=deployed.value=false
}
function deploy(){
  if(deploying.value || deployed.value)return
  const run = ++deploymentRun
  deploying.value=true
  const work = new Promise<void>(resolve => setTimeout(resolve,1400))
  void changeWithSweep('demo-deploy',()=>{
    if (run !== deploymentRun) return
    deploying.value=false
    deployed.value=true
  },'center',
    ['#0b3fb8','#0a6cff','#5aa9ff','#d6e9ff'],work)
}
onBeforeUnmount(()=>clearTimeout(timer))
const demoProps = defineProps<{ example: string; releaseOnly?: boolean; loop?: boolean }>()
// The host keys each example by id to reset timers, form state and focus.
const example = demoProps.example
// Basic examples adapted from src/docs/demos of bilalgursen/liquid-glass (MIT).
const pillars = [
  { id: 'shahada', title: 'Shahada', separator:'. ', content: 'The testimony that there is no god but Allah, and that Muhammad is His messenger.' },
  { id: 'salah', title: 'Salah', separator:'. ', content: 'Five prayers a day, at dawn, noon, afternoon, sunset and night, facing the Kaaba.' },
  { id: 'zakat', title: 'Zakat', separator:'. ', content: 'One fortieth of the savings held for a year, given to those in need.' },
  { id: 'sawm', title: 'Sawm', separator:'. ', content: 'The fast of Ramadan: no food or drink from dawn until sunset, for a month.' },
  { id: 'hajj', title: 'Hajj', separator:'. ', content: 'The pilgrimage to Mecca, once in a lifetime for those who are able to make it.' },
]
const palettes = [["#F6EDDC","#EADCC2","#FBF7EC"],["#B5302F","#9E2828","#CC4A45"],["#CFE5EE","#B9D5E1","#E8F3F7"],["#26262A","#1B1B1D","#3A3A3F"],["#F4D58D","#E8C26E","#FAE6B4"],["#0F3D26","#0B301E","#1B5236"],["#F7CFCB","#EFBAB5","#FBE3E0"]]
const fruit = palettes.map((_,i)=>({id:String(i),label:'Watermelon'}))
const seeds=[[23.7,24],[34.2,45],[48.5,52.5],[62.8,45],[73.3,24],[37.8,17],[48.5,25.5],[59.2,17]]
const slide=ref(1), pillar=ref(''), notice=ref(''), board=ref('Spring launch'), draft=ref(''), editing=ref(false)
const paid=ref(false), paying=ref(false), sending=ref(false), sent=ref(false)
const library=[
  {id:'save',label:'Save to library',icon:'heart' as const,glyph:'Heart' as const},
  {id:'share',label:'Share',icon:'send' as const,glyph:'Share08' as const},
  {id:'download',label:'Download',icon:'arrow-down' as const,glyph:'Download01' as const},
  {id:'move',label:'Move to',icon:'folder2' as const,glyph:'FolderInput' as const,children:['Favourites','Archive','New folder…'].map(label=>({id:label,label}))},
  {id:'delete',label:'Delete',icon:'trash3' as const,glyph:'Delete02' as const,destructive:true}
]
const messageActions=[
  [{id:'back',label:'Back',icon:'back',glyph:'ArrowLeft02'}],
  [{id:'archive',label:'Archive',icon:'box',glyph:'Archive'},{id:'report',label:'Report',icon:'flag',glyph:'Flag02'}],
  [{id:'clock',label:'Snooze',icon:'clock',glyph:'Clock01'}]
] as const
const mailGroups=messageActions.map(group=>group.map(item=>({...item,reveal:example==='glass-button-group-basic'})))
const moreActions=['Mark as read','Add label','Mute thread','Delete'].map((label,i)=>({id:label,label,glyph:(['MailOpen','Tag01','BellOff','Delete02'] as const)[i],icon:(['message','flag','notice','trash3'] as const)[i],destructive:label==='Delete'}))
function sendSample(){
  sending.value=true
  timer=setTimeout(()=>{
    sending.value=false
    sent.value=true
    timer=setTimeout(()=>{sent.value=false},2600)
  },1400)
}
function paySample(){
  paying.value=true
  const work = new Promise<void>(resolve => setTimeout(resolve,600))
  void changeWithSweep('ticket-pay',()=>{ paid.value=true; paying.value=false },'center',
    ['#009646','#35ba00','#8ceb5a','#c4ff78'],work)
}
const zoomLevel = ref(3)
const sizes = ['sm','md','lg'] as const
const layoutMode = ref('grid')
const toolMode = ref('select')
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
const faq = ref('hours')
const questions = [{"id":"hours","title":"When does the fast begin and end?","content":"It begins at dawn, with the call to the fajr prayer, and ends at sunset, with the call to maghrib."},{"id":"excused","title":"Who may leave the fast?","content":"The sick and the traveller may leave it and make up the days later. Those who cannot fast at all feed a person in need for each day."},{"id":"fitr","title":"What is zakat al-fitr?","content":"A small charity given for every member of the household before the Eid prayer, so that no one goes without on the day of Eid."},{"id":"zakat","title":"How is zakat worked out?","content":"One fortieth of the savings above the nisab that have been held for a lunar year."}]
const dockIcons = ['Home01','Search01','Library','ShoppingBag01'] as const
const badges = [
  ['Open','bg-emerald-600','#009966','#a7f3d0'],['Sale','bg-rose-600','#ec003f','#fecdd3'],
  ['Soon','bg-amber-400','#ffb900','#78350f'],['Beta','bg-sky-500','#00a6f4','#e0f2fe'],
  ['Pro','bg-violet-600','#7f22fe','#ddd6fe'],['New','bg-neutral-900','var(--plate)','#f97316']
]
const apps = [
  ['Notes','#ffd60a','Beta','#171717','#ffd60a'],
  ['Radio','#ff375f','Live','#fff','#ff375f'],
  ['Studio','#0a84ff','Pro','#ffb900','#fff']
]
const plans = [['Starter','$0','One project, community support'],['Team','$24','Unlimited projects, shared library'],['Scale','$96','Audit log, SSO and priority support']]
const adding = ref(false), added = ref(false), retrying = ref(false), failed = ref(false)
let cartTimer:ReturnType<typeof setTimeout>, retryTimer:ReturnType<typeof setTimeout>
function cart(){
  adding.value=true
  cartTimer=setTimeout(()=>{
    adding.value=false
    added.value=true
    cartTimer=setTimeout(()=>{added.value=false},2400)
  },900)
}
function reject(){
  retrying.value=true
  failed.value=false
  retryTimer=setTimeout(()=>{retrying.value=false; failed.value=true},900)
}
onBeforeUnmount(()=>{clearTimeout(cartTimer);clearTimeout(retryTimer)})
const direction = ref<'top'|'bottom'|'left'|'right'|'center'>('top')
const waveOptions = ['Top','Bottom','Left','Right','Button'].map((label,i)=>({label,value:i===4?'center':label.toLowerCase()}))
const palettesWave = [
  ['#35d6f2','#2f7dff','#5a4bff','#9a4dff'], ['#0d4d1e','#3fae2a','#86d44a','#e4f5dc'],
  ['#18c8ff','#2f6bff','#5b3dff','#19e0c4'], ['#ffc233','#ff7a2f','#ff3d6e','#b45cff'],
  ['#ff5ac8','#ffc233','#30d5ff','#8a5cff'], ['#f0f0f5','#b9bcc8','#f0f0f5','#8f93a3']
]
const waveColors=ref(palettesWave[2].slice()), turned=ref(false)
// H5 preview only. UniInput maps a color picker to a plain text field.
const WavePicker = ({index}:{index:number}) => h('input',{
  style:{position:'absolute',inset:0,width:'100%',height:'100%',padding:0,margin:0,opacity:0,cursor:'pointer'}, type:'color', value:waveColors.value[index], 'aria-label':'Colour '+(index+1),
  onInput:(event:Event)=>{waveColors.value[index]=(event.target as HTMLInputElement).value}
})
const waveCode = computed(() => "['" + waveColors.value.join("', '") + "']")
function playWave(){
  void changeWithSweep('custom-wave',()=>{turned.value=!turned.value},direction.value,
    waveColors.value.join()===palettesWave[0].join()?null:waveColors.value, new Promise<void>(resolve=>setTimeout(resolve,300)))
}
const clockNow=()=>new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const alarm=ref(clockNow()),stopped=ref(false)
const tickClock=example==='glass-slide-to-confirm-mirror'?setInterval(()=>alarm.value=clockNow(),1000):undefined
onBeforeUnmount(()=>clearInterval(tickClock))
function stopAlarm(){
  stopped.value=true
  timer=setTimeout(()=>stopped.value=false,2600)
}
const showSidebar=ref(true), showPreview=ref(false), order=ref('name')
const viewOptions=computed(()=>[
  {id:'sidebar',label:'Sidebar',group:'Show',checked:showSidebar.value},
  {id:'preview',label:'Preview',checked:showPreview.value},
  ...['Name','Date modified','Size'].map((label,i)=>({id:label.toLowerCase(),label,radio:true,checked:label.toLowerCase()===order.value,group:i===0?'Sort by':undefined})),
  {id:'refresh',label:'Refresh',shortcut:'Ctrl+R',separator:true}
])
function setView(id:string){
  if(id==='sidebar')showSidebar.value=!showSidebar.value
  else if(id==='preview')showPreview.value=!showPreview.value
  else if(id!=='refresh')order.value=id
}
const sides=[
  {side:'top',label:'Open above',glyph:'ArrowUp02'}, {side:'left',label:'Open to the left',glyph:'ArrowLeft02'},
  {side:'right',label:'Open to the right',glyph:'ArrowRight02'}, {side:'bottom',label:'Open below',glyph:'ArrowDown02'}
] as const
const simpleActions=['Rename','Duplicate','Archive'].map(label=>({id:label,label}))
const batteries=[['Phone',82,'Smartphone'],['Earbuds',64,'Headphones'],['Watch',18,'SmartWatch01']] as const
const album=['#0a84ff','#ff6b3d','#ffd60a','#30d158','#bf5af2','#ff375f','#64d2ff','#ff9f0a']
const copied=ref(false),removed=ref(false),suppress=ref(false),draftResult=ref('')
function removeSample(){
  if(removed.value || suppress.value)removed.value=!removed.value
  else editing.value=true
}
const sequence = ref(0)
const news = [
  ['Event created','Friday, June 12 at 10:00','Undo'],
  ['Message sent','To the whole design team','Undo'],
  ['Hollis joined the board','They can edit the launch plan','Open'],
  ['Invoice sent','Inès Moreau · $240.00','View']
]
function notify() {
  const item = news[sequence.value++ % news.length]
  notice.value = item[0]
  details.value = item[1]
  retryLabel.value = item[2]
}
const senders=[
  ['Hollis Grant','Can you review the draft before noon?','HG','#2563eb'],
  ['Inès Moreau','The invoice went out this morning.','IM','#db2777'],
  ['Tomás Rey','Lunch at one? The usual place.','TR','#059669']
]
const sender=ref(-1), reply=ref(''), details=ref(''),retryLabel=ref('')
const toastKind=ref<'success'|'info'|'warning'|'error'|'loading'>('success')
const typeSamples=[
  ['Success','Changes saved',''],['Info','A new version is ready','Reload the page to use it.'],
  ['Warning','Storage is almost full',''],['Error','Changes not saved','You are offline. Reconnect, then try again.'],
  ['Promise','Uploading photos…','']
]
let attempts=0
function showType(i:number){
  sequence.value++
  clearTimeout(timer)
  toastKind.value=(['success','info','warning','error','loading'] as const)[i]
  retryLabel.value=''
  notice.value=typeSamples[i][1]
  details.value=typeSamples[i][2]
  if(i===4)timer=setTimeout(()=>{
    const failed=++attempts%2===0
    toastKind.value=failed?'error':'success'
    notice.value=failed?'Upload failed':'Photos uploaded'
    details.value=failed?'Check your connection and try again.':'12 photos added to Summer trip'
    retryLabel.value=failed?'Retry':''
  },2000)
}
function receive(){
  sequence.value++
  sender.value=(sender.value+1)%senders.length
  notice.value=senders[sender.value][0]
}
const colors = ['Blue','Green','Orange','Pink'].map((label,i)=>({ label, color:['#3291ff','#34c759','#ff9500','#ff2d55'][i] }))
const checks = ref(example==='checkbox-colors' ? colors.map(c=>({...c,circle:false,on:true})) :
  [{label:'Remember this device',circle:false,color:'#3291ff',on:true},{label:'Circle',circle:true,color:'#3291ff',on:false}])
const sliders = ref(example==='range-slider-colors' ? colors.map((c,i)=>({...c,value:30+i*15})) : [{label:'Brightness',color:'#3291ff',value:40}])
const switches = ref(example === 'switch-colors'
  ? colors.map(c=>({...c,description:'',on:true}))
  : [{label:'Notifications',description:'Banners and sounds',color:'#3291ff',on:true}])
const actions = [
  { id:'rename', label:'Rename', icon:'pencil', glyph:'Pencil' },
  { id:'duplicate', label:'Duplicate', icon:'files', glyph:'Copy' },
  { id:'share', label:'Share', icon:'send', glyph:'Share08' },
  { id:'delete', label:'Delete', icon:'trash3', glyph:'Delete02', destructive:true }
] as const
const reminders = [
  { id:'hour', label:'In an hour', icon:'clock', glyph:'AlarmClock' },
  { id:'tonight', label:'Tonight at 8', icon:'time', glyph:'Moon' },
  { id:'tomorrow', label:'Tomorrow morning', icon:'calendar3', glyph:'Sunrise' }
] as const
const reminder = ref('Remind me')
function remind(id:string) {
  reminder.value = reminders.find(row=>row.id===id)?.label ?? 'Remind me'
}
const find = ref('')
const opened = ref('')
const lookupWords:Record<string,string[]> = {
  Calendar:['hijri'], 'Prayer times':['salah','adhan'], Qibla:['compass','kaaba'], Quran:['mushaf'],
  'New note':['create','write'], 'Give sadaqah':['charity','donate'], 'Mute for prayer':['silence','quiet'], 'Night mode':['dark']
}
const peopleDetails = ['The first muezzin','Teacher of Yemen','Envoy to Medina','Al-Faruq']
const searchLayers = [
  ['Apps','Calendar','Maps','Notes','Prayer times','Qibla','Quran'],
  ['Files','Friday khutbah notes.md','Hajj checklist.pdf','Nawawi forty hadith.pdf','Ramadan plan.md','Sirah reading list.md','Zakat sheet.xlsx'],
  ['People','Bilal ibn Rabah','Muadh ibn Jabal','Musab ibn Umayr','Umar ibn al-Khattab'],
  ['Actions','New note','Give sadaqah','Mute for prayer','Night mode']
].map(([label,...items],index)=>({ id:label.toLowerCase(),label, glyph:(['LayoutGrid','Folder01','Users','Zap'] as const)[index],
  items:index===1 ? [] : items.map((name,i)=>({id:name,label:name,keywords:lookupWords[name],description:index===2?peopleDetails[i]:undefined})),
  search:index!==1 ? undefined : (query:string,signal:AbortSignal)=>new Promise<{id:string;label:string;description:string}[]>(resolve=>{
    const id=setTimeout(()=>resolve(items.filter(name=>name.toLowerCase().includes(query.toLowerCase()))
      .map(name=>({id:name,label:name,description:'Documents'}))),500)
    signal.addEventListener('abort',()=>{clearTimeout(id);resolve([])},{once:true})
  })
}))
function openResult(id:string) {
  opened.value = id
  find.value = ''
}
const dateISO = ref(''), timeISO = ref('')
const reelButtons = ['In an hour','Tomorrow, 9:00','Monday, 9:00']
const when = ref('')
function preset(i:number) {
  const d = new Date()
  d.setDate(d.getDate() + (i===0 ? 0 : i===1 ? 1 : (8-d.getDay())%7 || 7))
  d.setHours(i===0 ? Math.min(23,d.getHours()+1) : 9,0,0,0)
  const two = (x:number) => String(x).padStart(2,'0')
  dateISO.value = [d.getFullYear(),two(1+d.getMonth()),two(d.getDate())].join('-')
  timeISO.value = two(d.getHours())+':00'
}
preset(1)
watch([dateISO,timeISO], ([day,clock])=>{
  if (!day || !clock) { when.value = ''; return }
  when.value = new Date(day+'T'+clock).toLocaleString(document.documentElement.lang || undefined,{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'})
})
const delivery = ref('')
const speeds = ['Standard','Express','Same day','Pickup (closed today)'].map((name,i)=>({id:String(i+1), name, disabled:i===3}))
const email = ref('')
const message = ref('')
const subscribed = ref(false)
function subscribe() {
  clearTimeout(timer)
  message.value = !email.value ? 'Enter your email address.' : !/^[^@\s]+@[^@\s]+$/.test(email.value) ? 'Enter a valid email address.' : ''
  subscribed.value = !message.value
  timer = setTimeout(()=>message.value='',2000)
}
const pills = ['#0a84ff','#ff6b3d','#30d158','#ff375f','#ffd60a','#bf5af2']
// Match the reference scene, including the size of the grid behind the lens.
const gridOverrides: Record<string,number[]> = {
  "glass-select-search": [13,13],
  "glass-accordion-basic": [15,13],
  "glass-accordion-tiles": [13,11],
  "glass-menu-basic": [13,9],
  "glass-menu-options": [13,11],
  "glass-menu-sides": [13,11],
  "glass-sweep-options": [13,9]
}
const [columns,rows] = gridOverrides[example] ?? [13,7]
const cells = Array.from({length:columns*rows}, (_,i)=>{
  const dx = (i%columns - (columns-1)/2) / (columns/2)
  const dy = (Math.floor(i/columns) - (rows-1)/2) / (rows/2)
  return Math.min(1,Math.max(0,(1-Math.hypot(dx,dy))/.45))
})
</script>
<template>
    <view class="glass-examples paired" :class="example" data-glass-scene="">
      <view v-if="example.startsWith('switch')" class="colors">
        <MobileGlassSwitch v-for="s in switches" :key="s.label" v-model="s.on" :label="s.label" label-side="right" :description="s.description" :color="s.color" />
      </view>
      <view v-else-if="example.startsWith('checkbox')" class="checklist">
        <MobileCheckbox v-for="c in checks" :key="c.label" v-model="c.on" :shape="c.circle?'circle':'square'"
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
        <MobileGlassDateReel v-model:date="dateISO" v-model:time="timeISO" :minute-step="5" />
        <view class="kit-reel__buttons">
          <MobileAction v-for="(title,i) in reelButtons" :key="title" :data-liquid="i===1 ? true : undefined" :tone="i===1?undefined:'primary'" :glass-material="i===1?'clear':'tinted'" :class="['sample-btn','s0','preset'+i]" @click="preset(i)">{{ title }}</MobileAction>
        </view>
        <text class="kit-reel__result" aria-live="polite">{{ when }}</text>
      </view>
      <view v-else-if="example==='glass-card-widgets'" class="kit-widgets" data-glass-scene="">
        <view data-glass-decor="" aria-hidden="true" class="kit-wall"><view/><view/><view/></view>
        <view class="kit-widget-grid">
          <MobileGlassCard backdrop class="kit-widget">
            <view class="kit-ring"><MobileGlassIcon name="heart" glyph="Flame" size="16px"/></view>
            <view class="kit-cal">420<text style="opacity:.5">/600</text><view>MOVE · KCAL</view></view>
          </MobileGlassCard>
          <MobileGlassCard backdrop class="kit-widget">
            <view v-for="([name,level,glyph]) in batteries" :key="name">
              <view class="kit-device"><MobileGlassIcon :glyph="glyph" name="phone" size="14px"/><text style="flex:1">{{name}}</text><text style="opacity:.6">{{level}}%</text></view>
              <view class="kit-progress"><view :style="{width:level+'%',background:level>20?'#30d158':'#ff375f'}"/></view>
            </view>
          </MobileGlassCard>
          <MobileGlassCard backdrop class="kit-record">
            <view class="kit-vinyl"/><view style="flex:1">
              <view style="opacity:.6;letter-spacing:.025em">NOW PLAYING</view>
              <view style="font-size:17px;margin-top:4px;line-height:1.25;letter-spacing:-.01em">Slow Liquid</view>
              <view style="opacity:.6;font-size:13px;font-weight:500">Glasswork</view>
              <view class="kit-progress" style="margin-top:12px"><view style="width:38%;background:currentColor"/></view>
              <view style="display:flex;justify-content:space-between;opacity:.6;margin-top:6px;font-weight:500">1:12 <text>-2:04</text></view>
            </view>
          </MobileGlassCard>
        </view>
      </view>
      <view v-else-if="example==='glass-dialog-inline'" class="kit-album" data-glass-scene="">
        <view class="kit-photos" data-glass-decor="" aria-hidden="true"><view>Lisbon, May <text>8 photos</text></view><view v-for="bg in album" :key="bg" :style="{background:bg}" /></view>
        <MobileAction glass-material="clear" class="sample-btn" @click="editing=true"><MobileGlassIcon name="link-45deg" glyph="Link02" size="18px"/>{{copied?'Link copied':'Share album'}}</MobileAction>
        <MobileConfirmDialog v-model="editing" title="Share This Album" message="Anyone with the link can see all 8 photos. You can turn it off at any time."
          confirm-text="Copy Link" cancel-text="Not Now" :destructive="false" @confirm="copied=true" />
      </view>
      <view v-else-if="example==='glass-slide-to-confirm-mirror'" class="kit-clock">
        <view><view class="kit-wake"><MobileGlassIcon glyph="AlarmClock" name="clock" size="20px"/>Time to wake up</view><view class="kit-time">{{alarm}}</view></view>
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
        <a href="/docs" class="mobile-action sample-btn violet" data-material="tinted">Read the docs<MobileGlassIcon name="arrow-right" glyph="ArrowRight02" size="18px"/></a>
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
        <view aria-hidden="true" class="grid" data-glass-decor=""><view v-for="(opacity,i) in cells" :key="i" class="cell" :style="{opacity}"/></view>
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
        <MobileSegmented label="Layout" fit single-row v-model="layoutMode" :options="layouts" />
      </view>
      <view v-else-if="example==='glass-tabs-vertical'" class="kit-tools">
        <MobileSegmented label="Tools" vertical v-model="toolMode" :options="tools" />
        <view class="kit-hint"><view>{{ tools.find(i=>i.value===toolMode)?.label }}</view>
          <view>{{ tools.find(i=>i.value===toolMode)?.hint }}</view>
        </view>
      </view>
      <view v-else-if="example==='glass-button-group-vertical'" class="kit-map">
        <view class="kit-stone" aria-hidden="true"/><view class="kit-stone lower" aria-hidden="true"/><view class="kit-stone amber" aria-hidden="true"/><view class="kit-zoom">Zoom {{zoomLevel}}</view>
        <MobileGlassButtonGroup label="Map" size="lg" vertical :items="[
          {id:'in',label:'Zoom in', icon:'add',glyph:'Plus',disabled:zoomLevel===5},
          {id:'out',label:'Zoom out',icon:'add',glyph:'Minus',disabled:zoomLevel===1},
          {id:'center',label:'My location',icon:'locate',glyph:'LocateFixed',separator:true}
        ]" @action="zoomLevel += $event==='in' ? 1 : $event==='out' ? -1 : 0" />
      </view>
      <view v-else-if="example==='glass-button-group-split'" class="kit-split">
        <view>
          <MobileGlassButtonGroup material="clear" label="Follow" size="lg" :items="[{id:'follow',label:'Follow'},{id:'options',icon:'chevron-down',glyph:'ChevronDown',label:'Follow options',separator:true}]" />
          <MobileGlassButtonGroup material="clear" label="Branch" size="lg" :items="[{id:'branch',icon:'diagram-3',glyph:'GitBranch',label:'main',static:true},{id:'copy',icon:'files',glyph:'Copy',label:'Copy',showLabel:true,separator:true}]" />
        </view>
        <view><MobileGlassButtonGroup material="clear" v-for="size in sizes" :key="size" :size="size" :label="size" :items="['Cut','Copy','Paste'].map(label=>({id:label,label}))" /></view>
      </view>
      <view v-else-if="example==='glass-tabs-basic'" class="distance">
        <MobileGlassCounter :value="distance[range]" unit="km" />
        <text class="distance-note">Distance this {{ range }}</text>
        <MobileSegmented label="Range" fit v-model="range" :options="spans" single-row />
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
        <MobileGlassActionButton :label="failed?'Not sent, retry':'Send (fails)'" pending-label="Sending" :pending="retrying" @action="reject" />
      </view>
      <view v-else-if="example==='glass-badge-palette'" class="kit-colors">
        <view v-for="([word,bg,paint,dot],i) in badges" :key="word" class="kit-swatch">
          <MobileGlassBadge flow :label="word" :dot-color="dot" :style="{'--mobile-workspace-accent':paint,'--mobile-workspace-on-accent':i===2?'#171717':i===5?'var(--inverse)':'white'}" />
          <text>{{bg}}</text>
        </view>
      </view>
      <view v-else-if="example==='glass-badge-inline'" class="kit-plans">
        <view v-for="([plan,price,note],i) in plans" :key="plan" class="kit-plan">
          <view style="flex:1">
            <view class="kit-tier">{{plan}}<MobileGlassBadge v-if="i===1" flow label="Popular" dot-color="#c4b5fd" class="kit-popular"/></view>
            <view class="kit-note">{{note}}</view>
          </view><text style="font-size:20px">{{price}}</text>
        </view>
      </view>
      <view v-else-if="example==='glass-badge-colors'" class="kit-apps">
        <view v-for="([app,bg,word,paint,dot],i) in apps" :key="app">
          <view class="kit-app" data-glass-scene="">
            <view aria-hidden="true" data-glass-decor="" :style="{background:bg}" />
            <MobileGlassBadge flow :label="word" :dot-color="dot" :style="{'--mobile-workspace-accent':paint,'--mobile-workspace-on-accent':i?'#171717':'white'}"/>
          </view>
          {{app}}
        </view>
      </view>
      <view v-else-if="example==='glass-badge-dock'" class="kit-dock" aria-label="Dock">
        <MobileAction v-for="(name,i) in ['Home','Search','Library','Store']" :key="name" :aria-label="name" class="kit-item">
          <MobileGlassIcon name="home" :glyph="dockIcons[i]" size="24px" />
          <MobileGlassBadge v-if="i===3" flow label="New" dot-color="#fff7ed" class="kit-store"/>
        </MobileAction>
      </view>
      <view v-else-if="example==='glass-badge-product'" class="kit-product" data-glass-scene="">
        <view class="kit-cover" aria-hidden="true" data-glass-decor=""><view><view><view/></view></view></view>
        <view class="kit-price">Night Drive LP <view style="font-size:15px"><text style="text-decoration:line-through;font-weight:400;opacity:.7">$26</text> $18</view></view>
        <MobileGlassBadge flow label="Sale" dot-color="#ffd60a" class="kit-sale" />
      </view>
      <view v-else-if="example==='glass-badge-tint'" class="kit-ticket" data-glass-scene="">
        <view class="kit-bands" aria-hidden="true" data-glass-decor="">
          <view v-for="bg in ['#0a84ff','#ff375f','#ffd60a','#30d158']" :key="bg" :style="{background:bg,flex:1}"/>
        </view>
        <view>Colour Fields</view>
        <view style="font-size:15px;line-height:1.5;font-weight:400;opacity:.8;margin-top:4px">Tonight, 21:00 · Hall B</view>
        <MobileGlassBadge flow label="Sold out" dot-color="#ffd60a" :speed=".25" :tint=".35" class="kit-sold" />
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
          <view><view class="place">Istanbul<view class="plane" aria-hidden="true" /></view><text class="temp">16°</text></view>
          <view class="forecast"><view class="sky" aria-hidden="true" /><text>Cloudy</text><text style="opacity:.8">H:19° L:15°</text></view>
        </MobileGlassCard>
      </template>
      <template v-else>
        <view v-if="!example.startsWith('glass-carousel-') && example!=='glass-tab-bar-lens'" aria-hidden="true" class="grid" data-glass-decor="">
          <view v-for="(opacity,i) in cells" :key="i" class="cell" :style="{opacity}"/>
        </view>
        <template v-if="example==='glass-dialog-alert'">
          <MobileAction class="sample-btn" glass-material="clear" @click="removeSample">
            <MobileGlassIcon name="trash3" :glyph="removed?'RotateCcw':'Delete02'" size="18px"/>{{removed?'Put them back':'Empty Trash'}}
          </MobileAction>
          <MobileConfirmDialog v-model="editing" title="Empty the trash?" alert :destructive="false" message="Three boards will be deleted for good. You can’t undo this."
            confirm-text="Empty Trash" cancel-text="Cancel" @confirm="removed=true">
            <template #icon><view class="kit-trash"><MobileGlassIcon glyph="Delete02" name="trash3" size="24px"/></view></template>
            <MobileCheckbox style="--mobile-checkbox-min-height:24px;margin:0 8px;font-size:13px;font-weight:500" v-model="suppress" shape="square" indicator-size="18px" checked-color="#3291ff" aria-label="Don’t ask again"><text>Don’t ask again</text></MobileCheckbox>
          </MobileConfirmDialog>
        </template>
        <template v-else-if="example==='glass-dialog-stack'">
          <MobileAction glass-material="clear" class="sample-btn" @click="draftResult?draftResult='':editing=true">
            <MobileGlassIcon name="close" :glyph="draftResult?'FileEdit':'Cancel01'" size="18px"/>{{draftResult||'Close Draft'}}
          </MobileAction>
          <MobileConfirmDialog v-model="editing" title="Save the changes to “Spring launch”?" alert message="If you don’t, they will be lost.">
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
          <MobileGlassMenu v-for="side in sides" :key="side.side" :trigger-id="'face-'+side.side" mode="menu" :side="side.side" :label="side.label" :items="simpleActions">
            <template #trigger><MobileGlassIcon name="arrow-right" :glyph="side.glyph" size="16px"/></template>
          </MobileGlassMenu>
        </view>
        <MobileGlassMenu v-else-if="example==='glass-menu-options'" trigger-id="kit-view" mode="menu" label="View" custom-trigger :menu-width="224" :items="viewOptions" @select="setView">
          <template #trigger><MobileGlassIcon name="sliders2" glyph="SlidersHorizontal" size="18px"/><text>View</text></template>
        </MobileGlassMenu>
        <MobileGlassMenu v-else-if="example==='glass-dropdown-menu-stretch'" trigger-id="kit-actions" mode="dropdown" label="Actions" :items="actions"/>
        <view v-else-if="example==='glass-toast-types'" class="kit-types">
          <MobileAction v-for="([label],i) in typeSamples" :key="label" class="sample-btn s1" glass-material="clear" @click="showType(i)">{{label}}</MobileAction>
          <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" :kind="toastKind" :description="details" side="bottom" align="end" :action-label="retryLabel" @action="showType(4)"/>
        </view>
        <view v-else-if="example==='glass-toast-custom'" class="kit-custom">
          <MobileAction class="sample-btn" glass-material="clear" @click="receive"><MobileGlassIcon name="message" glyph="Mail01" size="18px"/>New message</MobileAction>
          <view style="min-height:20px;color:#737373">{{reply}}</view>
          <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" side="bottom" :description="senders[sender]?.[1]" action-label="Reply" :duration="8000" @action="reply='Replying to '+$event">
            <template #icon="{ text }"><view class="kit-initial" :style="{background:senders.find(s=>s[0]===text)?.[3]}">{{senders.find(s=>s[0]===text)?.[2]}}</view></template>
          </MobileGlassToast>
        </view>
        <view v-else-if="example==='glass-sweep-options'" class="kit-wave">
          <MobileSegmented label="Where the wave comes from" fit single-row v-model="direction" :options="waveOptions" />
          <view class="kit-wave-colors"><MobileAction v-for="(name,i) in ['Kit','Green','Ocean','Sunset','Candy','Mono']" :key="name"
            :aria-pressed="waveColors.join()===palettesWave[i].join()" @click="waveColors=palettesWave[i].slice()">{{name}}</MobileAction></view>
          <view class="kit-wave-picks"><view v-for="(color,i) in waveColors" :key="i" class="kit-swatch" :style="{background:color}"><WavePicker :index="i"/></view></view>
          <MobileAction id="custom-wave" class="sample-btn" glass-material="clear" @click="playWave">{{turned?'Play it back':'Play'}}</MobileAction>
          <view>{{turned?'Page two':'Page one'}}</view>
          <view class="kit-wave-code">sweepPage({ ...sweepFrom(button, '{{direction}}'), colors: {{waveColors.join()===palettesWave[0].join()?'null':waveCode}}, work, change })</view>
        </view>
        <MobileGlassToolbar v-else-if="example==='glass-button-group-basic'||example==='glass-dropdown-menu-group'" label="Message" class="kit-mail">
          <MobileGlassButtonGroup v-for="group in mailGroups" :key="group[0].id" material="clear" :items="group" size="md" :label="group[0].label" />
          <MobileGlassMenu v-if="example==='glass-dropdown-menu-group'" mode="dropdown" over="center" icon-only tinted label="More" trigger-id="drop-more" :items="moreActions"><template #trigger><MobileGlassIcon name="menu" glyph="Ellipsis" size="18px"/></template></MobileGlassMenu>
          <MobileGlassMenu v-else mode="menu" tinted label="More" align="end" trigger-id="mail-more" :items="moreActions" />
        </MobileGlassToolbar>
        <MobileGlassMenu v-else-if="example==='glass-menu-basic'" mode="menu" label="More" trigger-id="library-more" :items="library" />
        <MobileGlassAccordion v-else-if="example==='glass-accordion-tiles'" tiles v-model="faq" :items="questions" />
        <MobileGlassAccordion v-else-if="example==='glass-accordion-basic'" v-model="pillar" :items="pillars" />
        <view v-else-if="example==='glass-slide-to-confirm-compact'" class="kit-send">
          <MobileSlideConfirm :direct="!demoProps.releaseOnly" track-id="send-message" size="xl" label="Send" idle-label="Send" ready-label="Send" pending-label="Sending" success-label="Sent"
            :busy="sending" :done="sent" :disabled="sent" @confirm="sendSample" />
        </view>
        <template v-else-if="example==='glass-dialog-basic'">
          <MobileAction class="kit-open" data-mobile-popup="grow" @click="draft=board;editing=true">
            <MobileIcon name="pencil" size="18px" />{{ board }}
          </MobileAction>
          <MobileConfirmDialog v-model="editing" title="Rename Board" message="Everyone on the team will see the new name."
            cancel-text="Cancel" confirm-text="Save" :destructive="false" :confirm-disabled="!draft.trim()" @confirm="board=draft.trim()">
            <input aria-label="Board name" v-model="draft" class="kit-title" />
          </MobileConfirmDialog>
        </template>
        <template v-else-if="example==='glass-toast-basic'">
          <MobileAction class="kit-open" data-mobile-popup="grow" @click="notify">
            <MobileIcon name="notice" size="18px" />Notify
          </MobileAction>
          <MobileGlassToast v-model="notice" :sequence="sequence" less-label="Show less" clear-label="Clear" title="Notifications" align="end" :description="details" :action-label="retryLabel" />
        </template>
        <view v-else-if="example==='glass-sweep-basic'" class="deploy kit-tickets" :class="{paid}">
          <text class="kit-total">{{ paid ? 'Paid' : '$48.00' }}</text>
          <MobileGlassActionButton id="ticket-pay" label="Pay now" pending-label="Paying" success-label="Paid" :pending="paying" :success="paid" @action="paySample" />
          <MobileAction v-if="paid" class="restart" variant="link" @click="paid=false">Back to the order</MobileAction>
          <text v-else class="kit-copy">Two tickets, Friday at 20:00</text>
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
        <MobileGlassMenu v-else-if="example==='glass-dropdown-menu-basic'" mode="dropdown" over="center" trigger-id="glass-drop" label="Options" :items="actions" />
        <MobileGlassMenu v-else-if="example==='glass-popover-basic'" mode="popover" trigger-id="glass-pop" :label="reminder" :items="reminders" panel-title="Remind me"
          description="We will send one notification, then leave you alone." @select="remind" />
        <MobileGlassSearch v-else-if="example==='glass-search-basic'" v-model="find" name="glass-find" label="Search" :limit="3"
          :placeholder="opened ? 'Opened '+opened+'. Search again' : 'Search'" :layers="searchLayers" @select="openResult" />
        <GlassTabBar v-else-if="example==='glass-tab-bar-basic'" music label="Music library" />
        <view v-else-if="example==='glass-tab-bar-lens'" class="kit-lenses">
          <GlassTabBar label="Frosted lens" />
          <GlassTabBar liquid label="Liquid lens" />
        </view>
        <MobileField v-else-if="example==='glass-select-search'" class="speed" field="glass-cities" label="City">
          <MobileSelect field="glass-cities" label="City" anchored pill :options="glassCities" v-model="city"
            placeholder="Choose a city" search-placeholder="Search cities" empty-label="No city found" :clearable="false" />
        </MobileField>
        <MobileField v-else-if="example==='glass-select-basic'" class="speed" field="glass-city" label="Delivery">
          <MobileSelect field="glass-city" label="Delivery" anchored pill :options="speeds" v-model="delivery"
            placeholder="Choose a speed" clear-label="Clear delivery" />
        </MobileField>
        <view v-else class="subscription">
          <MobileField field="glass-name" v-model="email" label="Email" placeholder="you@example.com" :error="message"
            @update:model-value="message='';subscribed=false">
            <template #leading><MobileGlassIcon name="message" glyph="Mail01" size="18px"/></template>
          </MobileField>
          <MobileAction tone="primary" class="subscribe" @click="subscribe">{{ subscribed?'Subscribed':'Subscribe' }}</MobileAction>
        </view>
      </template>
    </view>
</template>
<style scoped>
.paired { display:flex;position:relative;isolation:isolate;align-items:center;justify-content:center;min-height:560px;box-sizing:border-box;padding:20px;width:100%;overflow:hidden;background:#f1f1f3;color:#171717;font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue","Noto Sans",Arial,sans-serif; }
.checklist,.sliders { display:flex;flex-direction:column;font-size:13px;line-height:20px;font-weight:500; }
.checklist :deep(.mobile-checkbox) { justify-content:flex-start;--mobile-checkbox-gap:12px;--mobile-checkbox-min-height:38px;font:inherit;color:inherit; }
.checkbox-colors .checklist :deep(.mobile-checkbox) { --mobile-checkbox-min-height:42px; }
/* Only the palette demo overrides the workbench's dark contrast preset. */
.paired .checklist :deep(.mobile-checkbox[aria-checked] .mobile-checkbox__indicator) {
  --glass-checked: var(--demo-check) !important;
}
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
.colors :deep(.glass-setting__description) {color:#737373;}
.tinted,.deploy,.distance,.badge-month { display:flex;flex-direction:column;align-items:center; }
.tinted { gap:40px; }
.kit-reel { display:flex;flex-direction:column;gap:20px;align-items:center;width:100%; }
.kit-reel__buttons { display:flex;flex-wrap:wrap;gap:8px;justify-content:center; }
.glass-toast-types .grid,.glass-toast-custom .grid,.glass-dialog-alert .grid,.glass-dialog-stack .grid,.glass-dropdown-menu-group .grid,.glass-menu-options .grid,.glass-sweep-options .grid,.glass-button-group-basic .grid,.glass-menu-basic .grid,.glass-dialog-basic .grid,.glass-toast-basic .grid,.glass-sweep-basic .grid,.glass-accordion-basic .grid { top:50%; }
.glass-slide-to-confirm-compact .grid,.glass-carousel-basic .grid { display:none; }
.kit-mail { flex-shrink:0; }
.kit-mail :deep(.glass-buttons--md .glass-buttons__item.mobile-action:not(.glass-buttons__item--reveal)) {
  position:relative; width:32px;height:32px;min-height:32px;padding:0;
}
.glass-dropdown-menu-group .kit-mail :deep(.glass-buttons--md:first-child .glass-buttons__item.mobile-action) { width:44px; }
.kit-mail :deep(.glass-menu) {
  padding:4px; border-radius:24px; background:#fff; box-shadow:var(--lens-rim),0 3px 10px var(--glass-shade,#12142817);
}
.kit-mail :deep(.glass-menu__trigger.mobile-action) {
  position:relative; min-height:32px;height:32px;width:44px; padding:0; color:#171717; background-color:white;
}
.kit-mail :deep(.glass-buttons__item.mobile-action::after),.kit-mail :deep(.glass-menu__trigger.mobile-action::after) {
  content:""; position:absolute; inset:-6px 0; border:0;
}
.kit-send { width:256px;--slide-bleed:clamp(0px,50vw - 128px,64px);--mobile-workspace-accent:#3291ff;--mobile-workspace-on-accent:white; }
.kit-open.mobile-action { position:relative;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 24px;min-height:48px;border-radius:999px;font-size:15px;font-weight:600; }
.kit-title { margin-top:0;border-radius:999px;height:48px;background:color-mix(in srgb,currentColor 8%,transparent);padding:0 20px; }
.kit-tickets { --mobile-workspace-accent:#171717; font-weight:400; }
.kit-tickets.paid { --mobile-workspace-accent:#30d158;--mobile-workspace-on-accent:#141414; }
.kit-tickets :deep(.glass-action:not(.glass-action--merged) .glass-action__drop) { rotate:-90deg; }
.paired { --plate:#171717;--inverse:white;--paper:white;--note:#525252; }
.mobile-appearance-dark .paired { --plate:white;--inverse:#171717;--paper:#262626;--note:#a1a1a1; }
.kit-reset,.kit-apps,.kit-dock,.kit-tier,.kit-plan,.kit-swatch { display:flex;align-items:center;justify-content:center; }
.kit-reset { flex-wrap:wrap;gap:20px 32px;--mobile-workspace-on-accent:white;--mobile-type-body:15px; }
.kit-reset :deep(.glass-action) { --mobile-workspace-accent:#155dfc; width:max-content;max-width:100%;color:white; }
.kit-reset :deep(.glass-action:last-child) { --mobile-workspace-accent:#ec003f; }
.kit-colors,.kit-plans { display:grid;gap:8px;width:100%; }
.kit-colors { grid-template-columns:repeat(3,minmax(0,1fr)); }
.kit-colors .kit-swatch { justify-content:flex-start; position:relative;flex-direction:column;gap:16px;border-radius:24px;padding:28px 16px;background:var(--paper);color:var(--note);font:12px/16px ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace; }
.kit-swatch :deep(.glass-badge) { align-self:center;font-family:"Segoe UI",sans-serif; }
.kit-plan { position:relative;gap:16px;border-radius:16px;background:var(--paper);padding:16px 20px;font-weight:600; }
.kit-tier { justify-content:flex-start;gap:10px;font-size:17px;letter-spacing:-.025em; }
.kit-tier .kit-popular { align-self:center;width:72px;--mobile-workspace-accent:#7f22fe;--mobile-workspace-on-accent:white; }
.kit-note { margin-top:2px;font-size:14px;font-weight:400;line-height:20px;color:#737373; }
.kit-apps { flex-wrap:wrap;gap:40px;text-align:center; }
.kit-app { position:relative;width:112px;height:112px;margin-bottom:12px; }
.kit-app>[data-glass-decor] { position:absolute;inset:0;border-radius:30px; }
.kit-app :deep(.glass-badge) { position:absolute;top:-8px;right:-12px; }
.kit-dock { padding:8px;gap:6px;border-radius:100px;background:var(--paper); }
.kit-item.mobile-action { position:relative;height:56px;width:56px;display:flex;align-items:center;justify-content:center;overflow:visible;padding:0;color:#737373;border-radius:50%; }
.kit-item.mobile-action:first-child { background:var(--plate);color:var(--inverse); }
.kit-dock .kit-store { position:absolute;top:-12px;left:32px;--mobile-workspace-accent:#ff6900;--mobile-workspace-on-accent:white; }
@media (max-width:359px) { .kit-dock .kit-store { left:16px; } }
.kit-product { position:relative;width:min(100%,320px); }
.kit-cover,.kit-cover :deep(uni-view) { display:grid;place-items:center;border-radius:50%; }
.kit-cover { aspect-ratio:4/3;border-radius:28px;background:#ffd60a; }
.kit-cover>uni-view { background:#171717;width:160px;height:160px; }
.kit-cover>uni-view>uni-view { background:#ff375f;width:56px;height:56px; }
.kit-cover>uni-view>uni-view>uni-view { background:#ffd60a;width:8px;height:8px; }
.kit-price { display:flex;align-items:baseline;justify-content:space-between;margin-top:16px;padding:0 4px;font-size:17px;letter-spacing:-.025em;font-weight:600; }
.kit-product .kit-sale { position:absolute;top:-10px;right:-10px;--mobile-workspace-accent:#ec003f;--mobile-workspace-on-accent:white; }
.kit-ticket { position:relative;isolation:isolate;overflow:hidden;width:100%;border-radius:32px;padding:144px 28px 28px;color:white;font-size:24px;line-height:32px;font-weight:600; }
.kit-ticket>uni-view:nth-child(2) { letter-spacing:-.025em; }
.kit-bands { position:absolute;inset:0;display:flex;z-index:-1; }
.kit-ticket .kit-sold { position:absolute;top:20px;left:20px;width:96px;--mobile-workspace-accent:black;--mobile-workspace-on-accent:white; }
.glass-carousel-basic { padding:0 20px; }
.glass-carousel-vertical :deep(.glass-carousel) { margin:0; width:100%; max-width:392px; }
.glass-carousel-vertical .kit-fruit { aspect-ratio:auto; height:calc(100% - 44px); }
.kit-tools,.kit-layout { display:flex; align-items:center; gap:32px; max-width:100%; --mobile-type-name:14px; --mobile-workspace-muted:#737373; }
.kit-layout { flex-direction:column; width:min(288px,100%); }
.kit-layout-preview { width:min(288px,100%); height:120px; display:grid; gap:8px; }
.kit-layout-preview.layout-grid { position:static; grid-template-columns:repeat(3,1fr); background:none; opacity:1; mask:none; }
.kit-layout-preview>* { background:rgb(0 0 0/.1); border-radius:8px; }
.kit-hint { box-sizing:border-box; width:176px; padding:16px; border-radius:16px; background:rgb(0 0 0/.04); font-weight:600; line-height:20px; }
.kit-hint>*+* { color:#737373; margin-top:4px; font-size:12px; font-weight:400; line-height:1.625; }
.kit-map { display:flex; width:100%; height:320px; border-radius:24px; position:relative; justify-content:flex-end; align-items:center; padding-right:32px;
  background:linear-gradient(#fff,#fff) 0 144px/100% 20px,linear-gradient(#fff,#fff) right 64px top/20px 100%,linear-gradient(#00bcff,#00bcff) top right/224px 112px,linear-gradient(#00d492,#00d492) bottom right 96px/160px 144px,#e7e5e4; background-repeat:no-repeat; }
.kit-map::after { content:''; position:absolute; inset:0; pointer-events:none;
  background:linear-gradient(var(--street,#fff),var(--street,#fff)) 0 144px/100% 20px no-repeat,linear-gradient(var(--street,#fff),var(--street,#fff)) right 64px top/20px 100% no-repeat; }
.kit-map :deep(.glass-buttons) { position:relative; z-index:1; }
.kit-stone { position:absolute; left:32px; top:32px; width:160px; height:96px; background:#d6d3d1; border-radius:12px; }
.kit-stone.lower,.kit-stone.amber { top:auto; bottom:32px; height:112px; width:112px; }
.kit-stone.amber { left:176px; width:96px; background:#ffd230; }
.kit-zoom { position:absolute; left:48px; top:48px; color:#79716b; font-weight:600; }
.kit-split { display:grid; gap:40px; }
.kit-split>uni-view { display:flex; gap:16px; justify-content:center; flex-wrap:wrap; }
.mobile-appearance-dark .kit-tools, .mobile-appearance-dark .kit-layout { --mobile-workspace-muted:#a1a1a1; }
.mobile-appearance-dark .kit-hint { background:#ffffff0f; }
.mobile-appearance-dark .kit-hint>*+* { color:#a1a1a1; }
.mobile-appearance-dark .kit-map { --street:#57534d; background-color:#292524; background-image:linear-gradient(#57534d,#57534d),linear-gradient(#57534d,#57534d),linear-gradient(#0069a8,#0069a8),linear-gradient(#007a55,#007a55); }
.mobile-appearance-dark .kit-stone { background:#44403b; }
.mobile-appearance-dark .kit-stone.amber { background:#e17100; }
.mobile-appearance-dark .kit-zoom { color:#a6a09b; }
.mobile-appearance-dark .kit-layout-preview>* { background:#ffffff1a; }

@media(max-width:359px){ .kit-tools{gap:12px} .kit-hint{width:150px} }
.glass-accordion-basic .grid { grid-template-columns:repeat(15,40px);top:calc(50% + 12px); }
.glass-accordion-tiles .grid,.glass-menu-sides .grid,.glass-dropdown-menu-stretch .grid { top:50%; }
/* Reference demo uses a 34rem host. The control keeps its position while
   the list changes height. App containers choose their own available height. */
.glass-accordion-basic { padding:24px 36px 0; height:560px; font-weight:400; }
.glass-accordion-basic :deep(.glass-fold) { height:544px; }
.glass-accordion-basic :deep(.glass-fold__close) { top:16px; }
.kit-widgets { position:relative;isolation:isolate;overflow:hidden;width:100%;border-radius:24px;display:flex;justify-content:center;padding:40px 12px;box-sizing:border-box; }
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
.kit-cal>uni-view { margin-top:4px;color:#ff375f;font-size:10px;letter-spacing:.025em;line-height:1.5; }
.kit-device { display:flex;align-items:center;gap:4px;line-height:1; }
.kit-progress { background:color-mix(in srgb,currentColor 15%,transparent);height:4px;border-radius:8px;margin-top:6px; }
.kit-progress>* { height:100%;border-radius:8px; }
.kit-widget-grid .kit-record { line-height:1.5; grid-column:span 2;display:flex;flex-direction:row;align-items:center;gap:14px;padding:14px; }
.kit-vinyl { width:72px;height:72px;border-radius:16px;background:radial-gradient(circle at 30% 30%,#ffd60a 0 22%,transparent 23%),linear-gradient(135deg,#ff375f,#5e5ce6); }
.kit-clock,.kit-custom,.kit-wave { display:flex;flex-direction:column;align-items:center;width:100%;gap:12px;text-align:center; }
.kit-clock { gap:32px; }
.kit-wake { display:flex;gap:8px;align-items:center;justify-content:center;color:var(--note);font-size:18px; }
.kit-time { font-size:72px;line-height:1;font-weight:600;letter-spacing:-.025em;margin-top:4px;font-variant-numeric:tabular-nums; }
.kit-alarm { position:relative;width:min(100%,288px);--mobile-workspace-accent:var(--plate); }
.kit-alarm .kit-snooze,.kit-orange { width:100%;height:96px;border-radius:48px; }
.kit-alarm .kit-snooze { margin-bottom:12px;font-size:20px;font-weight:600;display:flex;align-items:center;justify-content:center;color:white;background:transparent; }
.kit-orange { position:absolute;inset:0;background:#ff6900; }
.kit-square { width:28px;height:28px;border-radius:6px;background:#171717; }
.kit-album { transform:translateZ(0);overflow:hidden;position:relative;isolation:isolate;display:flex;align-items:flex-end;justify-content:center;height:416px;box-sizing:border-box;width:100%;border-radius:28px;background:var(--paper);padding-bottom:32px; }
.kit-photos { position:absolute;inset:20px;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:auto 1fr 1fr;gap:12px;z-index:-1; }
.kit-album :deep(.mobile-confirm.mobile-confirm--glass) { width:calc(100cqw - 32px);max-width:448px;background:rgb(255 255 255 / 60%) !important;backdrop-filter:blur(8px) saturate(210%) brightness(1.38) !important; }
.kit-album { container-type:inline-size; }
.mobile-appearance-dark .kit-album { background:#171717; }
.mobile-appearance-dark .kit-album :deep(.mobile-confirm.mobile-confirm--glass) { background:rgb(0 0 0 / 50%) !important;backdrop-filter:blur(8px) saturate(160%) brightness(1.38) !important; }
.kit-photos>* { border-radius:16px; }
.kit-photos>*:first-child { grid-column:span 4;display:flex;justify-content:space-between;padding:0 4px 4px;font-size:18px;line-height:28px;font-weight:600; }
.kit-photos uni-text { font-size:14px;font-weight:400;opacity:.6; }
.kit-stack { width:100%;display:flex;flex-direction:column-reverse;gap:10px; }
.kit-stack .mobile-action { width:100%; display:flex; align-items:center; justify-content:center; }
.kit-trash { margin:0 8px 6px;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,currentColor 8%,transparent); }
/* Upstream uses a 16px root, Uni H5 scales rem with the viewport. */
.glass-menu-sides { min-height:584px; }
.kit-sides { display:grid;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(3,48px);gap:8px; }
.kit-sides>*:first-child { grid-area:1/2; }
.kit-sides>*:nth-child(2) { grid-area:2/1; }
.kit-sides>*:nth-child(3) { grid-area:2/3; }
.kit-sides>*:last-child { grid-area:3/2; }
.glass-menu-options :deep(.glass-menu__trigger.mobile-action) { font-weight:500;font-size:15px;padding-inline:20px; }
.kit-types,.kit-wave-colors,.kit-wave-picks { display:flex;flex-wrap:wrap;gap:12px;justify-content:center; }
.kit-initial { flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;font-size:12px;font-weight:600;color:white; }
.kit-wave-colors { width:208px;gap:4px; }
.kit-wave-colors .mobile-action { font-weight:500; line-height:16px; color:var(--note);background:rgb(0 0 0 / 5%);padding:0 12px;border-radius:16px;height:28px;font-size:12px; }
.kit-wave-colors .mobile-action[aria-pressed=true] { background:var(--plate);color:var(--inverse); }
.kit-wave :deep(.mobile-segmented.mobile-segmented--fit .mobile-segmented__option) {
  padding:0 12px !important;font-size:12px !important;min-height:28px !important;min-width:0;white-space:nowrap;font-weight:500 !important;
}
.kit-wave :deep(.mobile-segmented__label) { white-space:nowrap; }
.kit-wave-picks { gap:8px; }
.kit-wave-picks .kit-swatch { position:relative;width:36px;height:36px;overflow:hidden;border-radius:50%;padding:0;border:0; }
.kit-wave .sample-btn { margin-block:12px 12px; }
.kit-wave { line-height:20px;transform:translateY(-38px); --mobile-workspace-muted:#737373; }
.mobile-appearance-dark .kit-wave { --mobile-workspace-muted:#a1a1a1; }
.kit-wave-code { max-width:calc(100% - 32px);overflow-wrap:anywhere;color:var(--note);font:12px/16px ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace; }
.mobile-appearance-dark .kit-wave-colors .mobile-action:not([aria-pressed=true]) { background:rgb(255 255 255 / 8%); }
.glass-dialog-inline,.glass-dialog-stack,.glass-dialog-alert,.glass-dialog-basic { --mobile-workspace-ink:#171717; --mobile-workspace-muted:rgb(23 23 23 / 70%); --mobile-workspace-accent:#0088ff; --mobile-dialog-danger:#ff383c; --mobile-workspace-on-accent:white; --mobile-type-body:15px; --mobile-type-subtitle:17px; font-weight:400; }
.mobile-appearance-dark :is(.glass-dialog-inline,.glass-dialog-stack,.glass-dialog-alert,.glass-dialog-basic) { --mobile-workspace-ink:#fafafa; --mobile-workspace-muted:rgb(250 250 250 / 70%); --mobile-workspace-accent:#0091ff; --mobile-dialog-danger:#ff4245; }
.kit-total { font-size:36px;line-height:40px;font-weight:600;letter-spacing:-.025em; }
.kit-copy,.kit-tickets .restart { height:40px;line-height:20px; }
.kit-tickets.deploy { --mobile-workspace-accent:#171717; }
.kit-tickets.deploy.paid { --mobile-workspace-accent:#30d158; }
.deploy .restart.mobile-action { position:relative; gap:6px; padding-inline:0; }
.deploy .restart.mobile-action::after { content:""; position:absolute; inset:-12px -8px; border:0; }
.deploy :deep(.glass-action) { width:max-content;max-width:100%; }
.kit-tickets.paid .restart { text-decoration:underline; padding:0; align-items:flex-start; }
.kit-open.mobile-action { padding-inline:25px; }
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
.mobile-appearance-dark .kit-tickets:not(.paid) {--mobile-workspace-accent:white;--mobile-workspace-on-accent:#171717}
.mobile-appearance-dark .kit-sub {color:#a3a3a3}
.kit-reel { font-weight:400; }
.kit-reel__result { height:20px;line-height:20px;color:#737373;font-variant-numeric:tabular-nums; }
.mobile-appearance-dark .kit-reel__result { color:#a3a3a3; }
.kit-reel .sample-btn.preset0 { background:#ff6900; }

.kit-reel .sample-btn.preset2 { background:#9810fa; }
.tinted-row { display:flex;justify-content:center;flex-wrap:wrap;align-items:center;gap:12px; }
.sample-btn.mobile-action { border-radius:999px;min-height:48px;padding:0 24px;line-height:1.5;font-size:15px;font-weight:600;color:white; }
.sample-btn.mobile-action { display:inline-flex;align-items:center;justify-content:center;gap:8px;flex:none;text-decoration:none;box-sizing:border-box;white-space:nowrap; }
.sample-btn[data-material="clear"] { border:1px solid transparent;color:var(--plate);background:transparent; }
.sample-btn[data-material="clear"]:not([data-glass-paint]) { background:var(--paper); }
.sample-btn.s3 { gap:10px; }
.sample-btn.violet { background:#7f22fe; }
.sample-btn.square { width:48px;padding:0; }
.sample-btn.amber { color:#0a0a0a;background:#fe9a00; }
.kit-link { text-align:center; }
.kit-link>uni-view:first-child { font-size:30px;line-height:36px;font-weight:600;letter-spacing:-.025em; }
.kit-link>uni-view+uni-view { font-size:16px;font-weight:400;margin:8px 0 24px;color:var(--note); }
.kit-props { width:100%; }
.kit-props>uni-view:nth-child(odd) { font:12px/16px Consolas,monospace;color:var(--note);margin-bottom:12px; }
.kit-props>uni-view:nth-child(even) { display:flex;flex-wrap:wrap;gap:10px;align-items:center; }
.kit-props>uni-view:nth-child(even):not(:last-child) { margin-bottom:40px; }
.kit-tint { position:relative; }
.kit-tint .sample-btn { padding:0;width:80px; }
.kit-tint>uni-view { position:absolute;top:-8px;left:8px;width:64px;height:64px;border-radius:50%;background:#ff6b35; }
.kit-round { display:flex;flex-wrap:wrap;align-items:center;justify-content:center;position:relative;width:100%;height:288px;gap:16px; }
.kit-round .grid { top:50%; }
.glass-button-corners .sample-btn { border-radius:16px; }
.kit-stripes,.kit-ticks { position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;z-index:-1; }
.kit-stripes>* { height:1px;background:currentColor;opacity:.1; }
.kit-ticks { left:50%;width:481px;transform:translateX(-50%);flex-direction:row;align-items:center; }
.kit-ticks>* { width:1px;background:color-mix(in srgb,currentColor 15%,transparent); }
.kit-poster { display:flex;flex-direction:column;justify-content:flex-end;position:relative;isolation:isolate;overflow:hidden;background:#0b1030;color:white;box-sizing:border-box;width:100%;height:384px;border-radius:24px;padding:32px;font-weight:600; }
.kit-poster>uni-view:nth-child(2){ font-size:12px;letter-spacing:.18em;opacity:.7; }
.kit-poster>uni-view:nth-child(3){ font-size:36px;line-height:1.05;letter-spacing:-.025em;margin-top:8px; }
.kit-poster>uni-view:last-child { display:flex;flex-wrap:wrap;gap:12px;margin-top:24px; }
.kit-poster .sample-btn { color:white; }
.kit-lights { position:absolute;z-index:-1;inset:0; }
.kit-lights>* { position:absolute;border-radius:50%; }
.kit-lights>*:first-child { background:#22d3ee;top:-96px;left:-64px;width:320px;height:320px; }
.kit-lights>*:nth-child(2) { background:#a855f7;top:-128px;right:16px;width:288px;height:288px; }
.kit-lights>*:nth-child(3) { background:#ec4899;right:-80px;bottom:-112px;width:384px;height:384px; }
.kit-lights>*:nth-child(4) { background:#1d4ed8;bottom:-160px;left:96px;width:320px;height:320px; }
.kit-lights>*:last-child { inset:0;border-radius:0;background:#00000059; }
.sample-btn.Continue { background-color:#155dfc; }
.sample-btn.Publish { background-color:#171717; }
.sample-btn.Delete { background-color:#ec003f; }
.sample-btn.Cancel { background-color:white;color:#171717;border:1px solid rgb(0 0 0 / 15%); }
.sample-btn.emerald { background-color:#009966; }
.sample-btn.s0 { min-height:32px;font-size:13px;padding:0 16px; }
.sample-btn.s1 { min-height:40px;font-size:14px;padding:0 20px; }
.sample-btn.s3 { min-height:64px;font-size:18px;padding:0 32px; }
.mobile-appearance-dark .sample-btn.Publish {background-color:white;color:#171717}
.deploy { gap:24px;--mobile-workspace-accent:#0a6cff;--mobile-workspace-on-accent:white;--mobile-type-body:15px; }
.kit-copy,.restart.mobile-action { color:var(--note);font-size:14px;font-weight:400;min-height:20px; }
.distance { width:min(100%,310px); }
.distance-note { margin:8px 0 32px;font-weight:400;font-size:14px;line-height:20px;color:#737373; }
.distance :deep(.glass-counter__drums),.distance :deep(.glass-counter__digit) { font-size:60px;line-height:60px;font-weight:600;letter-spacing:-.025em; }
.distance :deep(.glass-counter__unit) { font-size:24px;font-weight:500; }
.distance { --mobile-type-name:14px; --mobile-workspace-muted:#737373; }
.badge-month { position:relative;align-items:flex-start;width:min(100%,320px);padding:24px;box-sizing:border-box;border-radius:28px;border:1px solid #73737355;line-height:1.625;font-weight:400; }
.month { font-size:24px;line-height:32px;margin-bottom:8px; }
.badge-month .month-label { position:absolute;top:-10px;right:-10px;--mobile-workspace-accent:#f54900;--mobile-workspace-on-accent:white; }
.grid { position:absolute;left:50%;top:calc(50% + 14px);transform:translate(-50%,-50%);z-index:-1;display:grid;grid-template-columns:repeat(13,40px);pointer-events:none; }
.cell { height:40px;border-top:1px solid rgb(0 0 0 / 10%);border-left:1px solid rgb(0 0 0 / 10%);box-sizing:border-box; }
.kit-lenses { width:100%;display:flex;flex-direction:column;align-items:center;gap:56px; }
.glass-select-search.paired { align-items:flex-start;padding-top:60px;min-height:584px; }
.glass-select-search .grid,.glass-tab-bar-basic .grid { top:50%; }
.speed { width:256px;max-width:100%; }
.paired :deep(.mobile-field) { margin:0; }
.paired :deep(.mobile-field__label) { margin:0;line-height:20px; }
.subscription { width:100%;display:flex;flex-direction:column;gap:8px;position:relative; }
.glass-dropdown-menu-basic .grid,.glass-popover-basic .grid,.glass-search-basic .grid { top:50%; }
.glass-search-basic.paired { overflow:clip; }
.glass-search-basic .glass-search { width:100%;position:absolute;top:calc(50% - 24px);max-width:calc(100% - 40px); }
.glass-input-basic .grid { top:calc(50% - 28px); }
.subscription :deep(.mobile-field__label) { position:absolute;bottom:calc(100% + 8px);left:16px; }
.subscribe { background:#007aff;color:white;--mobile-workspace-accent:#007aff;border-radius:24px;align-self:center;min-height:48px;padding:0 24px;font-weight:600;font-size:15px; }
.marquee { position:absolute;inset:0 20px;display:flex;flex-direction:column;justify-content:center;gap:12px;overflow:hidden;mask-image:linear-gradient(to right,transparent,black 10%,black 90%,transparent);pointer-events:none;z-index:-1; }
.strip { display:flex;width:max-content;animation:roll 40s linear infinite; }
.strip+.strip { animation-direction:reverse;animation-duration:48s; }
@keyframes roll { to { transform:translateX(-50%); } }
.pill { width:96px;height:48px;margin-right:12px;border-radius:24px; }
.weather { width:176px;height:176px;box-sizing:border-box;justify-content:space-between;font-size:13px;font-weight:600; }
.weather text,.weather uni-text { display:block; }
.place { display:flex;align-items:center;gap:4px;line-height:19.5px; }
/* NavigationIcon and CloudIcon, Hugeicons Free 4.5.0, see HUGEICONS-LICENSE.md. */
.plane { width:10px;height:10px;background:currentColor;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M15.8353 4.29256L8.34527 7.32048C4.79302 8.75652 3.0169 9.47453 3.00021 10.459C2.99809 10.5846 3.01186 10.7098 3.04121 10.8319C3.2714 11.7893 5.16111 12.1042 8.94051 12.7341C9.85191 12.886 10.3076 12.962 10.6276 13.2454C10.6725 13.2852 10.715 13.3277 10.7548 13.3726C11.0382 13.6925 11.1141 14.1482 11.266 15.0597C11.8959 18.8389 12.2109 20.7286 13.1682 20.9588C13.2902 20.9881 13.4156 21.0019 13.5411 20.9998C14.5256 20.9831 15.2435 19.207 16.6795 15.6549L19.7074 8.16477C20.8293 5.38967 21.3902 4.00211 20.6941 3.30595C19.9979 2.60978 18.6104 3.17071 15.8353 4.29256Z' stroke='black' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/contain no-repeat; }
.sky { width:16px;height:16px;margin-bottom:4px;background:currentColor;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M17.4776 10.0001C17.485 10 17.4925 10 17.5 10C19.9853 10 22 12.0147 22 14.5C22 16.9853 19.9853 19 17.5 19H7C4.23858 19 2 16.7614 2 14C2 11.4003 3.98398 9.26407 6.52042 9.0227M17.4776 10.0001C17.4924 9.83536 17.5 9.66856 17.5 9.5C17.5 6.46243 15.0376 4 12 4C9.12324 4 6.76233 6.20862 6.52042 9.0227M17.4776 10.0001C17.3753 11.1345 16.9286 12.1696 16.2428 13M6.52042 9.0227C6.67826 9.00768 6.83823 9 7 9C8.12582 9 9.16474 9.37209 10.0005 10' stroke='black' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/contain no-repeat; }
.temp { margin-top:2px;font-size:44px;line-height:1;letter-spacing:-.04em;font-weight:300; }
.forecast { font-size:12px;line-height:1.375; }
.mobile-appearance-dark .paired {background:#121315;color:white}
.mobile-appearance-dark .cell {border-color:#ffffff1a}
.mobile-appearance-dark .subscribe {--mobile-workspace-accent:#0a84ff;background:#0a84ff}
@media(prefers-reduced-motion:reduce){.strip{animation:none}}
</style>
