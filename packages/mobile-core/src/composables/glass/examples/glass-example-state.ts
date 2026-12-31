// Shared interactive fixtures from bilalgursen/liquid-glass src/docs/demos (MIT).
// See vendor/liquid-glass/LICENSE. No business data or network actions.
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { useGlassSweep } from '../glass-sweep'

export const spans = ['day','week','month','year'].map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}))
export const pillars = [
  { id: 'shahada', title: 'Shahada', separator:'. ', content: 'The testimony that there is no god but Allah, and that Muhammad is His messenger.' },
  { id: 'salah', title: 'Salah', separator:'. ', content: 'Five prayers a day, at dawn, noon, afternoon, sunset and night, facing the Kaaba.' },
  { id: 'zakat', title: 'Zakat', separator:'. ', content: 'One fortieth of the savings held for a year, given to those in need.' },
  { id: 'sawm', title: 'Sawm', separator:'. ', content: 'The fast of Ramadan: no food or drink from dawn until sunset, for a month.' },
  { id: 'hajj', title: 'Hajj', separator:'. ', content: 'The pilgrimage to Mecca, once in a lifetime for those who are able to make it.' },
]
export const palettes = [["#F6EDDC","#EADCC2","#FBF7EC"],["#B5302F","#9E2828","#CC4A45"],["#CFE5EE","#B9D5E1","#E8F3F7"],["#26262A","#1B1B1D","#3A3A3F"],["#F4D58D","#E8C26E","#FAE6B4"],["#0F3D26","#0B301E","#1B5236"],["#F7CFCB","#EFBAB5","#FBE3E0"]]
export const fruit = palettes.map((_,i)=>({id:String(i),label:'Watermelon'}))
export const seeds=[[23.7,24],[34.2,45],[48.5,52.5],[62.8,45],[73.3,24],[37.8,17],[48.5,25.5],[59.2,17]]
export const library=[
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
export const moreActions=['Mark as read','Add label','Mute thread','Delete'].map((label,i)=>({id:label,label,glyph:(['MailOpen','Tag01','BellOff','Delete02'] as const)[i],icon:(['message','flag','notice','trash3'] as const)[i],destructive:label==='Delete'}))
export const sizes = ['sm','md','lg'] as const
export const questions = [{"id":"hours","title":"When does the fast begin and end?","content":"It begins at dawn, with the call to the fajr prayer, and ends at sunset, with the call to maghrib."},{"id":"excused","title":"Who may leave the fast?","content":"The sick and the traveller may leave it and make up the days later. Those who cannot fast at all feed a person in need for each day."},{"id":"fitr","title":"What is zakat al-fitr?","content":"A small charity given for every member of the household before the Eid prayer, so that no one goes without on the day of Eid."},{"id":"zakat","title":"How is zakat worked out?","content":"One fortieth of the savings above the nisab that have been held for a lunar year."}]
export const dockIcons = ['Home01','Search01','Library','ShoppingBag01'] as const
export const badges = [
  ['Open','bg-emerald-600','#009966','#a7f3d0'],['Sale','bg-rose-600','#ec003f','#fecdd3'],
  ['Soon','bg-amber-400','#ffb900','#78350f'],['Beta','bg-sky-500','#00a6f4','#e0f2fe'],
  ['Pro','bg-violet-600','#7f22fe','#ddd6fe'],['New','bg-neutral-900','var(--plate)','#f97316']
]
export const apps = [
  ['Notes','#ffd60a','Beta','#171717','#ffd60a'],
  ['Radio','#ff375f','Live','#fff','#ff375f'],
  ['Studio','#0a84ff','Pro','#ffb900','#fff']
]
export const typeSizes = [
  ['Caption', '12px', 'Labels and secondary text'],
  ['Body', '16px', 'Standard paragraph text'],
  ['Title', '24px', 'Section headings'],
]
export const waveOptions = ['Top','Bottom','Left','Right','Button'].map((label,i)=>({label,value:i===4?'center':label.toLowerCase()}))
export const palettesWave = [
  ['#35d6f2','#2f7dff','#5a4bff','#9a4dff'], ['#0d4d1e','#3fae2a','#86d44a','#e4f5dc'],
  ['#18c8ff','#2f6bff','#5b3dff','#19e0c4'], ['#ffc233','#ff7a2f','#ff3d6e','#b45cff'],
  ['#ff5ac8','#ffc233','#30d5ff','#8a5cff'], ['#f0f0f5','#b9bcc8','#f0f0f5','#8f93a3']
]
export const sides=[
  {side:'top',label:'Open above',glyph:'ArrowUp02'}, {side:'left',label:'Open to the left',glyph:'ArrowLeft02'},
  {side:'right',label:'Open to the right',glyph:'ArrowRight02'}, {side:'bottom',label:'Open below',glyph:'ArrowDown02'}
] as const
export const simpleActions=['Rename','Duplicate','Archive'].map(label=>({id:label,label}))
export const gaugeLevels = [
  ['Full', 100, 'Smartphone'], ['Half', 50, 'Headphones'], ['Low', 10, 'SmartWatch01'],
] as const
export const album=['#0a84ff','#ff6b3d','#ffd60a','#30d158','#bf5af2','#ff375f','#64d2ff','#ff9f0a']
// Reference content for the isolated React gallery. These notifications, messages
// and upload transitions never access a business inbox or network service.
const news = [
  ['Event created', 'Friday, June 12 at 10:00', 'Undo'],
  ['Message sent', 'To the whole design team', 'Undo'],
  ['Hollis joined the board', 'They can edit the launch plan', 'Open'],
  ['Invoice sent', 'Inès Moreau · $240.00', 'View'],
]
export const tips = [
  ['Hollis Grant', 'Can you review the draft before noon?', 'HG', '#2563eb'],
  ['Inès Moreau', 'The invoice went out this morning.', 'IM', '#db2777'],
  ['Tomás Rey', 'Lunch at one? The usual place.', 'TR', '#059669'],
]
export const typeSamples = [
  ['Success','Changes saved',''],['Info','A new version is ready','Reload the page to use it.'],
  ['Warning','Storage is almost full',''],['Error','Changes not saved','You are offline. Reconnect, then try again.'],
  ['Promise','Uploading photos…','']
]
const colors = ['Blue','Green','Orange','Pink'].map((label,i)=>({ label, color:['#3291ff','#34c759','#ff9500','#ff2d55'][i] }))
export const actions = [
  { id:'rename', label:'Rename', icon:'pencil', glyph:'Pencil' },
  { id:'duplicate', label:'Duplicate', icon:'files', glyph:'Copy' },
  { id:'share', label:'Share', icon:'send', glyph:'Share08' },
  { id:'delete', label:'Delete', icon:'trash3', glyph:'Delete02', destructive:true }
] as const
export const reminders = [
  { id:'hour', label:'In an hour', icon:'clock', glyph:'AlarmClock' },
  { id:'tonight', label:'Tonight at 8', icon:'time', glyph:'Moon' },
  { id:'tomorrow', label:'Tomorrow morning', icon:'calendar3', glyph:'Sunrise' }
] as const
const lookupWords:Record<string,string[]> = {
  Calendar:['hijri'], 'Prayer times':['salah','adhan'], Qibla:['compass','kaaba'], Quran:['mushaf'],
  'New note':['create','write'], 'Give sadaqah':['charity','donate'], 'Mute for prayer':['silence','quiet'], 'Night mode':['dark']
}
const peopleDetails = ['The first muezzin','Teacher of Yemen','Envoy to Medina','Al-Faruq']
export const searchLayers = [
  ['Apps','Calendar','Maps','Notes','Prayer times','Qibla','Quran'],
  ['Files','Friday khutbah notes.md','Hajj checklist.pdf','Nawawi forty hadith.pdf','Ramadan plan.md','Sirah reading list.md','Zakat sheet.xlsx'],
  ['People','Bilal ibn Rabah','Muadh ibn Jabal','Musab ibn Umayr','Umar ibn al-Khattab'],
  ['Actions','New note','Give sadaqah','Mute for prayer','Night mode']
].map(([label,...items],index)=>({ id:label.toLowerCase(),label, glyph:(['LayoutGrid','Folder01','Users','Zap'] as const)[index],
  items:index===1 && typeof AbortController !== 'undefined' ? [] : items.map((name,i)=>({id:name,label:name,keywords:lookupWords[name],description:index===2?peopleDetails[i]:undefined})),
  search:index!==1 || typeof AbortController === 'undefined' ? undefined : (query:string,signal:AbortSignal)=>new Promise<{id:string;label:string;description:string}[]>(resolve=>{
    const id=setTimeout(()=>resolve(items.filter(name=>name.toLowerCase().includes(query.toLowerCase()))
      .map(name=>({id:name,label:name,description:'Documents'}))),500)
    signal.addEventListener('abort',()=>{clearTimeout(id);resolve([])},{once:true})
  })
}))
export const reelButtons = ['In an hour','Tomorrow, 9:00','Monday, 9:00']
export const speeds = ['Standard','Express','Same day','Pickup (closed today)'].map((name,i)=>({id:String(i+1), name, disabled:i===3}))
export const pills = ['#0a84ff','#ff6b3d','#30d158','#ff375f','#ffd60a','#bf5af2']

// Both galleries key by example. Unmounting a scene releases its timers and
// creates fresh state on the next visit, including notification sequences.
export function useGlassExampleState(example:string) {
  const changeWithSweep = useGlassSweep()
  const city = ref('İzmir')

  let timer:ReturnType<typeof setTimeout>
  const range = ref('week')
  const month = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'][new Date().getMonth()]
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
  let disposed = false
  onBeforeUnmount(()=>{
    disposed = true
    deploymentRun++
    clearTimeout(timer)
  })
  const slide=ref(1), pillar=ref(''), notice=ref(''), board=ref('Spring launch'), draft=ref(''), editing=ref(false)
  const played=ref(false), playing=ref(false), sending=ref(false), sent=ref(false)
  const mailGroups=messageActions.map(group=>group.map(item=>({...item,reveal:example==='glass-button-group-basic',showLabel:example==='glass-dropdown-menu-group' && item.id!=='back'})))
  function sendSample(){
    sending.value=true
    timer=setTimeout(()=>{
      sending.value=false
      sent.value=true
      timer=setTimeout(()=>{sent.value=false},2600)
    },1400)
  }
  function playTransition(){
    if (playing.value || played.value || disposed) return
    playing.value=true
    const work = new Promise<void>(resolve => setTimeout(resolve,600))
    void changeWithSweep('glass-transition',()=>{
      if (disposed) return
      played.value=true
      playing.value=false
    },'center',
      ['#009646','#35ba00','#8ceb5a','#c4ff78'],work)
  }
  const zoomLevel = ref(3)
  const layoutMode = ref('grid')
  const toolMode = ref('select')
  const faq = ref('hours')
  const adding = ref(false), added = ref(false), retrying = ref(false), failed = ref(false)
  let cartTimer:ReturnType<typeof setTimeout>, retryTimer:ReturnType<typeof setTimeout>
  function cart(){
    if (adding.value || added.value || disposed) return
    adding.value=true
    cartTimer=setTimeout(()=>{
      adding.value=false
      added.value=true
      // Match resetAfter: start the hold once the success label has rendered.
      void nextTick(() => {
        if (!disposed) cartTimer=setTimeout(()=>{added.value=false},2400)
      })
    },900)
  }
  function reject(){
    retrying.value=true
    failed.value=false
    retryTimer=setTimeout(()=>{retrying.value=false; failed.value=true},900)
  }
  onBeforeUnmount(()=>{clearTimeout(cartTimer);clearTimeout(retryTimer)})
  const direction = ref<'top'|'bottom'|'left'|'right'|'center'>('top')
  // The four swatches for Kit approximate its shader. Only an explicit Kit
  // selection uses the shader palette, even when edited colours match them.
  const wavePalette = ref<string[] | null>(palettesWave[2].slice())
  const waveColors = computed(() => wavePalette.value ?? palettesWave[0])
  const chosenPalette = computed(() => wavePalette.value === null ? 0 :
    palettesWave.findIndex((set, i) => i > 0 && set.join() === waveColors.value.join()))
  const waveCode = computed(() => wavePalette.value === null ? 'null' : "['" + wavePalette.value.join("', '") + "']")
  function selectPalette(index: number) {
    wavePalette.value = index === 0 ? null : palettesWave[index].slice()
  }
  function setWaveColor(index: number, value: string) {
    wavePalette.value = waveColors.value.map((color, i) => i === index ? value.toLowerCase() : color)
  }
  const turned = ref(false)
  let turning = false
  async function playWave(){
    if (turning) return
    turning = true
    try {
      await changeWithSweep('custom-wave',()=>{turned.value=!turned.value},direction.value,
        wavePalette.value, new Promise<void>(resolve=>setTimeout(resolve,300)))
    } finally { turning = false }
  }
  function clockNow() {
    const at = new Date()
    return [at.getHours(),at.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
  }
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
  const copied=ref(false),removed=ref(false),suppress=ref(false),draftResult=ref('')
  let askAgain = true
  function removeSample() {
    if (removed.value || !askAgain) removed.value = !removed.value
    else editing.value = true
  }
  function confirmRemoval() {
    removed.value = true
    if (suppress.value) askAgain = false
  }
  function saveBoard() {
    // The demo form checks required before trimming a submitted value.
    if (!draft.value) return
    board.value = draft.value.trim()
    editing.value = false
  }
  const sequence = ref(0)
  function notify() {
    const item = news[sequence.value++ % news.length]
    notice.value = item[0]
    details.value = item[1]
    retryLabel.value = item[2]
  }
  const sender=ref(-1), reply=ref(''), details=ref(''),retryLabel=ref('')
  const toastKind=ref<'success'|'info'|'warning'|'error'|'loading'>('success')
  let attempts = 0, issued = 0
  const transitions = new Set<ReturnType<typeof setTimeout>>()
  onBeforeUnmount(() => transitions.forEach(handle => clearTimeout(handle)))
  function showType(i:number) {
    const id = ++issued
    sequence.value = id
    toastKind.value = (['success','info','warning','error','loading'] as const)[i]
    retryLabel.value = ''
    notice.value = typeSamples[i][1]
    details.value = typeSamples[i][2]
    if (i !== 4) return
    const fails = ++attempts % 2 === 0
    const handle = setTimeout(() => {
      transitions.delete(handle)
      sequence.value = id
      toastKind.value = fails ? 'error' : 'success'
      notice.value = fails ? 'Upload failed' : 'Photos uploaded'
      details.value = fails ? 'Check your connection and try again.' : '12 photos added to Summer trip'
      retryLabel.value = fails ? 'Retry' : ''
    }, 2000)
    transitions.add(handle)
  }
  function receive(){
    sequence.value++
    sender.value=(sender.value+1)%tips.length
    notice.value=tips[sender.value][0]
  }
  const checks = ref(example==='checkbox-colors' ? colors.map(c=>({...c,circle:false,on:true})) :
    [{label:'Remember this device',circle:false,color:'#3291ff',on:true},{label:'Circle',circle:true,color:'#3291ff',on:false}])
  const sliders = ref(example==='range-slider-colors' ? colors.map((c,i)=>({...c,value:30+i*15})) : [{label:'Brightness',color:'#3291ff',value:40}])
  const switches = ref(example === 'switch-colors'
    ? colors.map(c=>({...c,description:'',on:true}))
    : [{label:'Notifications',description:'Banners and sounds',color:'#3291ff',on:true}])
  const reminder = ref('Remind me')
  function remind(id:string) {
    reminder.value = reminders.find(row=>row.id===id)?.label ?? 'Remind me'
  }
  const find = ref('')
  const opened = ref('')
  function openResult(id:string) {
    opened.value = id
    find.value = ''
  }
  const dateISO = ref(''), timeISO = ref('')
  function preset(i:number) {
    const d = new Date()
    d.setDate(d.getDate() + (i===0 ? 0 : i===1 ? 1 : (8-d.getDay())%7 || 7))
    d.setHours(i===0 ? Math.min(23,d.getHours()+1) : 9,0,0,0)
    const two = (x:number) => String(x).padStart(2,'0')
    dateISO.value = [d.getFullYear(),two(1+d.getMonth()),two(d.getDate())].join('-')
    timeISO.value = two(d.getHours())+':00'
  }
  preset(1)
  const delivery = ref('')
  const email = ref('')
  const message = ref('')
  const subscribed = ref(false)
  function subscribe() {
    const address = email.value.trim()
    // HTML email input accepts single-label domains but rejects empty or hyphen-ended labels.
    const valid = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i
    message.value = !address ? 'Enter your email address.' : !valid.test(address) ? 'Enter a valid email address.' : ''
    subscribed.value = !message.value
    // The transient hint has its own timer. Keep the validation result
    // attached to the field until an edit or the next submission.
  }

  return {
    city, range, month, deploying, deployed, resetDeployment, deploy, slide, pillar, notice, board, draft, editing,
    played, playing, sending, sent, mailGroups, sendSample, playTransition, zoomLevel, layoutMode, toolMode, faq,
    adding, added, retrying, failed, cart, reject, direction, waveColors, turned, waveCode, playWave,
    chosenPalette, selectPalette, setWaveColor,
    alarm, stopped, stopAlarm, viewOptions, setView, copied, removed, suppress, draftResult, removeSample, confirmRemoval, saveBoard,
    sequence, notify, sender, reply, details, retryLabel, toastKind, showType, receive, checks, sliders, switches,
    reminder, remind, find, opened, openResult, dateISO, timeISO, preset, delivery, email, message, subscribed, subscribe,
  }
}
