<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { MobileIconName } from '../../../../assets/icons/icons'
import type { GlassGlyph } from '../../../../utils/glass/render/glass-glyphs'
import { searchRows, requestLayers, type SearchLayerSource, type GlassSearchItem } from '../../../../utils/glass/models/glass-search-model'
import MobileSearch from '../../../navigation/MobileSearch/index.vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'

const props = withDefaults(defineProps<{
  name:string; label:string; placeholder:string; suggestionIcon?:MobileIconName; emptyLabel?:string; pendingLabel?:string
  matchDescriptions?:boolean; clearable?:boolean; retainLayer?:boolean
  limit?:number; layersAfter?:number
  layers:readonly (SearchLayerSource & { label:string; glyph?:GlassGlyph })[]
}>(), { matchDescriptions:true, clearable:true, pendingLabel:'搜索中…', emptyLabel:'未找到匹配项' })
const glass = useControlGlass()
const query = defineModel<string>({ required:true })
const emit = defineEmits<{ select:[id:string]; layer:[id:string] }>()
const layer = ref('')
const focused = ref(false)
import MobileGlassIcon from '../../actions/MobileGlassIcon/index.vue'
const chosen = computed(()=>props.layers.find(group=>group.id===layer.value))
// #ifdef H5
import { useSearchScopes } from '../../../../composables/layout/web-search-scopes'
const {host,apart,size,focus} = useSearchScopes(glass,()=>Boolean(query.value || chosen.value),
  ()=>props.layers.length,()=>props.layersAfter ?? 2000,resetLayer)
const buds = computed(()=>props.layers.slice(0,size.value))
// #endif
// #ifdef APP && VUE3-VAPOR
import { getCurrentInstance, inject } from 'vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
import { searchScopeCount } from '../../../../utils/glass/models/glass-search-model'
const owner = getCurrentInstance()?.proxy
const insets = inject(systemInsetsKey,null)
const idleWidth = ref(0)
const nativeBuds = computed(() => props.layers.slice(0,searchScopeCount(idleWidth.value,props.layers.length)))
watch([focused,query,layer,glass,()=>props.layersAfter,()=>insets?.value['--mobile-window-width']],(_,__,cleanup) => {
  if (query.value || layer.value || !glass.value || !owner) {
    idleWidth.value = 0
    return
  }
  if (!focused.value) {
    // A native input can blur on touch-down, before the layer receives its tap.
    const timer = setTimeout(() => { idleWidth.value = 0 },160)
    cleanup(() => clearTimeout(timer))
    return
  }
  let live = true
  const timer = setTimeout(() => {
    uni.createSelectorQuery().in(owner).select('.glass-search').boundingClientRect(result => {
      if (!live) return
      const box = Array.isArray(result) ? result[0] : result
      idleWidth.value = box?.width ?? 0
    }).exec()
  },Math.max(0,props.layersAfter ?? 2000))
  cleanup(() => { live = false; clearTimeout(timer) })
}, { flush:'post' })
// #endif
const fieldStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (nativeBuds.value.length) return { width:(idleWidth.value - nativeBuds.value.length * 56) + 'px' }
  // #endif
  return undefined
})
const pending = ref(0)
const remote = ref<Record<string,readonly GlassSearchItem[]>>({})
watch([query,layer,()=>props.layers],([text,scope,layers],_,cleanup)=>{
  if (!text && !scope) {
    pending.value=0
    remote.value={}
    return
  }
  const cancel = requestLayers(layers,text,scope,(key,items)=>{
    remote.value={...remote.value,[key]:items}
  },n=>{pending.value=n})
  if (cancel) cleanup(cancel)
},{immediate:true})
const matches = computed(() => searchRows(props.layers,remote.value,query.value,layer.value,props.matchDescriptions))
const filters = computed(() => props.layers.filter(group =>
  group.id === layer.value || matches.value.some(row=>row.layer === group.id)))
const showFilters = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  if (glass.value && chosen.value) return false
  // #endif
  return filters.value.length > 1 || !!layer.value
})
const results = computed(() => matches.value.slice(0,Math.max(1,props.limit ?? 50)))
const status = computed(() => {
  if (results.value.length || (!query.value && !layer.value)) return ''
  return pending.value ? props.pendingLabel : props.emptyLabel
})
function resetLayer() {
  if (layer.value) filter(layer.value)
}
function filter(id:string) {
  layer.value = layer.value === id ? '' : id
  emit('layer',layer.value)
  // #ifdef H5
  focus()
  // #endif
}
function pick(id:string) {
  const item = results.value.find(it => it.id === id)
  if (item) {
    query.value = item.label
    if (layer.value && !props.retainLayer) { layer.value = ''; emit('layer','') }
    emit('select',item.itemId)
  }
}
</script>
<template>
  <view ref="host" class="glass-search" :class="{ 'glass-search--lit':glass }">
    <MobileSearch v-model="query" :name="name" :label="label" :placeholder="placeholder" live liquid layered auto-select-first :inline-completion="glass" @clear="resetLayer"
      :style="fieldStyle" @editing-change="focused=$event"
      :suggestions="results" :allow-empty-suggestions="Boolean(layer)" :clearable="clearable"
      :suggestion-icon="suggestionIcon" :suggestion-status="status" @select="pick">
    <!-- #ifdef H5 || APP && VUE3-VAPOR -->
    <template #leading>
      <!-- #ifdef H5 -->
      <view v-show="glass" class="glass-search__hint" aria-hidden="true">
        <text class="glass-search__sizer">{{ placeholder }}</text>
        <view v-if="!query" class="glass-search__marquee" data-glass-marquee="">
          <text>{{ placeholder }}</text><text>{{ placeholder }}</text>
        </view>
      </view>
      <!-- #endif -->
      <MobileAction v-if="glass && chosen" class="glass-search__chosen" :aria-label="chosen.label"
        :aria-pressed="true" @click="filter(chosen.id)">
        <MobileGlassIcon v-if="chosen.glyph" :glyph="chosen.glyph" name="search" size="14px"/>
        <text class="glass-search__chosen-label">{{ chosen.label }}</text>
      </MobileAction>
    </template>
    <!-- #endif -->
    <!-- #ifdef H5 || APP && VUE3-VAPOR -->
    <template #completionScope>
      <text v-if="chosen" class="glass-search__scope-name"> — {{ chosen.label }}</text>
    </template>
    <!-- #endif -->
    <!-- #ifdef H5 -->
    <template #scopes>
      <view v-if="clearable && chosen && !query && results[0]?.glyph" class="glass-search__best" aria-hidden="true">
        <MobileGlassIcon :glyph="results[0].glyph" name="search" size="20px" />
      </view>
      <MobileAction v-for="(item,i) in buds" :key="item.id" class="glass-search__bud" data-glass-drop=""
        :aria-label="item.label" :aria-pressed="false" :aria-hidden="apart ? undefined : 'true'"
        :tabindex="apart ? 0 : -1" :data-apart="apart ? 'true' : undefined"
        :style="{ right:(buds.length-1-i)*56+'px' }" @click="apart && filter(item.id)">
        <view class="glass-search__bud-icon" aria-hidden="true">
          <MobileGlassIcon v-if="item.glyph" :glyph="item.glyph" name="search" size="20px"/>
          <text v-else>{{ item.label.slice(0,1) }}</text>
        </view>
      </MobileAction>
    </template>
    <!-- #endif -->
    <template #filters>
    <view v-if="showFilters" :key="query || layer ? 'filtering' : 'resting'" class="glass-search__layers" role="group" aria-label="搜索范围">
      <MobileAction v-for="item in filters" :key="item.id" class="glass-search__drop"
        :aria-pressed="layer === item.id" @click="filter(item.id)">
        <!-- #ifdef H5 || APP && VUE3-VAPOR -->
        <MobileGlassIcon v-if="glass && item.glyph" :glyph="item.glyph" name="search" size="14px"/>
        <!-- #endif -->
        <text class="glass-search__label" :class="{ 'glass-search__label--active':layer === item.id }">{{ item.label }}</text>
      </MobileAction>
    </view>
    </template>
    </MobileSearch>
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="nativeBuds.length" class="glass-search__native-scopes">
      <MobileAction v-for="item in nativeBuds" :key="item.id" class="glass-search__native-bud"
        variant="icon" native-round-icon glass-material="clear" :aria-label="item.label" @click="filter(item.id)">
        <MobileGlassIcon v-if="item.glyph" :glyph="item.glyph" name="search" size="20px" />
        <text v-else class="glass-search__label">{{ item.label.slice(0,1) }}</text>
      </MobileAction>
    </view>
    <!-- #endif -->
  </view>
</template>
<style scoped>
.glass-search__layers { display:flex; flex-direction:row; flex-wrap:wrap; justify-content:flex-end; }
.glass-search__drop.mobile-action { display:flex; flex-direction:row; justify-content:center; align-items:center; border-radius:22px; min-height:44px; min-width:44px; background-color:var(--mobile-workspace-surface); margin:4px 0 0 8px; padding:0 12px; }
.glass-search__label { color:var(--mobile-workspace-muted); font-size:14px; }
.glass-search__label--active { color:var(--mobile-workspace-accent); font-weight:700; }
/* #ifdef APP && VUE3-VAPOR */
.glass-search { position:relative; }
.glass-search__native-scopes { position:absolute; top:0; right:0; flex-direction:row; }
.glass-search__native-bud {
  width:48px; height:48px; margin-left:8px; padding:0; align-items:center; justify-content:center;
  border-radius:24px; background-color:var(--mobile-workspace-surface);
}
.glass-search__chosen {
  flex-direction:row; align-items:center; margin-left:8px; padding:0 10px; border-radius:14px;
  height:28px; min-height:28px; max-width:120px; background-color:var(--mobile-workspace-search-surface);
}
.glass-search__chosen-label { flex-shrink:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:13px; margin-left:6px; color:var(--mobile-workspace-ink); }
.glass-search__scope-name {
  flex-shrink:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  color:var(--mobile-workspace-muted, #566174); font-size:var(--mobile-type-input, 16px);
}
/* #endif */
/* #ifdef H5 */
.glass-search--lit {
  position:relative; min-height:48px;
  --search-shade:color-mix(in srgb,var(--mobile-workspace-ink) 10%, transparent);
}
/* The search and its expanded results share the same edges. Prevent a
   button-like intrinsic width when nested in a flex or grid container. */
.glass-search--lit :deep(.mobile-search-group .mobile-search.mobile-search--liquid) {
  display:flex; box-sizing:border-box; width:100%; padding:0; border:0; min-height:48px;
}
.glass-search--lit :deep(.mobile-search__entry) { min-height:48px; min-width:0; }
.glass-search--lit :deep(.mobile-search__entry .mobile-search__icon) { margin-inline-start:17px; }
.glass-search--lit :deep(.mobile-search__entry .mobile-search__field) {
  font-weight:500; min-height:48px; padding-inline-end:15px;
}
.glass-search--lit :deep(.mobile-search__completion) {
  left:var(--search-text-x,45px); width:var(--search-text-width,auto);
}
.glass-search__hint {
  position:absolute; left:var(--search-text-x,45px); width:var(--search-text-width,0px);
  top:0; bottom:0; display:flex; align-items:center; overflow:hidden; pointer-events:none;
  white-space:pre; font-size:max(16px,var(--mobile-type-input,16px)); opacity:.5;
}
.glass-search__scope-name { overflow:hidden; text-overflow:ellipsis; font-weight:400; opacity:.5; }
.glass-search__sizer { position:absolute; visibility:hidden; width:max-content; }
.glass-search__marquee { display:none; }
@media (prefers-reduced-motion:no-preference) {
  .glass-search--lit :deep(.glass-search-flow .uni-input-placeholder) { visibility:hidden; }
  .glass-search--lit :deep(.glass-search-flow .glass-search__hint) {
    mask-image:linear-gradient(to right,transparent,#000 14px,#000 calc(100% - 14px),transparent);
  }
  .glass-search--lit :deep(.glass-search-flow .glass-search__marquee) {
    display:flex; flex:none; width:max-content; animation:search-flow var(--search-flow-duration,5s) linear infinite;
  }
  .glass-search__marquee > * { flex:none; padding-right:40px; }
  @keyframes search-flow { to { transform:translateX(-50%); } }
}
.glass-search--lit :deep(.mobile-search:has([data-apart]) .mobile-search__entry) {
  padding-right:106px;
  transition-duration:500ms;
}
.glass-search--lit :deep(.mobile-search:has([data-apart] ~ [data-apart] ~ [data-apart]) .mobile-search__entry) { padding-right:162px; }
.glass-search--lit :deep(.mobile-search:has([data-apart] ~ [data-apart] ~ [data-apart] ~ [data-apart]) .mobile-search__entry) { padding-right:218px; }
@media (prefers-reduced-motion:no-preference) {
  .glass-search--lit :deep(.mobile-search__entry) { transition:padding-right 248ms cubic-bezier(.2,.8,.2,1); }
}
.glass-search--lit .glass-search__bud.mobile-action {
  position:absolute; top:0; z-index:2; width:48px; min-width:48px; height:48px; min-height:48px;
  display:flex; align-items:center; justify-content:center; border-radius:50%; padding:0; margin:0;
  border:0; box-shadow:none; background:transparent; color:var(--mobile-workspace-ink);
  translate:var(--glass-drop-x,0px) 0; scale:var(--glass-drop-size,1);
}
.glass-search--lit .glass-search__bud:not([data-apart]) { pointer-events:none; }
.glass-search--lit .glass-search__bud-icon {
  --clarity:clamp(0,(var(--glass-drop-out,1) - .7)/.29,1);
  display:flex; align-items:center; justify-content:center; pointer-events:none;
  opacity:var(--clarity); scale:calc(.4 + .6 * var(--clarity)); filter:blur(calc((1 - var(--clarity)) * 7px));
}
.glass-search--lit :deep(.mobile-search:not([data-glass-paint]) .glass-search__bud:not([data-apart])) { visibility:hidden; }
.glass-search--lit :deep(.mobile-search:not([data-glass-paint]) .glass-search__bud[data-apart]) {
  background:var(--mobile-workspace-surface); box-shadow:0 1px 4px rgb(0 0 0 / .15);
}
.glass-search--lit .glass-search__chosen.mobile-action {
  display:flex; align-items:center; flex:none; gap:6px; height:28px; min-height:28px;
  margin:0 2px 0 8px; padding:0 10px 0 8px; max-width:42%; border-radius:14px;
  font-size:13px; color:var(--mobile-workspace-ink); background:var(--search-shade);
}
.glass-search--lit .glass-search__chosen > :last-child { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.glass-search--lit :is(.glass-search__bud,.glass-search__chosen,.glass-search__drop):focus-visible { outline:2px solid #3291ff; outline-offset:2px; }
.glass-search--lit:has(.mobile-search__suggestions,.mobile-search__status) {
  z-index:3; box-sizing:border-box; border-radius:24px;
}
.glass-search--lit:has(.mobile-search__suggestions,.mobile-search__status):not(:has([data-glass-paint])) {
  background:var(--lens-panel,var(--mobile-workspace-surface));
  backdrop-filter:blur(10.25px) saturate(150%);
  box-shadow:inset 0 0 0 .3px var(--lens-panel-line),var(--lens-panel-shadow);
}
.glass-search--lit :deep(.mobile-search.mobile-search--liquid[data-glass-host="input"]) {
  overflow:visible; border-radius:24px;
}
.glass-search--lit :deep(.mobile-search__entry) { top:1px; }
.glass-search--lit :deep(.mobile-search__entry:has(.mobile-search__clear) .mobile-search__field) { padding-right:5px; }
/* Keep the same text edge for the 24px match icon and 44px clear target. */
.glass-search--lit :deep(.mobile-search__entry:has(.mobile-search__match) .mobile-search__field) { padding-right:11px; }
.glass-search--lit :deep(.mobile-search__entry .mobile-search__clear) { flex-basis:44px; }
.glass-search--lit :deep(.mobile-search__entry .mobile-search__clear .glass-glyph) { transform:translateX(-5px); }
.glass-search--lit :deep(.mobile-search__entry:has(.glass-search__chosen)) { padding-right:34px; }
.glass-search--lit :deep(.mobile-search__entry:has(.glass-search__chosen):has(.mobile-search__clear,.mobile-search__match)) { padding-right:0; }
.glass-search--lit .glass-search__best { position:absolute; right:17px; top:14px; display:flex; pointer-events:none; }
.glass-search--lit .glass-search__bud.mobile-action { margin-right:1px; top:1px; }
.glass-search--lit :deep(.mobile-search__suggestions) {
  position:relative; overflow-y:auto;
  clip-path:inset(0 0 max(0px,100% - var(--search-reveal,100%)) 0);
}
.glass-search--lit:has(.glass-search__layers):not(:has(.glass-search__layers [aria-pressed=true],.mobile-search__suggestion:only-child)) :deep(.mobile-search__suggestions) {
  clip-path:inset(0 0 max(0px,100% + 39px - var(--search-reveal,500px)) 0);
}
.glass-search--lit .glass-search__layers {
  clip-path:inset(0 0 max(0px,100% - var(--search-reveal,100%)) 0);
}
.glass-search--lit:not(:has(.glass-search__layers)),.glass-search--lit:has(.glass-search__chosen,.mobile-search__suggestion:only-child) {
  --search-divider:1px; --search-list-top:1px;
}
.glass-search--lit :deep(.mobile-search__suggestions)::before {
  content:""; display:block; margin:0 10px 6px; height:var(--search-divider,0px); background:var(--search-shade);
}
.glass-search--lit:has(.glass-search__layers):not(:has(.glass-search__chosen,.mobile-search__suggestion:only-child)) :deep(.mobile-search__suggestions)::before { display:none; }
.glass-search--lit:has(.mobile-search__suggestion:only-child) .glass-search__layers:not(:has([aria-pressed=true])) { display:none; }
.glass-search--lit:not(:has(.mobile-search__suggestions,.mobile-search__status)) .glass-search__layers { display:none; }
.glass-search--lit:has(.glass-search__chosen) .glass-search__layers { display:none; }
.glass-search--lit .glass-search__layers {
  flex-wrap:nowrap; justify-content:flex-start; gap:6px; overflow-x:auto;
  padding:10px 0 0; margin:1px 13px 0; border-top:1px solid var(--search-shade);
  scrollbar-width:none;
}
.glass-search--lit .glass-search__drop.mobile-action {
  flex:none; gap:6px; color:var(--mobile-workspace-ink); height:28px; min-height:28px; margin:0; padding:0 10px 0 8px;
  background:var(--search-shade); border-radius:14px; box-shadow:none;
}
.glass-search--lit .glass-search__label { font-size:13px; font-weight:500; color:var(--mobile-workspace-ink); }
.glass-search--lit .glass-search__drop[aria-pressed=true] { background:var(--mobile-workspace-accent); }
.glass-search--lit .glass-search__label--active { color:var(--mobile-workspace-on-accent,#fff); }
.glass-search--lit :deep(.mobile-search__suggestions) { background:transparent; box-shadow:none; border:0; margin:0; padding:var(--search-list-top,6px) 7px 6px; max-height:min(320px,60vh); }
.glass-search--lit :deep(.mobile-search__suggestion.mobile-action) {
  border:0; gap:12px; border-radius:16px; min-height:44px; padding:6px 10px;
}
.glass-search--lit :deep(.mobile-search__suggestion-label) { font-weight:500; font-size:15px; line-height:20px; }
.glass-search--lit :deep(.mobile-search__suggestion-description) { font-size:12px; line-height:16px; font-weight:400; color:var(--mobile-workspace-ink); opacity:.6; }
.glass-search--lit :deep(.mobile-search__suggestion-body) { gap:0; }
.glass-search--lit :deep(.mobile-search__clear > *) { pointer-events:none; }
.glass-search--lit :deep(.mobile-search__clear .glass-glyph) {
  color:var(--mobile-workspace-ink);
}
.glass-search--lit :deep(.mobile-search__suggestion--active) { background:var(--search-shade); box-shadow:none; }
.glass-search--lit :deep(.mobile-search__suggestion-prefix) { order:1; flex-basis:auto; padding-right:4px; font-size:12px; font-weight:400; text-align:end; color:var(--mobile-workspace-ink); opacity:.5; }
.glass-search--lit :deep(.mobile-search__status) {
  display:block; margin:0 16px; padding:24px 0; border-top:1px solid var(--search-shade);
  text-align:center; font-size:14px; line-height:20px; color:var(--mobile-workspace-ink); opacity:.6;
}
@media (prefers-reduced-motion:no-preference) {
  .glass-search--lit :deep(.mobile-search__suggestions) { animation:glass-results .25s cubic-bezier(.22,1,.36,1); }
  @keyframes glass-results { from { transform:translateY(-8px); opacity:0; } }
}
@media (prefers-reduced-transparency:reduce),(prefers-contrast:more),(forced-colors:active) {
  .glass-search--lit:has(.mobile-search__suggestions,.mobile-search__status) { background:var(--mobile-workspace-surface); backdrop-filter:none; }
}
/* #endif */
</style>
