<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onMounted, ref, watch } from 'vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { carouselLayout } from '../../../../utils/glass/models/glass-carousel-layout'
// #ifdef H5
import { onBeforeUnmount, watchEffect } from 'vue'
import { glassRenderer } from '../../../../utils/glass/web/render/web-glass-provider'
import { elementOf, type ElementTarget } from '../../../../composables/forms/form-focus'
// #endif

const props = withDefaults(defineProps<{
  label:string
  items:readonly {id:string; label:string}[]
  interval?:number
  loop?:boolean
  height?:number
  vertical?:boolean
  /** For square illustrations with a fixed caption below the image. */
  captionHeight?:number
  /** Only for decorative, non-sensitive slides. */
  bend?:boolean
}>(), { interval:0, height:300 })
const current = defineModel<number>({ default:0 })
const glass = useControlGlass()
const playing = ref(false)
const reduced = ref(false)
const gutter = ref(42)
const margin = computed(() => props.items.length <= 1 ? '0px' : gutter.value + 'px')
const rotating = computed(() => playing.value && props.interval > 0 && props.items.length > 1)
// GlassCarousel controls, MIT, see vendor/liquid-glass/LICENSE.
const pausePath = 'M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7ZM14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z'
const playPath = 'M18.8906 12.846C18.5371 14.189 16.8667 15.138 13.5257 17.0361C10.296 18.8709 8.6812 19.7884 7.37983 19.4196C6.8418 19.2671 6.35159 18.9776 5.95624 18.5787C5 17.6139 5 15.7426 5 12C5 8.2574 5 6.3861 5.95624 5.42132C6.35159 5.02245 6.8418 4.73288 7.37983 4.58042C8.6812 4.21165 10.296 5.12907 13.5257 6.96393C16.8667 8.86197 18.5371 9.811 18.8906 11.154C19.0365 11.7084 19.0365 12.2916 18.8906 12.846Z'
const upPath = 'm18 15-6-6-6 6'
const downPath = 'm6 9 6 6 6-6'
let nativeId:string | undefined
// #ifdef APP && VUE3-VAPOR
import { inject, onScopeDispose } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import { bindGlass } from '../../../../utils/glass/render/glass-binding'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import { nativeCarouselFrame } from '../../../../utils/glass/models/glass-carousel-layout'
import { strokeImage } from '../../../../utils/glass/native/native-glass-glyph'
import MobileGlassRim from '../MobileGlassRim/index.vue'
const owner = getCurrentInstance()!
nativeId = 'native-carousel-' + owner.uid
const insets = inject(systemInsetsKey,null)
const pageVisible = ref(true)
const inView = ref(true)
const iconFailed = ref(false)
const measuredWidth = ref(0)
// Measure the actual container. The settings page can be narrower than
// the viewport, especially in landscape or when embedded in a sheet.
function measureNativeSlides() {
  const host = uni as unknown as { getElementById?:(id:string)=>{getBoundingClientRect:()=>{width:number}}|null }
  try {
    const width = nativeId && host.getElementById?.(nativeId)?.getBoundingClientRect().width
    if (width && width > 52) measuredWidth.value = width
  } catch { /* A hidden page has no mounted layout box yet. */ }
}
type VisibilityObserver = {
  relativeToViewport:()=>VisibilityObserver
  observe:(selector:string, callback:(entry:{intersectionRatio:number})=>void)=>void
  disconnect:()=>void
}
let visibility:VisibilityObserver | undefined
onMounted(() => {
  void nextTick(measureNativeSlides)
  if (!props.interval) return
  const host = uni as unknown as { createIntersectionObserver?:(owner:unknown)=>VisibilityObserver }
  try {
    visibility = host.createIntersectionObserver?.(owner.proxy)
    visibility?.relativeToViewport().observe('#' + nativeId, entry => {
      if (Number.isFinite(entry.intersectionRatio)) inView.value = entry.intersectionRatio > 0
    })
  } catch { /* Page visibility remains available on older hosts. */ }
})
onScopeDispose(() => visibility?.disconnect?.())
watch([()=>insets?.value['--mobile-window-width'],()=>props.height,()=>props.vertical],measureNativeSlides,{flush:'post'})
function syncNativeMotion() {
  reduced.value = bindGlass('', '', false) === 0
  if (reduced.value) playing.value = false
}
syncNativeMotion()
onPageHide(() => { pageVisible.value = false; endContact() })
onPageShow(() => {
  syncNativeMotion()
  pageVisible.value = true
  void nextTick(measureNativeSlides)
})
// #endif
watch(() => props.items.length, count => {
  current.value = Math.max(0, Math.min(current.value,count - 1))
  if (count < 2) playing.value = false
}, { immediate:true })
function select(index:number) {
  playing.value = false
  const count = props.items.length
  if (count) current.value = props.loop ? (index + count) % count : Math.min(count-1,Math.max(0,index))
}
function changed(event:{detail:{current:number;source?:string}}) {
  if (event.detail.source === 'touch') playing.value = false
  // #ifdef APP && VUE3-VAPOR
  if (event.detail.current < 0 || event.detail.current >= props.items.length) return
  if (swiping.value && event.detail.current !== current.value) playing.value = false
  // #endif
  current.value = event.detail.current
}
function atLimit(step:number) {
  return !props.loop && (current.value + step < 0 || current.value + step >= props.items.length)
}
function stepKey(event:KeyboardEvent, rtl=false) {
  const axis = props.vertical ? ['ArrowUp','ArrowDown'] : rtl ? ['ArrowRight','ArrowLeft'] : ['ArrowLeft','ArrowRight']
  if (!axis.includes(event.key) && !['Home','End'].includes(event.key)) return false
  event.preventDefault?.()
  const step = event.key === axis[0] ? -1 : 1
  if (axis.includes(event.key) && atLimit(step)) return false
  select(event.key === 'Home' ? 0 : event.key === 'End' ? props.items.length-1 : current.value + step)
  return true
}
function nativePagerKey(event:KeyboardEvent) {
  // #ifdef APP && VUE3-VAPOR
  if (!event.defaultPrevented && !event.isComposing && !event.altKey && !event.metaKey && !event.ctrlKey) stepKey(event)
  // #endif
}
const autoplay = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  // The same clock owns the next page and the progress bar. Do not let
  // swiper restart its interval on pause or stop at a non-circular end.
  return false
  // #endif
  // #ifdef H5
  return false
  // #endif
  // #ifndef H5 || APP && VUE3-VAPOR
  return rotating.value
  // #endif
})
const nativePager = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const vertical = !!props.vertical
  const available = (parseFloat(insets?.value['--mobile-window-width'] || '') || 393) - 40
  const width = measuredWidth.value || (vertical && props.captionHeight ? Math.min(392,available) : available)
  const geometry = nativeCarouselFrame(width,props.height,vertical,props.items.length,!!props.interval,props.captionHeight)
  const { button, gap, step, activeStep, dot, bar, icon, pill } = geometry
  const dark = insets?.value['--mobile-glass-track'] === '#34353b'
  const ink = glass.value ? dark ? '#ffffff' : '#171717' : undefined
  const faded = dark ? 'rgba(255,255,255,.35)' : 'rgba(23,23,23,.35)'
  const box = (length:number,thickness:number) => vertical
    ? {width:thickness+'px',height:length+'px'} : {width:length+'px',height:thickness+'px'}
  const inset = (button+16)+'px'
  const size = { ...box(button,button), minHeight:button+'px', borderRadius:button/2+'px' }
  const fill = glass.value ? {backgroundColor:faded} : {}
  return {
    geometry,
    ink, icon:icon+'px', rim:(vertical?'v':'h')+button+'-'+pill,
    frame:vertical && props.items.length>1 ? {paddingLeft:inset,paddingRight:inset} : undefined,
    column:vertical ? {width:button+'px'} : undefined,
    play:{...size,...(vertical ? {marginBottom:gap+'px'} : {marginRight:gap+'px'})},
    arrow:{...size,marginTop:gap/2+'px',marginBottom:gap/2+'px'},
    dots:{...box(pill,button),borderRadius:button/2+'px',
      ...(glass.value ? {backgroundColor:dark ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.6)',
        boxShadow:'0 4px 8px rgba(0,0,0,.066)'} : {})},
    step:box(step,button), activeStep:box(activeStep,button),
    dot:{...box(dot,dot),...fill}, activeDot:{...box(bar,dot),...fill},
    bar, thickness:dot,
  }
  // #endif
  return undefined
})
// #ifdef APP && VUE3-VAPOR
const fraction = ref(1)
const controls = computed(() => {
  const color = nativePager.value?.ink
  if (!color || iconFailed.value) return
  return {
    play:strokeImage(playPath,color,1.5), pause:strokeImage(pausePath,color,1.5),
    previous:strokeImage(upPath,color,1.75), next:strokeImage(downPath,color,1.75),
    size:{ width:nativePager.value?.icon, height:nativePager.value?.icon, flexShrink:0 },
  }
})
const held = ref(false)
const draggingPage = ref<number>()
const moving = ref(false)
const swiping = ref(false)
let origin = 0, cross = 0, fromPage = 0
let dragged = false
let ignoreTapUntil = 0
let settle:ReturnType<typeof setTimeout> | undefined
function settleSlides() {
  clearTimeout(settle)
  moving.value = false
  swiping.value = false
  draggingPage.value = undefined
}
function movingSlides() {
  if (reduced.value) return settleSlides()
  moving.value = true
  clearTimeout(settle)
  settle = setTimeout(settleSlides,450)
}
watch(current,movingSlides)
onScopeDispose(() => clearTimeout(settle))
function endContact() {
  held.value = false
  if (dragged) ignoreTapUntil = Date.now()+400
  if (swiping.value) movingSlides()
  draggingPage.value = undefined
}
const suspended = computed(() => !pageVisible.value || !inView.value || held.value || swiping.value)
watch([rotating,current,() => props.interval,reduced],([running, ,interval,still],_,cleanup) => {
  if (!running || !interval) { fraction.value = 1; return }
  let remaining = interval
  fraction.value = still ? 1 : 0
  let timer:ReturnType<typeof setTimeout> | undefined
  const stop = watch(suspended,(paused,_,cancel) => {
    if (paused) return
    const due = Date.now()+remaining
    function tick() {
      const left = Math.max(0,due-Date.now())
      if (!still) fraction.value = 1-left/interval
      if (left > 0) timer = setTimeout(tick,still ? left : Math.min(32,left))
      else if (rotating.value && !suspended.value) current.value = (current.value+1)%props.items.length
    }
    cancel(() => { clearTimeout(timer); remaining = Math.max(0,due-Date.now()) })
    tick()
  },{ immediate:true })
  cleanup(stop)
})
// #endif
function contact(event:TouchEvent, phase:'start'|'move'|'end'|'cancel') {
  // #ifdef APP && VUE3-VAPOR
  const finger = event.touches?.[0]
  if (phase === 'cancel' || !finger) {
    if (phase === 'cancel') dragged = true
    endContact()
    return
  }
  const axis = props.vertical ? finger.clientY : finger.clientX
  const other = props.vertical ? finger.clientX : finger.clientY
  if (phase === 'start') {
    held.value = true
    dragged = false
    ignoreTapUntil = 0
    origin = axis
    cross = other
    fromPage = current.value
  } else if (phase === 'move' && held.value) {
    const delta = origin-axis
    if (Math.max(Math.abs(delta),Math.abs(other-cross)) > 6) dragged = true
    if (!dragged || Math.abs(delta) < Math.abs(other-cross)) return
    const stride = nativePager.value?.geometry.stride
    if (!stride || reduced.value) return
    moving.value = true
    swiping.value = true
    clearTimeout(settle)
    const page = fromPage+delta/stride
    draggingPage.value = props.loop ? page : Math.min(props.items.length-1,Math.max(0,page))
  }
  // #endif
}
function finishSlide(event:{detail:{current:number}}) {
  // #ifdef APP && VUE3-VAPOR
  if (!held.value && event.detail.current === current.value) settleSlides()
  // #endif
}
function tapSlide(index:number) {
  // #ifdef APP && VUE3-VAPOR
  if ((held.value && dragged) || Date.now() < ignoreTapUntil) return
  // #endif
  if (index !== current.value) select(index)
}
function faceStyle(index:number) {
  // #ifdef APP && VUE3-VAPOR
  const distance = Math.abs(index-(draggingPage.value ?? current.value))
  const far = Math.min(1,props.loop ? Math.min(distance,Math.abs(props.items.length-distance)) : distance)
  return {
    opacity:1-.5*far, transform:'scale('+(1-.1*far)+')',
    transitionDuration:reduced.value || held.value ? '0ms' : '400ms',
  }
  // #endif
  return undefined
}
const barStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const pager = nativePager.value
  if (pager) {
    const length = pager.bar * fraction.value + 'px'
    const thickness = pager.thickness+'px'
    return { width:props.vertical ? thickness : length, height:props.vertical ? length : thickness,
      ...(pager.ink ? {backgroundColor:pager.ink} : {}) }
  }
  // #endif
  return { animationDuration:props.interval+'ms' }
})
let pagerId = ''
// #ifdef APP && VUE3-VAPOR
pagerId = nativeId + '-panel-'
// #endif
// #ifdef H5
// The progress bar and the page timer pause together. A page selection
// restarts the interval. Hover and an obscured document preserve the remainder.
let timer:ReturnType<typeof setTimeout> | undefined
let remaining = 0
let start = 0
let hovering = false
let touching = false
let offscreen = false
let intersection:IntersectionObserver | undefined
let release: (() => void) | undefined
const paused = ref(false)
function stopTimer() {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
}
function schedule() {
  if (!rotating.value || paused.value) return
  start = performance.now()
  timer = setTimeout(() => {
    timer = undefined
    if (rotating.value) current.value = (current.value+1)%props.items.length
  }, remaining)
}
function syncPause() {
  const suspend = hovering || touching || offscreen || document.hidden
  if (suspend === paused.value) return
  paused.value = suspend
  if (suspend) {
    if (timer !== undefined) remaining = Math.max(0,remaining-(performance.now()-start))
    stopTimer()
  } else schedule()
}
watch([rotating,current,() => props.interval],() => {
  stopTimer()
  remaining = props.interval
  schedule()
})
function observePlayback(el:HTMLElement) {
  const hover = (e:PointerEvent) => {
    if (e.pointerType === 'mouse') {
      hovering = e.type === 'pointerenter'
      syncPause()
    }
  }
  const contact = (e:TouchEvent) => {
    if (e.type === 'touchstart' && !(e.target instanceof Element && e.target.closest('.glass-carousel__window'))) return
    touching = !!e.touches.length
    syncPause()
  }
  const focus = (e:FocusEvent) => {
    if (e.target instanceof Element && e.target.matches(':focus-visible') &&
      !(e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) playing.value = false
  }
  if (typeof IntersectionObserver !== 'undefined') {
    intersection = new IntersectionObserver(([entry]) => { offscreen = !entry.isIntersecting; syncPause() })
    intersection.observe(el)
  }
  el.addEventListener('pointerenter',hover)
  el.addEventListener('pointerleave',hover)
  el.addEventListener('focusin',focus)
  // The H5 template event exposes key/code but loses the modifier flags.
  el.addEventListener('keydown',key)
  el.addEventListener('touchstart',contact,{ passive:true })
  el.addEventListener('touchend',contact,{ passive:true })
  el.addEventListener('touchcancel',contact,{ passive:true })
  document.addEventListener('visibilitychange',syncPause)
  syncPause()
  return () => {
    el.removeEventListener('pointerenter',hover)
    el.removeEventListener('pointerleave',hover)
    el.removeEventListener('focusin',focus)
    el.removeEventListener('keydown',key)
    el.removeEventListener('touchstart',contact)
    el.removeEventListener('touchend',contact)
    el.removeEventListener('touchcancel',contact)
    document.removeEventListener('visibilitychange',syncPause)
    intersection?.disconnect()
    stopTimer()
  }
}
pagerId = 'glass-carousel-' + getCurrentInstance()?.uid + '-'
const root = ref<ElementTarget>()
let observer:ResizeObserver | undefined
const preference = matchMedia('(prefers-reduced-motion:reduce),(prefers-reduced-transparency:reduce),(prefers-contrast:more),(forced-colors:active)')
function syncMotion() {
  reduced.value = preference.matches
  if (reduced.value) playing.value = false
}
const ownsArrows = 'input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=slider],[role=spinbutton],[role=listbox],[role=grid],[role=tablist],[role=menu],[role=menubar],[role=radiogroup],[role=tree],[role=toolbar]'
function key(event:KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const target = event.target instanceof Element ? event.target : document.activeElement
  const host = elementOf(root.value)
  if (!target || !host || target.closest('.glass-carousel') !== host) return
  const rtl = getComputedStyle(host).direction === 'rtl'
  const pager = target.closest('.glass-carousel__dots')
  if (pager) {
    // Indicator focus wraps on either axis even when the slide viewport has hard stops.
    const steps = Array.from(pager.querySelectorAll<HTMLElement>('.glass-carousel__step'))
    const index = steps.findIndex(step => step.contains(target))
    if (index < 0) return
    const previous = event.key === 'ArrowUp' || event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')
    const next = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')
    if (!previous && !next && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? steps.length - 1
      : (index + (previous ? -1 : 1) + steps.length) % steps.length
    if (to !== index) {
      select(to)
      steps[to].focus({ preventScroll:true })
    }
    return
  }
  if (target.closest('.glass-carousel__controls,.glass-carousel__arrows') || target.closest(ownsArrows)) return
  const slide = target.closest('.glass-carousel__item')
  const previous = current.value
  if (stepKey(event, rtl) && slide && previous !== current.value) {
    const item = host.querySelectorAll<HTMLElement>('.glass-carousel__item')[current.value]
    if (item) {
      if (!item.hasAttribute('tabindex')) item.tabIndex = -1
      item.focus({ preventScroll:true })
    }
  }
}
onMounted(() => {
  syncMotion()
  preference.addEventListener('change',syncMotion)
  const el = elementOf(root.value)
  if (!el) return
  release = observePlayback(el)
  if (typeof ResizeObserver === 'undefined') return
  const viewport = ref(el.getBoundingClientRect().width)
  observer = new ResizeObserver(entries => {
    for (const entry of entries) {
      if (entry.target === el) {
        viewport.value = entry.contentRect.width
        el.style.setProperty('--glass-scroll-pixel', 1 / (window.devicePixelRatio || 1) + 'px')
      } else {
        // Match the laid-out flex stride. Recalculating the size per slide
        // accumulates the fractions that CSS layout discarded.
        const span = props.vertical ? entry.contentRect.height : entry.contentRect.width
        if (span > 0) el.style.setProperty('--glass-slide-span', span + 'px')
      }
    }
  })
  observer.observe(el)
  watch([() => props.items.length > 1 ? props.items[0]?.id : undefined, () => props.vertical], ([id], _, cleanup) => {
    el.style.removeProperty('--glass-slide-span')
    if (id === undefined) return
    const slide = el.querySelector('.glass-carousel__item--snap')
    if (!slide) return
    observer?.observe(slide)
    cleanup(() => observer?.unobserve(slide))
  }, { immediate:true, flush:'post' })
  watchEffect(() => {
    // GlassCarousel accepts fractional cqw/cqh lengths. Rounding each
    // gutter independently makes the centre slide jump on odd widths.
    const geometry = carouselLayout(viewport.value, props.height, !!props.vertical, props.items.length, !!props.interval)
    if (props.vertical) el.style.setProperty('--glass-column-slide', geometry.slide + 'px')
    else el.style.removeProperty('--glass-column-slide')
    el.dataset.size = geometry.mode
    gutter.value = geometry.gutter
  })
  watchEffect(cleanup => {
    if (!props.bend || reduced.value || !glass.value || props.items.length < 2) return
    let stopped = false
    let dispose: (() => void) | undefined
    cleanup(() => { stopped = true; dispose?.() })
    void glassRenderer.carousel().then(bind => {
      if (!stopped && el.isConnected) dispose = bind(el)
    }).catch(() => { /* Swiping works without WebGL. */ })
  }, { flush:'post' })
})
onBeforeUnmount(() => {
  release?.()
  observer?.disconnect()
  preference.removeEventListener('change',syncMotion)
})
// #endif
</script>
<template>
  <view ref="root" :id="nativeId" class="glass-carousel" :style="nativePager?.frame" :class="{ 'glass-carousel--lit':glass, 'glass-carousel--vertical':vertical }"
    role="region" aria-roledescription="轮播" :aria-label="label">
    <!-- #ifdef H5 -->
    <view class="glass-carousel__layout"
      :class="{ 'glass-carousel__layout--paused':paused, 'glass-carousel__layout--snap':items.length > 1 }"
      :style="{ '--glass-slide-page':current }" tabindex="0">
    <!-- #endif -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view class="glass-carousel__contact" @touchstart="contact($event,'start')" @touchmove="contact($event,'move')"
      @touchend="contact($event,'end')" @touchcancel="contact($event,'cancel')">
    <!-- #endif -->
    <swiper v-if="items.length" class="glass-carousel__window" :style="{ height:(nativePager?.geometry.windowHeight ?? height)+'px' }" :vertical="vertical"
      :current="current" :previous-margin="nativePager ? nativePager.geometry.gutter+'px' : margin"
      :next-margin="nativePager ? nativePager.geometry.gutter+'px' : margin" :duration="reduced ? 0 : 400"
      @animationfinish="finishSlide"
      :autoplay="autoplay" :interval="interval || 3000" :circular="!!loop && items.length > 2" @change="changed">
      <swiper-item v-for="(item,index) in items" :key="item.id">
        <!-- #ifdef H5 -->
        <!-- The lens samples the slide itself, excluding the space between slides. -->
        <view class="glass-carousel__item" role="tabpanel" :id="pagerId + index" :aria-label="item.label"
          :class="{ 'glass-carousel__item--snap': items.length > 1 }"
          :style="{ '--glass-slide-index': index }">
        <!-- #endif -->
        <view class="glass-carousel__face" :class="{ 'glass-carousel__face--vertical':vertical, 'glass-carousel__face--current':current === index }"
          :style="faceStyle(index)" :role="nativeId ? 'tabpanel' : undefined" :id="nativeId ? pagerId + index : undefined"
          :aria-hidden="index !== current" @click="tapSlide(index)">
          <slot :index="index" :item="item" :geometry="nativePager?.geometry" />
        </view>
        <!-- #ifdef H5 -->
        </view>
        <!-- #endif -->
      </swiper-item>
    </swiper>
    <!-- #ifdef APP && VUE3-VAPOR -->
    </view>
    <slot v-if="bend && glass && !reduced && items.length > 1" name="edges"
      :geometry="nativePager?.geometry" :visible="pageVisible && inView"
      :host="nativeId" :panel="pagerId" :moving="moving" :drag="draggingPage" />
    <!-- #endif -->
    <view v-if="items.length > 1" class="glass-carousel__controls" :style="nativePager?.column" :class="{ 'glass-carousel__controls--vertical':vertical }" @keydown="nativePagerKey">
      <MobileAction v-if="interval" class="glass-carousel__play" :class="{ 'glass-carousel__play--vertical':vertical }" :aria-label="rotating ? '暂停轮播' : '播放轮播'"
        :glass-material="nativeId ? 'clear' : undefined" :style="nativePager?.play" @click="playing = !playing">
        <!-- #ifdef H5 -->
        <!-- Glyphs from glass-carousel.tsx, MIT, see vendor/liquid-glass/LICENSE. -->
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" aria-hidden="true">
          <path :d="rotating ? pausePath : playPath" />
        </svg>
        <!-- #endif -->
        <!-- #ifdef APP && VUE3-VAPOR -->
        <image v-if="controls" :src="rotating ? controls.pause : controls.play" :style="controls.size"
          mode="aspectFit" aria-hidden="true" @error="iconFailed=true" />
        <MobileIcon v-else :name="rotating ? 'pause-circle' : 'play'" :size="nativePager?.icon || '20px'" :color="nativePager?.ink" />
        <!-- #endif -->
        <!-- #ifndef H5 || APP && VUE3-VAPOR -->
        <MobileIcon :name="rotating ? 'pause-circle' : 'play'" size="20px" />
        <!-- #endif -->
      </MobileAction>
      <!-- The indicator uses GlassLayer's liquid surface. The adjacent GlassButtons use hybrid. -->
      <view class="glass-carousel__dots" data-liquid="true" :style="nativePager?.dots" :class="{ 'glass-carousel__dots--vertical':vertical }" role="tablist" :aria-label="label" :aria-orientation="vertical ? 'vertical' : 'horizontal'">
        <!-- #ifdef APP && VUE3-VAPOR -->
        <MobileGlassRim v-if="glass" :key="nativePager?.rim" action field />
        <!-- #endif -->
        <MobileAction v-for="(item,index) in items" :key="item.id" class="glass-carousel__step" :class="{ 'glass-carousel__step--vertical':vertical }" role="tab"
          :style="current === index ? nativePager?.activeStep : nativePager?.step"
          :aria-selected="current === index" :tabindex="current === index ? 0 : -1" :aria-controls="pagerId ? pagerId + index : undefined"
          :aria-label="'第 ' + (index+1) + ' 张，' + item.label" :aria-pressed="current === index" @click="select(index)">
          <view class="glass-carousel__dot" :style="current === index ? nativePager?.activeDot : nativePager?.dot" :class="{ 'glass-carousel__dot--vertical-active':vertical && current === index, 'glass-carousel__dot--active':current === index }">
            <view v-if="current === index" class="glass-carousel__fill"
              :class="{ 'glass-carousel__fill--vertical':vertical, 'glass-carousel__fill--playing':rotating }" :style="barStyle" />
          </view>
        </MobileAction>
      </view>
    </view>
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="vertical && items.length > 1" class="glass-carousel__arrows" :style="nativePager?.column" @keydown="nativePagerKey">
      <MobileAction v-for="step in [-1,1]" :key="step" class="glass-carousel__arrow" glass-material="clear"
        :style="nativePager?.arrow" :aria-label="step<0 ? '上一张' : '下一张'" :disabled="atLimit(step)" @click="select(current+step)">
        <image v-if="controls" :src="step<0 ? controls.previous : controls.next" :style="controls.size"
          mode="aspectFit" aria-hidden="true" @error="iconFailed=true" />
        <MobileIcon v-else :name="step<0 ? 'chevron-up' : 'chevron-down'" :size="nativePager?.icon || '18px'" :color="nativePager?.ink" />
      </MobileAction>
    </view>
    <!-- #endif -->
    <!-- #ifdef H5 -->
    <view v-if="vertical && items.length > 1" class="glass-carousel__arrows">
      <MobileAction v-for="step in [-1,1]" :key="step" class="glass-carousel__play" :aria-label="step<0 ? '上一张' : '下一张'"
        :aria-disabled="atLimit(step)" @click="!atLimit(step) && select(current+step)">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path :d="step<0 ? upPath : downPath" /></svg>
      </MobileAction>
    </view>
    </view>
    <!-- #endif -->
  </view>
</template>
<style scoped>
.glass-carousel__face { height:100%; padding:0 6px; box-sizing:border-box; opacity:.5; transform:scale(.9); }
.glass-carousel__face--current { opacity:1; transform:scale(1); }
.glass-carousel__controls,.glass-carousel__dots,.glass-carousel__play.mobile-action,.glass-carousel__step.mobile-action {
  display:flex; flex-direction:row; justify-content:center; align-items:center;
}
.glass-carousel__controls { margin-top:14px; flex-wrap:wrap; }
.glass-carousel__dots,.glass-carousel__play.mobile-action { height:48px; padding:0 12px; border-radius:24px; background-color:var(--mobile-workspace-surface); }
.glass-carousel__play.mobile-action { width:48px; margin:0; padding:0; }
/* #ifndef APP && VUE3-VAPOR */
.glass-carousel__controls { gap:8px; }
/* #endif */
.glass-carousel__step.mobile-action { height:44px; min-width:24px; padding:0 8px; background-color:transparent; }
.glass-carousel__dot { height:8px; width:8px; border-radius:4px; overflow:hidden; background-color:var(--mobile-workspace-line); }
.glass-carousel__dot--active { width:24px; }
.glass-carousel__fill { height:8px; background-color:var(--mobile-workspace-ink); border-radius:4px; }
/* #ifdef APP && VUE3-VAPOR */
.glass-carousel { position:relative; }
.glass-carousel__contact { width:100%; }
.glass-carousel__face { padding:0 8px; transition-property:opacity,transform; transition-timing-function:ease; }
.glass-carousel__face--vertical { padding:8px 0; }
.glass-carousel--vertical { position:relative; box-sizing:border-box; }
.glass-carousel__controls { margin-top:16px; }
.glass-carousel__dots { position:relative; padding:0; flex-shrink:0; }
.glass-carousel__step.mobile-action { padding:0; min-width:0; min-height:0; flex-shrink:0; }
.glass-carousel__controls--vertical,.glass-carousel__arrows {
  position:absolute; top:0; bottom:0; flex-direction:column; justify-content:center; align-items:center; margin-top:0;
}
.glass-carousel__controls--vertical { left:0; flex-wrap:nowrap; }
.glass-carousel__dots--vertical { flex-direction:column; }
.glass-carousel__arrows { right:0; }
.glass-carousel__arrow { padding:0; align-items:center; justify-content:center; background-color:var(--mobile-workspace-surface); }
.glass-carousel__arrow.mobile-action--disabled { opacity:.4; }
/* #endif */
/* #ifdef H5 */
.glass-carousel { position:relative; margin:0 4px; }
.glass-carousel--vertical .glass-carousel__layout { display:flex; align-items:center; gap:16px; }
.glass-carousel--vertical .glass-carousel__window { flex:1; min-width:0; }
.glass-carousel__item { height:100%; margin:0 8px; }
.glass-carousel--vertical .glass-carousel__item { height:calc(100% - 16px); margin:8px 0; }
/* Uni subtracts two independently rounded gutters. React sizes the picture
   first and only snaps the scroll position. Keep Uni's touch transform. */
@supports (left:round(nearest, 1cqw, 1px)) {
  .glass-carousel:not(.glass-carousel--vertical) .glass-carousel__layout { container-type:inline-size; }
  /* Apply the fractional scroll correction on the frame that owns the
     gutter, before Uni composites each slide in its own transformed layer. */
  .glass-carousel__layout--snap :deep(.uni-swiper-slide-frame) {
    --picture:var(--glass-column-slide,min(72cqw,308px));
    --stride:calc(var(--glass-slide-span,var(--picture)) + 16px);
    --snap-offset:calc(var(--glass-slide-page) * var(--stride)
      - round(nearest, var(--glass-slide-page) * var(--stride), var(--glass-scroll-pixel,1px)));
  }
  .glass-carousel:not(.glass-carousel--vertical) .glass-carousel__layout--snap :deep(.uni-swiper-slide-frame) { left:var(--snap-offset); }
  .glass-carousel--vertical .glass-carousel__layout--snap :deep(.uni-swiper-slide-frame) { top:var(--snap-offset); }
  .glass-carousel__item--snap {
    position:relative;
    --item-offset:calc((var(--glass-slide-page) - var(--glass-slide-index)) * (100% - var(--stride)));
  }
  .glass-carousel:not(.glass-carousel--vertical) .glass-carousel__item--snap {
    width:var(--picture);
    left:var(--item-offset);
  }
  .glass-carousel--vertical .glass-carousel__item--snap {
    height:var(--picture);
    top:var(--item-offset);
  }
}
.glass-carousel__face { padding:0; }
.glass-carousel--vertical .glass-carousel__controls { order:-1; margin:0; }
.glass-carousel--vertical .glass-carousel__controls,.glass-carousel__arrows { display:flex; flex-direction:column; gap:8px; }
.glass-carousel--vertical .glass-carousel__dots { flex-direction:column; width:48px; height:auto; padding:12px 0; }
.glass-carousel--vertical .glass-carousel__step.mobile-action { flex:none; width:calc(100% + 2px); max-width:none; height:auto; min-height:0; padding:8px 0; }
.glass-carousel--vertical .glass-carousel__dot { transition-property:height,background-color; }
.glass-carousel--vertical .glass-carousel__fill { height:100%; }
.glass-carousel--vertical .glass-carousel__fill--playing { transform-origin:top; animation-name:glass-carousel-vertical; }
@keyframes glass-carousel-vertical { from { transform:scaleY(0); } to { transform:scaleY(1); } }
.glass-carousel :deep(.mobile-carousel-edge) { position:absolute; z-index:3; pointer-events:none; visibility:hidden; max-width:none; }
.glass-carousel[data-glass-carousel-bent] :deep(.mobile-carousel-edge) { visibility:visible; }
.glass-carousel[data-glass-carousel-bent] .glass-carousel__window {
  --b:var(--glass-carousel-bend);
  --m:var(--glass-carousel-meet);
  mask-image:linear-gradient(to right,transparent var(--b),black var(--m),black calc(100% - var(--m)),transparent calc(100% - var(--b)));
}
.glass-carousel[data-glass-carousel-glide] :deep(uni-swiper-item) { overflow:visible; }
.glass-carousel[data-glass-carousel-glide] .glass-carousel__face { transform:none; transition:none; will-change:scale,opacity; }
.glass-carousel__layout--paused .glass-carousel__fill--playing { animation-play-state:paused; }
.glass-carousel[data-glass-carousel-bent] .glass-carousel__window::after { display:none; }
.glass-carousel__arrows .glass-carousel__play[aria-disabled="true"] { opacity:.4; }
.glass-carousel__step.mobile-action:focus-visible { outline:none; box-shadow:inset 0 0 0 2px #3291ff; border-radius:999px; }
.glass-carousel--lit :is(.glass-carousel__controls,.glass-carousel__arrows) { --mobile-workspace-ink:#171717; }
.mobile-appearance-dark .glass-carousel--lit :is(.glass-carousel__controls,.glass-carousel__arrows) { --mobile-workspace-ink:#fff; }
/* The React glyphs keep their inline size even when the discs shrink to 32px. */
.glass-carousel__play svg { color:var(--mobile-workspace-ink); width:18px; height:18px; }
.glass-carousel [data-carousel-bud] svg {
  opacity:var(--bud-icon,0);
  scale:var(--bud-scale,.4);
  filter:blur(var(--bud-blur,7px));
}
.glass-carousel__dot { background-color:color-mix(in srgb,var(--mobile-workspace-ink) 35%,transparent); }
@media (hover:hover) {
  .glass-carousel__step:hover .glass-carousel__dot { background-color:color-mix(in srgb,var(--mobile-workspace-ink) 60%,transparent); }
}
.glass-carousel__window { position:relative; }
.glass-carousel--lit:not(.glass-carousel--vertical) .glass-carousel__window::after {
  content:''; position:absolute; inset:0; pointer-events:none; z-index:2;
  backdrop-filter:blur(4px); mask-image:linear-gradient(90deg,#000,transparent 11%,transparent 89%,#000);
}
.glass-carousel--lit .glass-carousel__dots,.glass-carousel--lit .glass-carousel__play { box-shadow:var(--lens-rim),0 4px 14px #0002; }
.glass-carousel--lit:not([data-glass-carousel-bent]) .glass-carousel__window { mask-image:linear-gradient(to right,transparent,#000 9%,#000 91%,transparent); }
.glass-carousel--lit.glass-carousel--vertical .glass-carousel__window { mask-image:linear-gradient(transparent,#000 18%,#000 82%,transparent); }
.glass-carousel--vertical[data-glass-carousel-bent] .glass-carousel__window {
  mask-image:linear-gradient(transparent var(--b),black var(--m),black calc(100% - var(--m)),transparent calc(100% - var(--b)));
}
@media (prefers-reduced-motion:reduce) {
  .glass-carousel--lit .glass-carousel__controls,.glass-carousel--lit .glass-carousel__arrows {
    animation:glass-carousel-fade 300ms ease;
  }
  @keyframes glass-carousel-fade { from { opacity:0; } to { opacity:1; } }
}
@media (prefers-reduced-motion:no-preference) {
  .glass-carousel__face { transition:transform .4s,opacity .4s; }
  .glass-carousel__dot { transition:width 400ms cubic-bezier(.645,.045,.355,1),background-color 150ms ease; }
  .glass-carousel__fill--playing { transform-origin:left; animation-name:glass-carousel-fill; animation-timing-function:linear; animation-fill-mode:both; }
  @keyframes glass-carousel-fill { from { transform:scaleX(0); } to { transform:scaleX(1); } }
}
/* H5 uses the carousel's own width and height, including in a narrow sheet. */
.glass-carousel__controls { margin-top:16px; }
.glass-carousel__dots {
  box-sizing:border-box;
  border:1px solid transparent;
  flex:none;
}
.glass-carousel__step.mobile-action {
  flex:none; min-width:0; height:48px; position:relative; border-radius:999px;
}
.glass-carousel__dot--active .glass-carousel__fill { width:100%; }
.glass-carousel--vertical .glass-carousel__dot { width:8px; height:8px; }
.glass-carousel--vertical .glass-carousel__dot--active { width:8px; height:24px; }

.glass-carousel[data-size="compact"] .glass-carousel__dots,
.glass-carousel[data-size="tight"] .glass-carousel__dots { padding-inline:6px; }
.glass-carousel[data-size="compact"] .glass-carousel__step.mobile-action,
.glass-carousel[data-size="tight"] .glass-carousel__step.mobile-action { padding-inline:4px; }
.glass-carousel[data-size="compact"] .glass-carousel__controls,
.glass-carousel[data-size="tight"] .glass-carousel__controls { gap:4px; }
.glass-carousel[data-size="tight"] .glass-carousel__step.mobile-action,
.glass-carousel[data-size="tight"] .glass-carousel__dots { height:32px; min-height:0; }
.glass-carousel[data-size="tight"] .glass-carousel__play.mobile-action,
.glass-carousel[data-size^="column"] .glass-carousel__play.mobile-action { position:relative; width:32px; height:32px; min-height:32px; }
.glass-carousel[data-size="column-short"] .glass-carousel__controls,
.glass-carousel[data-size="column-short"] .glass-carousel__arrows { gap:4px; }
/* Keep the lens at 32px. Share the empty space between arrows equally
   and put the rest of each 44px target on the outside of the pair. */
.glass-carousel:is([data-size="tight"],[data-size^="column"]) :is(.glass-carousel__play,.glass-carousel__step).mobile-action {
  overflow:visible;
}
.glass-carousel:is([data-size="tight"],[data-size^="column"]) :is(.glass-carousel__play,.glass-carousel__step).mobile-action::before {
  content:""; position:absolute; pointer-events:auto;
}
.glass-carousel[data-size^="column"] .glass-carousel__play.mobile-action::before { inset:-8px -6px -4px; }
.glass-carousel[data-size^="column"] .glass-carousel__arrows .glass-carousel__play + .glass-carousel__play::before { inset:-4px -6px -8px; }
.glass-carousel[data-size="column-short"] .glass-carousel__play.mobile-action::before { inset:-10px -6px -2px; }
.glass-carousel[data-size="column-short"] .glass-carousel__arrows .glass-carousel__play + .glass-carousel__play::before { inset:-2px -6px -10px; }
.glass-carousel[data-size="tight"] .glass-carousel__play.mobile-action::before { inset:-6px -4px -6px -8px; }
/* Consecutive dots already meet on the paging axis. */
.glass-carousel[data-size="tight"] .glass-carousel__step.mobile-action::before { inset:-6px 0; }
.glass-carousel[data-size^="column"] .glass-carousel__step.mobile-action::before { inset:0 -6px; }
.glass-carousel[data-size^="column"] .glass-carousel__dots { width:32px; padding:8px 0; }
.glass-carousel[data-size^="column"] .glass-carousel__step.mobile-action { padding:6px 0; }
.glass-carousel[data-size="column-short"] .glass-carousel__dots { padding:6px 0; }
.glass-carousel[data-size="column-short"] .glass-carousel__step.mobile-action { padding:4px 0; }
.glass-carousel[data-size="tight"] .glass-carousel__dot,
.glass-carousel[data-size^="column"] .glass-carousel__dot { width:6px; height:6px; }
.glass-carousel[data-size="tight"] .glass-carousel__dot--active { width:18px; }
.glass-carousel[data-size^="column"] .glass-carousel__dot--active { height:18px; }
/* #endif */
</style>
