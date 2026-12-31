// H5 focus, pointer and sizing for GlassSearch. The glass renderer owns the
// spring clocks. No DOM listeners or timers survive the page.
import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { elementOf, type ElementTarget } from '../forms/form-focus'

export function useSearchScopes(enabled:Ref<boolean>, active:()=>boolean, count:()=>number, delay:()=>number, back:()=>void) {
  const host = ref<ElementTarget>()
  const width = ref(0)
  const focused = ref(false)
  const hovered = ref(false)
  const rested = ref(false)
  const size = computed(()=>{
    const fit = Math.min(4,count(),Math.floor((width.value-120)/56))
    return enabled.value && fit>=2 ? fit : 0
  })
  const waiting = computed(()=>size.value>0 && !active() && (focused.value || hovered.value))
  watch([waiting,delay],([ready,ms],_,cleanup)=>{
    rested.value = false
    if (!ready) return
    const timer = window.setTimeout(()=>{rested.value=true},Math.max(0,ms))
    cleanup(()=>window.clearTimeout(timer))
  })
  const apart = computed(()=>waiting.value && rested.value)
  let detach:(()=>void)|undefined
  const field = ()=>elementOf(host.value)?.querySelector('input')
  const focus = ()=>field()?.focus({preventScroll:true})
  onMounted(()=>{
    const el = elementOf(host.value)
    if(!el)return
    const events = new AbortController()
    const options = {signal:events.signal}
    // Track the actual editable area as a scope pill appears, the field
    // shrinks around droplets or text scales. The overlay never captures taps.
    let input = field()
    const row = input?.closest<HTMLElement>('.mobile-search__entry')
    const sizer = el.querySelector<HTMLElement>('.glass-search__sizer')
    const measure = () => {
      if (!input || !row || !sizer) return
      const box=input.getBoundingClientRect()
      row.style.setProperty('--search-text-x',box.left-row.getBoundingClientRect().left+'px')
      row.style.setProperty('--search-text-width',box.width+'px')
      const overflow = sizer.offsetWidth>box.width+.5
      row.classList.toggle('glass-search-flow',overflow)
      if (overflow) row.style.setProperty('--search-flow-duration',((sizer.offsetWidth+40)/44).toFixed(2)+'s')
    }
    const resize = new ResizeObserver(()=>{width.value=el.clientWidth; measure()})
    // A clear remounts uni-input to discard its debounced last edit.
    const replacement = new MutationObserver(()=>{
      const next=field()
      if(input===next) return
      if(input) resize.unobserve(input)
      input=next
      if(input) resize.observe(input)
    })
    if(row) replacement.observe(row,{childList:true})
    if(input) resize.observe(input)
    if(sizer) resize.observe(sizer)
    resize.observe(el)
    width.value=el.clientWidth
    el.addEventListener('focusin',()=>{focused.value=true},options)
    el.addEventListener('focusout',e=>{
      if (!(e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) focused.value=false
    },options)
    el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')hovered.value=true},options)
    el.addEventListener('pointerleave',()=>{hovered.value=false},options)
    el.addEventListener('pointerdown',e=>{
      if(!enabled.value || !(e.target instanceof Element))return
      if(e.target.closest('.glass-search__bud,.glass-search__chosen,.glass-search__drop')){
        // Keep the keyboard alive while filtering with the same finger.
        e.preventDefault()
      }else if(e.target.closest('.mobile-search__entry') && !e.target.closest('input,uni-input,button,uni-button,[role=button]')){
        e.preventDefault()
        focus()
      }
    },options)
    el.addEventListener('keydown',e=>{
      if(e.key==='Backspace' && !e.isComposing && e.target instanceof HTMLInputElement && !e.target.value) back()
    },{...options,capture:true})
    detach=()=>{events.abort();replacement.disconnect();resize.disconnect()}
  })
  onBeforeUnmount(()=>detach?.())
  return {host,apart,size,focus}
}
