import { computed, getCurrentInstance, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onHide, onResize, onShow } from '@dcloudio/uni-app'
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
import { foldMotion } from '../../../utils/glass/models/glass-accordion-model'
import { accordionArrows, accordionGlyphs } from '../../../utils/glass/native/native-glass-glyph'
import { bindGlass } from '../../../utils/glass/render/glass-binding'
import { systemInsetsKey } from '../../layout/system-insets'

type Entry = { id:string; title:string; content:string; separator?:string; disabled?:boolean; tone?:'warning' }
type Box = { width:number; height:number }
type Motion = ReturnType<typeof foldMotion>
type Frame = ReturnType<Motion['advance']>
const px = (n:number) => n + 'px'

// web-glass.ts gives a fold a uniform backdrop. Apply the shader's 1.5
// saturation before the frost so Android's own shadow cannot tint the face.
function tileFrost(backdrop:string | undefined, warning:boolean, frost:number) {
  if (!backdrop || !/^#[0-9a-f]{6}$/i.test(backdrop)) return
  const rgb = [1,3,5].map(i => Number.parseInt(backdrop.slice(i,i+2),16))
  const luma = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2]
  return '#' + rgb.map(channel => {
    const vivid = Math.max(0, luma + (channel - luma) * 1.5)
    const tint = warning ? channel : 255
    return Math.min(255,Math.round(vivid * (1 - frost) + tint * frost)).toString(16).padStart(2,'0')
  }).join('')
}

export function useNativeAccordion(props:{ items:readonly Entry[]; tiles?:boolean },
  selected:()=>string, enabled:()=>boolean) {
  const instance = getCurrentInstance()!
  const id = 'glass-accordion-' + instance.uid
  const palette = inject(systemInsetsKey,null)
  const dark = computed(() => palette?.value?.['--mobile-glass-track'] === '#34353b')
  const ink = computed(() => dark.value ? '#ffffff' : '#171717')
  const icons = computed(() => accordionGlyphs(ink.value))
  const arrows = computed(() => accordionArrows(ink.value))
  function arrow(i:number) {
    const turn = frames.value[i]?.turn ?? Number(selected() === props.items[i].id)
    return arrows.value[Math.round(Math.min(1, Math.max(0, turn)) * (arrows.value.length - 1))]
  }
  const limit = ref(0)
  const titleLimit = computed(() => limit.value ? px(Math.max(104,Math.min(400,limit.value - 104))) : '100%')
  const cardLimit = computed(() => limit.value ? px(Math.max(104,Math.min(400,limit.value - 80))) : '100%')
  const frames = shallowRef<Frame[]>([])
  const reduced = ref(true)
  let models = new Map<string,Motion>()
  let active = false, revision = 0, last = 0
  const scheduler = createFrameScheduler(draw)
  function draw() {
    if (!active) return
    const now = Date.now()
    const dt = Math.min(.064,Math.max(0,(now-last)/1000))
    last = now
    frames.value = props.items.map(item => models.get(item.id)!.advance(!!props.tiles,dt))
    if (frames.value.some(f => f.moving)) scheduler.schedule()
  }

  // Measure the unconstrained faces together, never the animated clip.
  // On a list change a delayed selector result may refer to a different id.
  async function measure(reset:boolean) {
    const version = ++revision
    if (!active) return
    if (reset) {
      scheduler.cancel()
      frames.value = []
      models.clear()
    }
    await nextTick()
    if (!active || version !== revision || !instance.proxy) return
    reduced.value = !enabled() || bindGlass('', '', false) === 0
    const tile = !!props.tiles
    const query = uni.createSelectorQuery().in(instance.proxy)
    const boxes = new Map<string,Box>()
    function read(key:string) {
      query.select('#'+id+key).boundingClientRect(result => {
        const r = Array.isArray(result) ? result[0] : result
        if (r) boxes.set(key,{ width:Number(r.width),height:Number(r.height) })
      })
    }
    read('')
    props.items.forEach((item,i) => read(tile || selected() === item.id ? '-body-'+i : '-head-'+i))
    query.exec(() => {
      if (!active || version !== revision) return
      const width = boxes.get('')?.width
      if (!tile && width && limit.value !== width) {
        limit.value = width
        void measure(true)
        return
      }
      const open = props.items.map(item => selected() === item.id)
      const next = new Map<string,Motion>()
      for (let i=0; i<props.items.length; i++) {
        const key = props.items[i].id
        const box = boxes.get((tile || open[i] ? '-body-' : '-head-')+i)
        if (!box?.width || !box.height) {
          // A hidden page can have no boxes. Let flex layout own the faces.
          frames.value = []
          scheduler.cancel()
          models.clear()
          return
        }
        const m = models.get(key) || foldMotion()
        m.aim(tile,open[i],i === 0 || open[i-1],i === open.length-1 || open[i+1],
          box.width,box.height,reduced.value || reset)
        next.set(key,m)
      }
      models = next
      last = Date.now()
      draw()
    })
  }
  function stop() {
    active = false
    revision++
    scheduler.cancel()
  }
  function start() {
    if (active) return
    active = true
    void measure(true)
  }
  onMounted(start)
  onResize(() => { void measure(true) })
  onHide(stop)
  onShow(start)
  onBeforeUnmount(stop)
  watch([() => props.items, () => props.tiles, enabled],() => { void measure(true) },{deep:true})
  watch(selected,() => { void measure(false) })
  // Stay at the previous size while the asynchronous measurement is pending.
  const unsettled = (i:number) => {
    const f = frames.value[i]
    return f && (f.moving || f.active !== (props.items[i].id === selected()))
  }
  const panel = (i:number) => {
    if (unsettled(i)) return frames.value[i].panel
    return props.items[i].id === selected() ? {} : {height:'0px'}
  }
  const surface = (i:number, disabled = false) => {
    const light = frames.value[i]?.glow || 0
    const warning = props.items[i]?.tone === 'warning'
      ? palette?.value?.['--mobile-status-warning-background'] || palette?.value?.['--tms-orange-soft'] || (dark.value ? '#3a2d25' : '#fff2dc')
      : ''
    const glass = enabled()
    const frost = .6 + light*.34
    const tile = glass && props.tiles && !dark.value
      ? tileFrost(warning || palette?.value?.['--mobile-workspace-canvas'], !!warning, warning ? .6 : frost)
      : undefined
    const tint = dark.value ? 'rgba(51,51,51,' + (.7 - light*.26) + ')' : 'rgba(255,255,255,' + frost + ')'
    return {
      ...(props.tiles || unsettled(i) ? frames.value[i]?.frame : {}),
      ...(!props.tiles && i > 0 ? {marginTop:'12px'} : {}),
      opacity:disabled || props.items[i]?.disabled ? .4 : 1,
      backgroundColor:tile || warning || (glass ? tint : palette?.value?.['--mobile-workspace-surface']),
      // H5 draws its .08 rule at .3 px. Keep the native 1 px layout inset.
      borderColor:dark.value ? 'rgba(255,255,255,.08)' : tile ? 'rgba(0,0,0,.024)' : 'rgba(0,0,0,.08)'
    }
  }
  const face = (i:number,heading:boolean,open:boolean) => {
    const f = frames.value[i]
    const opacity = f ? (heading ? f.title : f.content) : Number(heading !== open)
    return {
      opacity,
      transform:heading ? 'scale('+(.9+.1*opacity)+')' : 'translateY('+px((1-opacity)*16)+')',
      position:heading === open ? 'absolute' as const : 'relative' as const
    }
  }
  const controls = computed(() => {
    const visible = props.items.some(item => !item.disabled && item.id === selected())
    return {
      opacity:Number(visible), transform:visible ? 'scale(1)' : 'scale(0.9)',
      transitionDuration:reduced.value ? '0ms' : visible ? '250ms,150ms' : '150ms'
    }
  })
  return { id, ink, icons, arrow, frames, titleLimit, cardLimit, controls, surface, face, panel }
}
