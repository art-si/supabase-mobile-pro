<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch, getCurrentInstance } from 'vue'
import MobileGlassIcon from '../../../actions/MobileGlassIcon/index.vue'
import { bindTabBar } from '../../../../../vendor/liquid-glass/glass-tab-bar'

const props = defineProps<{ label:string; music?:boolean; liquid?:boolean }>()
const items = props.music
  ? [['Music','MusicNote03'], ['Library','Library'], ['Saved','Favourite'], ['Profile','User']] as const
  : [['Home','Home03'], ['Search','Search01'], ['Inbox','Mail01'], ['Profile','User']] as const
const id = 'glass-bar-' + getCurrentInstance()?.uid
const selected = ref(0)
let binding: ReturnType<typeof bindTabBar>
let theme: MutationObserver | undefined
let keys: HTMLElement | undefined
onMounted(() => {
  const host = document.getElementById(id)!
  keys = host
  host.addEventListener('keydown', key)
  host.addEventListener('keyup', releaseSpace)
  host.addEventListener('focusout', cancelSpace)
  const syncTone = () => { host.dataset.glassTone = host.closest('.mobile-appearance-dark') ? 'dark' : 'light' }
  syncTone()
  const workspace = host.closest('.mobile-workspace')
  if (workspace) {
    theme = new MutationObserver(syncTone)
    theme.observe(workspace, { attributes:true, attributeFilter:['class'] })
  }
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  canvas.style.cssText = 'position:absolute;z-index:30;max-width:none;pointer-events:none;width:0;height:0;opacity:0'
  host.append(canvas)
  binding = bindTabBar(host, host.querySelector<HTMLElement>('.tab-lens')!, canvas, props.liquid ? 'liquid' : 'frosted')
})
watch(selected, i => binding?.select(i), {flush:'post'})
onBeforeUnmount(() => {
  keys?.removeEventListener('keydown', key)
  keys?.removeEventListener('keyup', releaseSpace)
  keys?.removeEventListener('focusout', cancelSpace)
  theme?.disconnect()
  binding?.dispose()
})
let spaceTarget: HTMLElement | undefined
function cancelSpace() { spaceTarget = undefined }
function releaseSpace(e:KeyboardEvent) {
  if (e.key !== ' ' || !spaceTarget) return
  const button = spaceTarget
  cancelSpace()
  if (e.target === button && !e.defaultPrevented && !e.isComposing) {
    e.preventDefault()
    button.click()
  }
}
function key(e:KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (!keys || !(e.target instanceof HTMLElement)) return
  const i = Array.from(keys.querySelectorAll<HTMLElement>('[role=tab]')).indexOf(e.target)
  if (i < 0) return
  // uni-button lacks the implicit keyboard click of a native HTML button.
  if (!(e.target instanceof HTMLButtonElement) && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault()
    if (e.key === 'Enter') e.target.click()
    else spaceTarget = e.target
    return
  }
  const rtl = getComputedStyle(keys).direction === 'rtl'
  const next = {ArrowLeft:(i+(rtl?1:3))%4, ArrowRight:(i+(rtl?3:1))%4, Home:0, End:3}[e.key]
  if (next === undefined) return
  e.preventDefault()
  selected.value = next
  document.getElementById(id+'-'+next)?.focus({ preventScroll:true })
}
</script>

<template>
  <div :id="id" :style="{ '--index': selected }" class="tab-bar glass-buttons--lit" data-material="clear" role="tablist" :aria-label="label">
    <div data-glass-highlight="" class="tab-lens" aria-hidden="true" />
    <button v-for="([name,glyph],i) in items" :id="id+'-'+i" :key="name" role="tab" type="button"
      :tabindex="i===selected ? 0 : -1" :aria-selected="i===selected" :aria-controls="music ? id+'-panel' : undefined"
      @click="selected=i">
      <MobileGlassIcon name="home" :glyph="glyph" size="28px" />{{ name }}
    </button>
  </div>
  <div v-if="music" :id="id+'-panel'" role="tabpanel" :aria-labelledby="id+'-'+selected" class="tab-content">{{ items[selected][0] }}</div>
</template>

<style scoped>
.tab-bar { position:relative; isolation:isolate; display:flex; width:360px; max-width:100%; height:62px; padding:4px 8px; box-sizing:border-box; border-radius:32px; touch-action:pan-y; user-select:none; color:var(--plate); background:color-mix(in srgb,var(--paper) 70%,transparent); box-shadow:inset 0 0 0 1px #8883,0 4px 14px #0001; }
.tab-bar[data-glass-paint] { background:transparent; }
.tab-lens { color:#0055b3; position:absolute; top:4px; height:54px; width:calc(25% + 4px); left:calc(4px + var(--index) * (25% - 4px)); border-radius:999px; background:#00000013; backdrop-filter:blur(10px); pointer-events:none; }
.mobile-appearance-dark .tab-lens { color:#7ac0ff; background:rgb(0 0 0 / 34%); }
.tab-bar [role=tab] { display:flex; flex:1; min-width:0; position:relative; align-items:center; justify-content:center; flex-direction:column; gap:1px; margin:0; padding:0; border:0; border-radius:32px; background:transparent; color:inherit; font:600 10px/12px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:.01em; cursor:pointer; }
.tab-bar [role=tab]::after { border:none; }
.tab-bar:not([data-glass-moving]) [role=tab][aria-selected=true] { color:#0055b3; }
.mobile-appearance-dark .tab-bar:not([data-glass-moving]) [role=tab][aria-selected=true] { color:#7ac0ff; }
.tab-content { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
</style>
