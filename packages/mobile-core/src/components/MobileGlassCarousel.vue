<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MobileAction from './MobileAction.vue'
import MobileIcon from './MobileIcon.vue'
import { useControlGlass } from '../display-settings'
// #ifdef H5
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted, watchEffect } from 'vue'
import { glassRenderer } from '../web-glass-provider'
import { elementOf, type ElementTarget } from '../form-focus'
// #endif

const props = withDefaults(defineProps<{
  label:string
  items:readonly {id:string; label:string}[]
  interval?:number
  loop?:boolean
  height?:number
  vertical?:boolean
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
  current.value = event.detail.current
}
const autoplay = computed(() => {
  // #ifdef H5
  return false
  // #endif
  // #ifndef H5
  return rotating.value
  // #endif
})
let pagerId = ''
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
  el.addEventListener('touchstart',contact,{ passive:true })
  el.addEventListener('touchend',contact,{ passive:true })
  el.addEventListener('touchcancel',contact,{ passive:true })
  document.addEventListener('visibilitychange',syncPause)
  syncPause()
  return () => {
    el.removeEventListener('pointerenter',hover)
    el.removeEventListener('pointerleave',hover)
    el.removeEventListener('focusin',focus)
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
function atLimit(step:number) {
  return !props.loop && (current.value + step < 0 || current.value + step >= props.items.length)
}
function key(event:KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable=true],[role=slider],[role=spinbutton],[role=listbox],[role=tablist]:not(.glass-carousel__dots)')) return
  const axis = props.vertical ? ['ArrowUp','ArrowDown'] : ['ArrowLeft','ArrowRight']
  if (!axis.includes(event.key) && !['Home','End'].includes(event.key)) return
  event.preventDefault()
  const step = event.key === axis[0] ? -1 : 1
  if (axis.includes(event.key) && atLimit(step)) return
  select(event.key === 'Home' ? 0 : event.key === 'End' ? props.items.length-1 : current.value + step)
  // uni-app may wrap the event target. Move keyboard focus only within this pager.
  const pager = document.activeElement?.closest('.glass-carousel__dots')
  if (pager && elementOf(root.value)?.contains(pager)) {
    void nextTick(() => {
      pager.querySelector<HTMLElement>('.glass-carousel__step[aria-pressed="true"]')?.focus({ preventScroll:true })
    })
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
  observer = new ResizeObserver(([entry]) => { viewport.value = entry.contentRect.width })
  observer.observe(el)
  watchEffect(() => {
    // GlassCarousel accepts fractional cqw/cqh lengths. Rounding each
    // gutter independently makes the centre slide jump on odd widths.
    const size = props.vertical ? props.height : viewport.value
    const slide = props.vertical ? Math.min(size*.6,308,viewport.value-52) : Math.min(size*.72,308)
    const compact = viewport.value < 340
    const dots = props.items.length
    // Fit the same pieces as GlassCarouselControls (pill, rim, optional play).
    const needed = dots * (compact ? 16 : 24) + 16 + (compact ? 14 : 26) +
      (props.interval ? (compact ? 52 : 56) : 0)
    el.dataset.size = props.vertical
      ? size <= 340 ? 'column-short' : compact || size <= 420 || viewport.value === 340 ? 'column' : 'normal'
      : needed > viewport.value + .5 ? 'tight' : compact ? 'compact' : 'normal'
    gutter.value = Math.max(0, (size-slide)/2 - 8)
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
  <view ref="root" class="glass-carousel" :class="{ 'glass-carousel--lit':glass, 'glass-carousel--vertical':vertical }"
    role="region" aria-roledescription="轮播" :aria-label="label">
    <!-- #ifdef H5 -->
    <view class="glass-carousel__layout" :class="{ 'glass-carousel__layout--paused':paused }" @keydown="key" tabindex="0">
    <!-- #endif -->
    <swiper v-if="items.length" class="glass-carousel__window" :style="{ height:height+'px' }" :vertical="vertical"
      :current="current" :previous-margin="margin" :next-margin="margin" :duration="reduced ? 0 : 400"
      :autoplay="autoplay" :interval="interval || 3000" :circular="!!loop && items.length > 2" @change="changed">
      <swiper-item v-for="(item,index) in items" :key="item.id">
        <!-- #ifdef H5 -->
        <!-- The lens samples the slide itself, excluding the space between slides. -->
        <view class="glass-carousel__item" role="tabpanel" :id="pagerId + index" :aria-label="item.label">
        <!-- #endif -->
        <view class="glass-carousel__face" :class="{ 'glass-carousel__face--current':current === index }"
          :aria-hidden="index !== current" @click="index !== current && select(index)">
          <slot :index="index" :item="item" />
        </view>
        <!-- #ifdef H5 -->
        </view>
        <!-- #endif -->
      </swiper-item>
    </swiper>
    <view v-if="items.length > 1" class="glass-carousel__controls">
      <MobileAction v-if="interval" class="glass-carousel__play" :aria-label="rotating ? '暂停轮播' : '播放轮播'"
        @click="playing = !playing">
        <!-- #ifdef H5 -->
        <!-- Glyphs from glass-carousel.tsx, MIT, see vendor/liquid-glass/LICENSE. -->
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" aria-hidden="true">
          <path v-if="rotating" d="M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7ZM14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z" />
          <path v-else d="M18.8906 12.846C18.5371 14.189 16.8667 15.138 13.5257 17.0361C10.296 18.8709 8.6812 19.7884 7.37983 19.4196C6.8418 19.2671 6.35159 18.9776 5.95624 18.5787C5 17.6139 5 15.7426 5 12C5 8.2574 5 6.3861 5.95624 5.42132C6.35159 5.02245 6.8418 4.73288 7.37983 4.58042C8.6812 4.21165 10.296 5.12907 13.5257 6.96393C16.8667 8.86197 18.5371 9.811 18.8906 11.154C19.0365 11.7084 19.0365 12.2916 18.8906 12.846Z" />
        </svg>
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <MobileIcon :name="rotating ? 'pause-circle' : 'play'" size="20px" />
        <!-- #endif -->
      </MobileAction>
      <view class="glass-carousel__dots" role="tablist" :aria-label="label" :aria-orientation="vertical ? 'vertical' : 'horizontal'">
        <MobileAction v-for="(item,index) in items" :key="item.id" class="glass-carousel__step" role="tab"
          :aria-selected="current === index" :tabindex="current === index ? 0 : -1" :aria-controls="pagerId ? pagerId + index : undefined"
          :aria-label="'第 ' + (index+1) + ' 张，' + item.label" :aria-pressed="current === index" @click="select(index)">
          <view class="glass-carousel__dot" :class="{ 'glass-carousel__dot--active':current === index }">
            <view v-if="current === index" class="glass-carousel__fill"
              :class="{ 'glass-carousel__fill--playing':rotating }" :style="{ animationDuration:interval+'ms' }" />
          </view>
        </MobileAction>
      </view>
    </view>
    <!-- #ifdef H5 -->
    <view v-if="vertical && items.length > 1" class="glass-carousel__arrows">
      <MobileAction v-for="step in [-1,1]" :key="step" class="glass-carousel__play" :aria-label="step<0 ? '上一张' : '下一张'"
        :aria-disabled="atLimit(step)" @click="!atLimit(step) && select(current+step)">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path :d="step<0 ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'" /></svg>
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
/* #ifdef APP && VUE3-VAPOR */
.glass-carousel__play.mobile-action { margin-right:8px; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.glass-carousel__controls { gap:8px; }
/* #endif */
.glass-carousel__step.mobile-action { height:44px; min-width:24px; padding:0 8px; background-color:transparent; }
.glass-carousel__dot { height:8px; width:8px; border-radius:4px; overflow:hidden; background-color:var(--mobile-workspace-line); }
.glass-carousel__dot--active { width:24px; }
.glass-carousel__fill { height:8px; background-color:var(--mobile-workspace-ink); border-radius:4px; }
/* #ifdef H5 */
.glass-carousel { position:relative; margin:0 4px; }
.glass-carousel--vertical .glass-carousel__layout { display:flex; align-items:center; gap:16px; }
.glass-carousel--vertical .glass-carousel__window { flex:1; min-width:0; }
.glass-carousel__item { height:100%; margin:0 8px; }
.glass-carousel--vertical .glass-carousel__item { height:calc(100% - 16px); margin:8px 0; }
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
.glass-carousel__play svg { color:var(--mobile-workspace-ink); }
.glass-carousel[data-size="tight"] .glass-carousel__play svg,
.glass-carousel[data-size^="column"] .glass-carousel__play svg { width:14px; height:14px; }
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
.glass-carousel[data-size="tight"] .glass-carousel__dots { height:32px; }
.glass-carousel[data-size="tight"] .glass-carousel__play.mobile-action,
.glass-carousel[data-size^="column"] .glass-carousel__play.mobile-action { width:32px; height:32px; min-height:32px; }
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
